// Offline tests for Tilik (POST /audit-xdr + free discovery routes) against a stand-in facilitator.
// Verifies 402 challenges, 200 settlement for classic/FeeBump/Soroban x402 XDRs, policy enforcement,
// config parity, and 4xx non-settlement (Wasit X402-11).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  Account,
  Address,
  Asset,
  Contract,
  Keypair,
  Memo,
  Networks,
  Operation,
  TransactionBuilder,
  nativeToScVal,
} from "@stellar/stellar-sdk";
import { decodePaymentRequiredHeader, encodePaymentSignatureHeader } from "@x402/core/http";
import express from "express";
import { LIFETIME_SECONDS, ROUTE, createRoutes } from "../src/routes.mjs";
import { USDC_SAC } from "../src/audit-xdr.mjs";

const SAMPLE_SRC = "GCEZWKCA5VLDNRLN3RPRJMRZOX3Z6G5CHCGSNFHEYVXM3XOJMDS674JZ";
const SAMPLE_DST = "GBDEVU63Y6NTHJQQZIKVTC23NWLQVP3WJ2RI2OTSJTNYOIGICST6DUXR";
const OTHER_DST = "GDQUVW25RTNSHI7XMJQFFQIWZD7NKKUBARUQV375BDCK7VNMAGHWYJ5I";
const FAKE_TOKEN_CONTRACT = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";

function buildSafePaymentXdr() {
  return new TransactionBuilder(new Account(SAMPLE_SRC, "100"), {
    fee: "1000",
    networkPassphrase: Networks.TESTNET,
    timebounds: { minTime: 0, maxTime: 1893456000 },
  })
    .addOperation(Operation.payment({ destination: SAMPLE_DST, asset: Asset.native(), amount: "10" }))
    .addMemo(Memo.text("x402-guard"))
    .build()
    .toXDR();
}

function buildDangerousXdr() {
  return new TransactionBuilder(new Account(SAMPLE_SRC, "101"), {
    fee: "20000000",
    networkPassphrase: Networks.TESTNET,
    timebounds: { minTime: 0, maxTime: 0 },
  })
    .addOperation(Operation.setOptions({ masterWeight: 0, lowThreshold: 2 }))
    .addOperation(Operation.accountMerge({ destination: SAMPLE_DST }))
    .build()
    .toXDR();
}

function buildFeeBumpXdr() {
  const inner = TransactionBuilder.fromXDR(buildSafePaymentXdr(), Networks.TESTNET);
  return TransactionBuilder.buildFeeBumpTransaction(SAMPLE_DST, "2000", inner, Networks.TESTNET).toXDR();
}

function buildSacTransferXdr({ contractId, to, amountBaseUnits, maxTime = 1893456000 }) {
  const contract = new Contract(contractId);
  const op = contract.call(
    "transfer",
    new Address(SAMPLE_SRC).toScVal(),
    new Address(to).toScVal(),
    nativeToScVal(BigInt(amountBaseUnits), { type: "i128" }),
  );
  return new TransactionBuilder(new Account(SAMPLE_SRC, "102"), {
    fee: "1000",
    networkPassphrase: Networks.TESTNET,
    timebounds: { minTime: 0, maxTime },
  })
    .addOperation(op)
    .build()
    .toXDR();
}

const VALID_XDR = buildSafePaymentXdr();
const DANGEROUS_XDR = buildDangerousXdr();
const FEE_BUMP_XDR = buildFeeBumpXdr();
const X402_USDC_XDR = buildSacTransferXdr({
  contractId: USDC_SAC["stellar:testnet"],
  to: SAMPLE_DST,
  amountBaseUnits: 100_000, // $0.01 USDC
});
const FAKE_TOKEN_XDR = buildSacTransferXdr({
  contractId: FAKE_TOKEN_CONTRACT,
  to: SAMPLE_DST,
  amountBaseUnits: 100_000,
});

function standInFacilitator(network) {
  const calls = { verify: 0, settle: 0 };
  const payer = Keypair.random().publicKey();
  return {
    calls,
    async getSupported() {
      return { kinds: [{ x402Version: 2, scheme: "exact", network, extra: { areFeesSponsored: true } }], extensions: [], signers: {} };
    },
    async verify() {
      calls.verify += 1;
      return { isValid: true, payer };
    },
    async settle() {
      calls.settle += 1;
      return { success: true, transaction: "stand-in-transaction", network, payer };
    },
  };
}

