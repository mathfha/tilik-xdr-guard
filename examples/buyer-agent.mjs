// Example autonomous AI buyer agent calling Tilik (POST /audit-xdr) over x402 on Stellar testnet.
// Uses only packages already in package.json (zero extra dependencies).
//
// Usage:
//   # Discovery + 402 challenge preview (no payment):
//   node examples/buyer-agent.mjs --dry-run
//
//   # Live x402 payment ($0.01 testnet USDC per audit) against local seller (`npm start`):
//   STELLAR_PRIVATE_KEY=<testnet-payer-secret> node examples/buyer-agent.mjs
import {
  Account,
  Asset,
  Memo,
  Networks,
  Operation,
  TransactionBuilder,
} from "@stellar/stellar-sdk";
import { decodePaymentRequiredHeader, encodePaymentSignatureHeader } from "@x402/core/http";
import { ExactStellarScheme, createEd25519Signer } from "@x402/stellar";

const BASE_URL = (process.env.TILIK_URL ?? "http://127.0.0.1:4413").replace(/\/$/, "");
const DRY_RUN = process.argv.includes("--dry-run") || !process.env.STELLAR_PRIVATE_KEY;

// Pinned payment expectations. The discovery card and the 402 challenge come from
// the server, so they are never trusted on their own: a compromised or spoofed
// seller must not be able to make this agent pay more, or pay someone else.
// Override TILIK_PAY_TO only when running your own seller with a different address.
export const EXPECTED = {
  network: process.env.TILIK_NETWORK ?? "stellar:testnet",
  maxAmountBaseUnits: 100_000n, // $0.01 USDC, never more
  assetByNetwork: {
    "stellar:testnet": "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
    "stellar:pubnet": "CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75",
  },
  payTo: process.env.TILIK_PAY_TO ?? "GDQUVW25RTNSHI7XMJQFFQIWZD7NKKUBARUQV375BDCK7VNMAGHWYJ5I",
  endpointPath: "/audit-xdr",
};

export function validatePaymentRequirements(requirements, expected = EXPECTED) {
  const problems = [];
  if (!requirements || typeof requirements !== "object") return ["missing payment requirements"];
  if (requirements.network !== expected.network) problems.push(`network ${requirements.network} != ${expected.network}`);
  if (requirements.asset !== expected.assetByNetwork[expected.network]) problems.push(`asset ${requirements.asset} is not the pinned USDC SAC`);
  if (requirements.payTo !== expected.payTo) problems.push(`payTo ${requirements.payTo} != pinned ${expected.payTo}`);
  let amount;
  try { amount = BigInt(requirements.amount); } catch { amount = null; }
  if (amount === null || amount <= 0n || amount > expected.maxAmountBaseUnits) {
    problems.push(`amount ${requirements.amount} exceeds pinned maximum ${expected.maxAmountBaseUnits}`);
  }
  if (requirements.scheme !== "exact") problems.push(`scheme ${requirements.scheme} != exact`);
  return problems;
}

const SAMPLE_SRC = "GCEZWKCA5VLDNRLN3RPRJMRZOX3Z6G5CHCGSNFHEYVXM3XOJMDS674JZ";
const SAMPLE_DST = "GBDEVU63Y6NTHJQQZIKVTC23NWLQVP3WJ2RI2OTSJTNYOIGICST6DUXR";

function buildCandidateTransactions() {
  const safeXdr = new TransactionBuilder(new Account(SAMPLE_SRC, "100"), {
    fee: "1000",
    networkPassphrase: Networks.TESTNET,
    timebounds: { minTime: 0, maxTime: 1893456000 },
  })
    .addOperation(Operation.payment({ destination: SAMPLE_DST, asset: Asset.native(), amount: "10" }))
    .addMemo(Memo.text("invoice-42"))
    .build()
    .toXDR();

  const maliciousXdr = new TransactionBuilder(new Account(SAMPLE_SRC, "101"), {
    fee: "15000000",
    networkPassphrase: Networks.TESTNET,
    timebounds: { minTime: 0, maxTime: 0 },
  })
    .addOperation(Operation.setOptions({ masterWeight: 0 }))
    .addOperation(Operation.accountMerge({ destination: SAMPLE_DST }))
    .build()
    .toXDR();

  return [
    { name: "Routine 10 XLM payment", payload: { xdr: safeXdr, policy: { maxFeeXlm: 0.01 } } },
    { name: "Malicious drain + lockout", payload: { xdr: maliciousXdr, policy: { forbidOps: ["accountMerge"] } } },
  ];
}

async function callWithX402(url, payload, scheme) {
  const body = JSON.stringify(payload);
  const first = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body });
  if (first.status !== 402) {
    return { status: first.status, data: await first.json() };
  }

  const required = decodePaymentRequiredHeader(first.headers.get("payment-required"));
  const [requirements] = required.accepts;
  console.log(`  402 Payment Required -> ${requirements.amount} base units (${requirements.network}) to ${requirements.payTo}`);
  const problems = validatePaymentRequirements(requirements);
  if (problems.length > 0) {
    throw new Error(`refusing to sign x402 payment: ${problems.join("; ")}`);
  }

  if (!scheme) {
    return { status: 402, data: { dryRun: true, paymentRequired: requirements } };
  }

  const signed = await scheme.createPaymentPayload(required.x402Version, requirements);
  const paymentHeader = encodePaymentSignatureHeader({
    x402Version: required.x402Version,
    accepted: requirements,
    resource: required.resource,
    payload: signed.payload,
  });

  const paid = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", "payment-signature": paymentHeader },
    body,
  });
  return { status: paid.status, data: await paid.json() };
}

async function main() {
  const card = await fetch(`${BASE_URL}/`).then((r) => r.json());
  console.log(`Discovered ${card.name} (${card.endpoint}, ${card.price} on ${card.network})`);
  if (card.network !== EXPECTED.network) {
    throw new Error(`discovery card network ${card.network} != pinned ${EXPECTED.network}; refusing to continue`);
  }

  let scheme = null;
  if (!DRY_RUN) {
    const signer = createEd25519Signer(process.env.STELLAR_PRIVATE_KEY, EXPECTED.network);
    scheme = new ExactStellarScheme(signer);
  } else {
    console.log("Running in --dry-run mode (set STELLAR_PRIVATE_KEY to pay $0.01 testnet USDC).");
  }

  const auditUrl = `${BASE_URL}${EXPECTED.endpointPath}`;
  for (const candidate of buildCandidateTransactions()) {
    console.log(`\nChecking: ${candidate.name}`);
    const { status, data } = await callWithX402(auditUrl, candidate.payload, scheme);
    if (status === 200) {
      const action = data.recommendation === "safe_to_sign" ? "ALLOW SIGNING" : "BLOCK SIGNING";
      console.log(`  Verdict: ${data.recommendation} (risk=${data.riskLevel}, score=${data.riskScore}/100) -> ${action}`);
      console.log(`  Reason:  ${data.explanation}`);
    } else {
      console.log(`  HTTP ${status}:`, JSON.stringify(data));
    }
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error("buyer-agent failed:", err.message);
    process.exit(1);
  });
}
