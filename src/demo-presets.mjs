// Built-in live demo presets for the Tilik Web Playground (POST /demo/audit-xdr).
// Restricted strictly to preset IDs so arbitrary custom XDR auditing stays behind x402 (POST /audit-xdr).
import {
  Account,
  Address,
  Contract,
  Networks,
  Operation,
  TransactionBuilder,
  nativeToScVal,
} from "@stellar/stellar-sdk";
import { USDC_SAC } from "./audit-xdr.mjs";
import { HORIZON_URLS } from "./horizon-intel.mjs";

const DEMO_PAYER = "GAGIJMTJ2PNUSF3QT36YK5ZQQNBQGLFWX64TVANV5DL66OSBP5JYAZAZ";
const DEMO_RECEIVER = "GD22JNF74I5CBUHMIBGCBPEXT7F2PBBOGO2TBXIKRECONCX23ZIOXLSI";
const DEMO_UNFUNDED = "GAS7AKMETZIFYFFYKG25BOMIGINRCVHHS6HE7VWEBLDTLEIKUQAUMZ4P";
// Native XLM SAC on testnet: a real SAC, but not the official USDC SAC, so policy must block it as unverified USDC.
const NON_USDC_TOKEN_CONTRACT = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";

export const DEMO_PRESETS = [
  {
    id: "safe-x402",
    title: "Valid $0.01 x402 USDC Payment",
    tag: "SAFE",
    summary: "Real Soroban USDC SAC transfer on Stellar testnet simulated live against Soroban RPC & Horizon.",
  },
  {
    id: "overdraft-revert",
    title: "Failing Soroban Transfer (Reverts On-Chain)",
    tag: "REVERT",
    summary: "Attempts to transfer 500,000 USDC so live Soroban RPC catches the revert and policy cap before signing.",
  },
  {
    id: "fake-token-policy",
    title: "Non-USDC Token + Wrong Recipient Trap",
    tag: "BLOCKED",
    summary: "Non-USDC token contract (native XLM SAC) + unexpected payTo address + unfunded recipient caught by firewall.",
  },
  {
    id: "account-merge-trap",
    title: "Account Drain + Master Key Lockout",
    tag: "CRITICAL",
    summary: "Malicious classic envelope setting masterWeight=0, merging account, 2 XLM fee, unbounded replay.",
  },
];

async function fetchLiveSequence(accountId, fetchImpl) {
  try {
    const res = await fetchImpl(`${HORIZON_URLS["stellar:testnet"]}/accounts/${accountId}`, {
      signal: AbortSignal.timeout(3500),
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.sequence) return String(data.sequence);
    }
  } catch {
    // Fall back to deterministic sequence if Horizon is momentarily slow.
  }
  return "100";
}

function buildSacTransfer({ source, sequence, contractId, to, amountBaseUnits }) {
  const contract = new Contract(contractId);
  const op = contract.call(
    "transfer",
    new Address(source).toScVal(),
    new Address(to).toScVal(),
    nativeToScVal(BigInt(amountBaseUnits), { type: "i128" }),
  );
  return new TransactionBuilder(new Account(source, sequence), {
    fee: "100000",
    networkPassphrase: Networks.TESTNET,
    timebounds: { minTime: 0, maxTime: Math.floor(Date.now() / 1000) + 300 },
  })
    .addOperation(op)
    .build()
    .toXDR();
}

export async function buildDemoPresetPayload(presetId, { fetchImpl = globalThis.fetch } = {}) {
  const usdcSac = USDC_SAC["stellar:testnet"];

  if (presetId === "safe-x402") {
    const sequence = await fetchLiveSequence(DEMO_PAYER, fetchImpl);
    return {
      xdr: buildSacTransfer({
        source: DEMO_PAYER,
        sequence,
        contractId: usdcSac,
        to: DEMO_RECEIVER,
        amountBaseUnits: 100_000, // $0.01 USDC
      }),
      targetNetwork: "testnet",
      policy: {
        expectedPayTo: DEMO_RECEIVER,
        maxAmountUsdc: 0.05,
        maxFeeXlm: 0.01,
        allowedContracts: [usdcSac],
        forbidOps: ["accountMerge", "setOptions"],
      },
      simulate: true,
    };
  }

  if (presetId === "overdraft-revert") {
    const sequence = await fetchLiveSequence(DEMO_PAYER, fetchImpl);
    return {
      xdr: buildSacTransfer({
        source: DEMO_PAYER,
        sequence,
        contractId: usdcSac,
        to: DEMO_RECEIVER,
        amountBaseUnits: 5_000_000_000_000n, // 500,000 USDC -> live VM revert!
      }),
      targetNetwork: "testnet",
      policy: {
        expectedPayTo: DEMO_RECEIVER,
        maxAmountUsdc: 1.0,
      },
      simulate: true,
    };
  }

  if (presetId === "fake-token-policy") {
    const sequence = await fetchLiveSequence(DEMO_PAYER, fetchImpl);
    return {
      xdr: buildSacTransfer({
        source: DEMO_PAYER,
        sequence,
        contractId: NON_USDC_TOKEN_CONTRACT,
        to: DEMO_UNFUNDED,
        amountBaseUnits: 250_000_000, // 25 tokens
      }),
      targetNetwork: "testnet",
      policy: {
        expectedPayTo: DEMO_RECEIVER,
        maxAmountUsdc: 0.05,
        allowedContracts: [usdcSac],
      },
      simulate: true,
    };
  }

  if (presetId === "account-merge-trap") {
    const xdr = new TransactionBuilder(new Account(DEMO_PAYER, "101"), {
      fee: "20000000",
      networkPassphrase: Networks.TESTNET,
      timebounds: { minTime: 0, maxTime: 0 },
    })
      .addOperation(Operation.setOptions({ masterWeight: 0, lowThreshold: 2 }))
      .addOperation(Operation.accountMerge({ destination: DEMO_RECEIVER }))
      .build()
      .toXDR();

    return {
      xdr,
      targetNetwork: "testnet",
      policy: {
        maxFeeXlm: 0.01,
        forbidOps: ["accountMerge", "setOptions"],
        requireMaxTimeSeconds: 300,
      },
      simulate: true,
    };
  }

  return null;
}