async function withSeller(network, run) {
  const payTo = Keypair.random().publicKey();
  const facilitator = standInFacilitator(network);
  const app = express().use(createRoutes({ facilitatorClient: facilitator, network, payTo }));
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const url = `${base}${ROUTE}`;
  try {
    await run({ base, url, payTo, facilitator });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

async function challenge(url) {
  const response = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
  assert.equal(response.status, 402);
  return decodePaymentRequiredHeader(response.headers.get("payment-required"));
}

async function pay(url, required, body, contentType = "application/json") {
  const payload = { x402Version: 2, accepted: required.accepts[0], resource: required.resource, payload: { transaction: "AAAA" } };
  return fetch(url, {
    method: "POST",
    headers: { "content-type": contentType, "payment-signature": encodePaymentSignatureHeader(payload) },
    body,
  });
}

for (const network of ["stellar:testnet", "stellar:pubnet"]) {
  test(`${network}: the 402 asks for the configured payTo, network, USDC and lifetime`, async () => {
    await withSeller(network, async ({ url, payTo, facilitator }) => {
      const required = await challenge(url);
      assert.equal(required.accepts.length, 1);
      const [offer] = required.accepts;
      assert.equal(offer.scheme, "exact");
      assert.equal(offer.network, network);
      assert.equal(offer.payTo, payTo);
      assert.equal(offer.asset, USDC_SAC[network]);
      assert.equal(offer.amount, "100000");
      assert.equal(offer.maxTimeoutSeconds, LIFETIME_SECONDS);
      assert.deepEqual(facilitator.calls, { verify: 0, settle: 0 });
    });
  });
}

test("a valid safe payment XDR is answered 200, graded safe_to_sign, and settled once", async () => {
  await withSeller("stellar:testnet", async ({ url, facilitator }) => {
    const response = await pay(url, await challenge(url), JSON.stringify({ xdr: VALID_XDR }));
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.service, "tilik-xdr-guard");
    assert.equal(data.network, "stellar:testnet");
    assert.equal(data.envelopeType, "transaction");
    assert.equal(data.operations[0].type, "payment");
    assert.equal(data.riskLevel, "low");
    assert.equal(data.recommendation, "safe_to_sign");
    assert.deepEqual(data.findings, []);
    assert.deepEqual(data.policyViolations, []);
    assert.match(data.explanation, /^Safe to sign/);
    assert.deepEqual(facilitator.calls, { verify: 1, settle: 1 });
  });
});

test("an x402 USDC SAC transfer XDR passes official SAC inspection and matching policy", async () => {
  await withSeller("stellar:testnet", async ({ url, facilitator }) => {
    const body = {
      xdr: X402_USDC_XDR,
      policy: {
        expectedPayTo: SAMPLE_DST,
        maxAmountUsdc: 0.05,
        maxFeeXlm: 0.01,
        allowedContracts: [USDC_SAC["stellar:testnet"]],
        forbidOps: ["accountMerge"],
      },
    };
    const response = await pay(url, await challenge(url), JSON.stringify(body));
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.x402Payment.isOfficialUsdcSac, true);
    assert.equal(data.x402Payment.to, SAMPLE_DST);
    assert.equal(data.x402Payment.amountUsdc, "0.0100000");
    assert.deepEqual(data.policyViolations, []);
    assert.equal(data.recommendation, "safe_to_sign");
    assert.deepEqual(facilitator.calls, { verify: 1, settle: 1 });
  });
});

test("an x402 payment violating policy (wrong payTo, over budget, non-official token) is blocked with do_not_sign", async () => {
  await withSeller("stellar:testnet", async ({ url, facilitator }) => {
    const body = {
      xdr: FAKE_TOKEN_XDR,
      policy: {
        expectedPayTo: OTHER_DST,
        maxAmountUsdc: 0.005,
        allowedContracts: [USDC_SAC["stellar:testnet"]],
      },
    };
    const response = await pay(url, await challenge(url), JSON.stringify(body));
    assert.equal(response.status, 200);
    const data = await response.json();
    const policyCodes = new Set(data.policyViolations.map((v) => v.code));
    const findingCodes = new Set(data.findings.map((f) => f.code));
    assert.equal(data.x402Payment.isOfficialUsdcSac, false);
    assert.equal(data.riskLevel, "critical");
    assert.equal(data.recommendation, "do_not_sign");
    assert.ok(findingCodes.has("NON_OFFICIAL_TOKEN_CONTRACT"));
    assert.ok(policyCodes.has("POLICY_EXPECTED_PAYTO_MISMATCH"));
    assert.ok(policyCodes.has("POLICY_CONTRACT_NOT_ALLOWED"));
    assert.ok(policyCodes.has("POLICY_UNVERIFIED_TOKEN_CONTRACT"));
    assert.match(data.explanation, /^DO NOT SIGN/);
    assert.deepEqual(facilitator.calls, { verify: 1, settle: 1 });
  });
});

test("a dangerous XDR (accountMerge + masterWeight=0 + high fee + unbounded) is flagged critical do_not_sign", async () => {
  await withSeller("stellar:testnet", async ({ url, facilitator }) => {
    const response = await pay(url, await challenge(url), JSON.stringify({ xdr: DANGEROUS_XDR }));
    assert.equal(response.status, 200);
    const data = await response.json();
    const codes = new Set(data.findings.map((f) => f.code));
    assert.equal(data.riskLevel, "critical");
    assert.equal(data.recommendation, "do_not_sign");
    assert.equal(data.riskScore, 100);
    for (const expected of ["ACCOUNT_MERGE", "MASTER_WEIGHT_ZERO", "THRESHOLD_MODIFIED", "HIGH_FEE", "UNBOUNDED_TIMEBOUNDS"]) {
      assert.ok(codes.has(expected), `expected finding ${expected}`);
    }
    assert.deepEqual(facilitator.calls, { verify: 1, settle: 1 });
  });
});

test("a FeeBumpTransaction XDR is unwrapped and supports targetNetwork override", async () => {
  await withSeller("stellar:testnet", async ({ url, facilitator }) => {
    const response = await pay(url, await challenge(url), JSON.stringify({ xdr: FEE_BUMP_XDR, targetNetwork: "pubnet" }));
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.envelopeType, "fee_bump");
    assert.equal(data.feeSource, SAMPLE_DST);
    assert.equal(data.targetNetwork, "stellar:pubnet");
    assert.deepEqual(facilitator.calls, { verify: 1, settle: 1 });
  });
});

test("wasit.config.json endpoint body settles 200 and reject.body refuses 400 without settling", async () => {
  const cfg = JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, "../wasit.config.json"), "utf8"));
  const [endpoint] = cfg.endpoints;
  assert.equal(endpoint.path, ROUTE);
  await withSeller("stellar:testnet", async ({ url, facilitator }) => {
    const okRes = await pay(url, await challenge(url), JSON.stringify(endpoint.body));
    assert.equal(okRes.status, 200);
    assert.equal(facilitator.calls.settle, 1);

    const rejRes = await pay(url, await challenge(url), JSON.stringify(endpoint.reject.body));
    assert.equal(rejRes.status, 400);
    assert.equal(facilitator.calls.verify, 2);
    assert.equal(facilitator.calls.settle, 1);
  });
});

const refused = [
  ["the reject case (missing xdr)", JSON.stringify({ note: "missing xdr field" }), "application/json", 400],
  ["an empty xdr", JSON.stringify({ xdr: "   " }), "application/json", 400],
  ["a malformed base64 xdr", JSON.stringify({ xdr: "not-valid-xdr!!!" }), "application/json", 400],
  ["valid base64 that is not a Stellar envelope", JSON.stringify({ xdr: "AAAA" }), "application/json", 400],
  ["an invalid targetNetwork", JSON.stringify({ xdr: VALID_XDR, targetNetwork: "ethereum" }), "application/json", 400],
  ["an invalid policy.expectedPayTo", JSON.stringify({ xdr: VALID_XDR, policy: { expectedPayTo: "NOT_STELLAR" } }), "application/json", 400],
  ["a negative policy.maxAmountUsdc", JSON.stringify({ xdr: VALID_XDR, policy: { maxAmountUsdc: -1 } }), "application/json", 400],
  ["a body that is not JSON", "{not json", "application/json", 400],
  ["a body over 16 KB", JSON.stringify({ xdr: "A".repeat(17 * 1024) }), "application/json", 413],
  ["a body that is not sent as JSON", "xdr=AAAA", "application/x-www-form-urlencoded", 400],
];
for (const [what, body, contentType, status] of refused) {
  test(`${what}: refused with ${status} after the payment is verified, and not settled`, async () => {
    await withSeller("stellar:testnet", async ({ url, facilitator }) => {
      const response = await pay(url, await challenge(url), body, contentType);
      assert.equal(response.status, status);
      assert.equal(facilitator.calls.verify, 1, "the payment was verified, so X402-11 has something to watch");
      assert.equal(facilitator.calls.settle, 0, "a refused request is not settled");
    });
  });
}

test("without a payment, the paid route answers 402 and the facilitator is not asked to settle", async () => {
  await withSeller("stellar:testnet", async ({ url, facilitator }) => {
    for (const suffix of ["", "/", "?x=1"]) {
      const response = await fetch(url + suffix, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
      assert.equal(response.status, 402, `POST ${ROUTE}${suffix}`);
    }
    assert.equal(facilitator.calls.settle, 0);
  });
});

test("free discovery routes (/, /health, /openapi.json) work without payment", async () => {
  await withSeller("stellar:testnet", async ({ base, payTo, facilitator }) => {
    const health = await fetch(`${base}/health`);
    assert.equal(health.status, 200);
    assert.deepEqual(await health.json(), { ok: true, network: "stellar:testnet" });

    const root = await fetch(`${base}/`);
    assert.equal(root.status, 200);
    const card = await root.json();
    assert.equal(card.name, "Tilik");
    assert.equal(card.endpoint, `POST ${ROUTE}`);
    assert.equal(card.payTo, payTo);

    const specRes = await fetch(`${base}/openapi.json`);
    assert.equal(specRes.status, 200);
    const spec = await specRes.json();
    assert.equal(spec.openapi, "3.1.0");
    assert.equal(spec.paths[ROUTE].post["x-payment-info"].payTo, payTo);
    assert.deepEqual(facilitator.calls, { verify: 0, settle: 0 });
  });
});
