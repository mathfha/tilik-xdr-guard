// Offline tests for Tilik v2 (POST /audit-xdr + live Soroban simulation & Horizon intel mocks + playground/discovery).
// Nothing leaves this machine during `npm test`; all RPC and Horizon calls use an injected stand-in fetch.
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
  StrKey,
  TransactionBuilder,
  nativeToScVal,
  xdr,
} from "@stellar/stellar-sdk";
import { decodePaymentRequiredHeader, encodePaymentSignatureHeader } from "@x402/core/http";
import express from "express";
import { LIFETIME_SECONDS, ROUTE, createRoutes } from "../src/routes.mjs";
import { USDC_SAC } from "../src/audit-xdr.mjs";

const SAMPLE_SRC = "GCEZWKCA5VLDNRLN3RPRJMRZOX3Z6G5CHCGSNFHEYVXM3XOJMDS674JZ";
const SAMPLE_DST = "GBDEVU63Y6NTHJQQZIKVTC23NWLQVP3WJ2RI2OTSJTNYOIGICST6DUXR";
const OTHER_DST = "GDQUVW25RTNSHI7XMJQFFQIWZD7NKKUBARUQV375BDCK7VNMAGHWYJ5I";
const FAKE_TOKEN_CONTRACT = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";
const USDC_TESTNET_ISSUER = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";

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
    fee: "100000",
    networkPassphrase: Networks.TESTNET,
    timebounds: { minTime: 0, maxTime },
  })
    .addOperation(op)
    .build()
    .toXDR();
}

function buildInnocentClaimCallXdr() {
  const contract = new Contract(FAKE_TOKEN_CONTRACT);
  const op = contract.call("claim_airdrop", new Address(SAMPLE_SRC).toScVal());
  return new TransactionBuilder(new Account(SAMPLE_SRC, "103"), {
    fee: "100000",
    networkPassphrase: Networks.TESTNET,
    timebounds: { minTime: 0, maxTime: 1893456000 },
  })
    .addOperation(op)
    .build()
    .toXDR();
}

function encodeTransferDiagnosticEvent({ contractId, from, to, amountBaseUnits, assetSymbol = `USDC:${USDC_TESTNET_ISSUER}` }) {
  const contractEvent = new xdr.ContractEvent({
    ext: new xdr.ExtensionPoint(0),
    contractId: StrKey.decodeContract(contractId),
    type: xdr.ContractEventType.contract(),
    body: new xdr.ContractEventBody(
      0,
      new xdr.ContractEventV0({
        topics: [
          xdr.ScVal.scvSymbol("transfer"),
          new Address(from).toScVal(),
          new Address(to).toScVal(),
          xdr.ScVal.scvString(assetSymbol),
        ],
        data: nativeToScVal(BigInt(amountBaseUnits), { type: "i128" }),
      }),
    ),
  });
  return new xdr.DiagnosticEvent({ inSuccessfulContractCall: true, event: contractEvent }).toXDR("base64");
}

const VALID_XDR = buildSafePaymentXdr();
const DANGEROUS_XDR = buildDangerousXdr();
const FEE_BUMP_XDR = buildFeeBumpXdr();
const X402_USDC_XDR = buildSacTransferXdr({
  contractId: USDC_SAC["stellar:testnet"],
  to: SAMPLE_DST,
  amountBaseUnits: 100_000,
});
const FAKE_TOKEN_XDR = buildSacTransferXdr({
  contractId: FAKE_TOKEN_CONTRACT,
  to: SAMPLE_DST,
  amountBaseUnits: 100_000,
});
const HIDDEN_DRAIN_XDR = buildInnocentClaimCallXdr();

function makeMockUpstreamFetch({ rpcResult, horizonAccounts = {} } = {}) {
  return async (input) => {
    const url = String(input);
    if (url.includes("soroban")) {
      if (rpcResult instanceof Error) throw rpcResult;
      return Response.json({
        jsonrpc: "2.0",
        id: 1,
        result: rpcResult ?? { latestLedger: 6368000, minResourceFee: "12040", events: [] },
      });
    }
    if (url.includes("horizon")) {
      const addr = url.split("/accounts/")[1]?.split("?")[0];
      const override = horizonAccounts[addr];
      if (override === 404) return new Response("Not Found", { status: 404 });
      return Response.json(
        override ?? {
          id: addr,
          sequence: "100",
          signers: [{ key: addr, weight: 1 }],
          flags: { auth_required: false, auth_revocable: false, auth_clawback_enabled: false },
          balances: [
            { asset_type: "native", balance: "1000.0000000" },
            { asset_type: "credit_alphanum4", asset_code: "USDC", asset_issuer: USDC_TESTNET_ISSUER, balance: "50.0000000" },
          ],
        },
      );
    }
    throw new Error(`Unexpected upstream fetch in offline test: ${url}`);
  };
}

function standInFacilitator(network, { valid = true } = {}) {
  const calls = { verify: 0, settle: 0 };
  const payer = Keypair.random().publicKey();
  return {
    calls,
    async getSupported() {
      return { kinds: [{ x402Version: 2, scheme: "exact", network, extra: { areFeesSponsored: true } }], extensions: [], signers: {} };
    },
    async verify() {
      calls.verify += 1;
      return valid ? { isValid: true, payer } : { isValid: false, invalidReason: "invalid_signature" };
    },
    async settle() {
      calls.settle += 1;
      return { success: true, transaction: "stand-in-transaction", network, payer };
    },
  };
}

async function withSeller(network, run, { fetchImpl, paidRateLimit, trustProxy = 1, verifyValid = true } = {}) {
  const payTo = Keypair.random().publicKey();
  const facilitator = standInFacilitator(network, { valid: verifyValid });
  const app = express();
  if (trustProxy !== undefined) app.set("trust proxy", trustProxy);
  app.use(
    createRoutes({
      facilitatorClient: facilitator,
      network,
      payTo,
      fetchImpl: fetchImpl ?? makeMockUpstreamFetch(),
      ...(paidRateLimit ? { paidRateLimit } : {}),
    }),
  );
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

test("a valid safe payment XDR is answered 200, graded safe_to_sign with classic balance diffs, and settled once", async () => {
  await withSeller("stellar:testnet", async ({ url, facilitator }) => {
    const response = await pay(url, await challenge(url), JSON.stringify({ xdr: VALID_XDR }));
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.service, "tilik-xdr-guard");
    assert.equal(data.version, "2.0.0");
    assert.equal(data.recommendation, "safe_to_sign");
    assert.equal(data.balanceChanges.length, 2);
    assert.equal(data.counterparties[0].status, "active");
    assert.equal(data.counterparties[0].hasUsdcTrustline, true);
    assert.deepEqual(facilitator.calls, { verify: 1, settle: 1 });
  });
});

test("live Soroban simulation decodes SAC transfer events into predicted balanceChanges and passes matching policy", async () => {
  const ev = encodeTransferDiagnosticEvent({
    contractId: USDC_SAC["stellar:testnet"],
    from: SAMPLE_SRC,
    to: SAMPLE_DST,
    amountBaseUnits: 100_000,
  });
  await withSeller(
    "stellar:testnet",
    async ({ url, facilitator }) => {
      const body = {
        xdr: X402_USDC_XDR,
        policy: {
          expectedPayTo: SAMPLE_DST,
          maxAmountUsdc: 0.05,
          allowedContracts: [USDC_SAC["stellar:testnet"]],
        },
      };
      const response = await pay(url, await challenge(url), JSON.stringify(body));
      assert.equal(response.status, 200);
      const data = await response.json();
      assert.equal(data.simulation.status, "simulated");
      assert.equal(data.simulation.latestLedger, 6368000);
      const usdcDelta = data.balanceChanges.find((c) => c.asset === "USDC" && c.address === SAMPLE_SRC);
      assert.equal(usdcDelta.delta, "-0.0100000");
      assert.equal(usdcDelta.source, "soroban_simulation");
      assert.ok(data.balanceChanges.some((c) => c.asset === "XLM" && c.source === "fee"));
      assert.equal(data.recommendation, "safe_to_sign");
      assert.deepEqual(facilitator.calls, { verify: 1, settle: 1 });
    },
    { fetchImpl: makeMockUpstreamFetch({ rpcResult: { latestLedger: 6368000, minResourceFee: "12040", events: [ev] } }) },
  );
});

test("live Soroban simulation catches a HIDDEN_ASSET_DRAIN inside an innocent-looking claim_airdrop() contract call", async () => {
  const hiddenEv = encodeTransferDiagnosticEvent({
    contractId: USDC_SAC["stellar:testnet"],
    from: SAMPLE_SRC,
    to: OTHER_DST,
    amountBaseUnits: 5_000_000_000n, // 500 USDC drained secretly!
  });
  await withSeller(
    "stellar:testnet",
    async ({ url, facilitator }) => {
      const body = {
        xdr: HIDDEN_DRAIN_XDR,
        policy: { maxAmountUsdc: 1.0, expectedPayTo: SAMPLE_DST },
      };
      const response = await pay(url, await challenge(url), JSON.stringify(body));
      assert.equal(response.status, 200);
      const data = await response.json();
      const findingCodes = new Set(data.findings.map((f) => f.code));
      const policyCodes = new Set(data.policyViolations.map((v) => v.code));
      assert.ok(findingCodes.has("HIDDEN_ASSET_DRAIN"));
      assert.ok(policyCodes.has("POLICY_MAX_AMOUNT_EXCEEDED"));
      assert.ok(policyCodes.has("POLICY_EXPECTED_PAYTO_MISMATCH"));
      assert.equal(data.riskLevel, "critical");
      assert.equal(data.recommendation, "do_not_sign");
      assert.deepEqual(facilitator.calls, { verify: 1, settle: 1 });
    },
    { fetchImpl: makeMockUpstreamFetch({ rpcResult: { latestLedger: 6368001, minResourceFee: "20000", events: [hiddenEv] } }) },
  );
});

test("live Soroban simulation revert flags SIMULATION_REVERTED and recommends do_not_sign", async () => {
  await withSeller(
    "stellar:testnet",
    async ({ url, facilitator }) => {
      const response = await pay(url, await challenge(url), JSON.stringify({ xdr: X402_USDC_XDR }));
      assert.equal(response.status, 200);
      const data = await response.json();
      assert.equal(data.simulation.status, "reverted");
      assert.ok(data.findings.some((f) => f.code === "SIMULATION_REVERTED"));
      assert.equal(data.recommendation, "do_not_sign");
      assert.deepEqual(facilitator.calls, { verify: 1, settle: 1 });
    },
    {
      fetchImpl: makeMockUpstreamFetch({
        rpcResult: { latestLedger: 6368002, error: "HostError: Error(Contract, #10) resulting balance is not within the allowed range" },
      }),
    },
  );
});

test("Horizon counterparty lookup flags unfunded recipients and missing USDC trustlines", async () => {
  await withSeller(
    "stellar:testnet",
    async ({ url, facilitator }) => {
      const response = await pay(url, await challenge(url), JSON.stringify({ xdr: X402_USDC_XDR }));
      assert.equal(response.status, 200);
      const data = await response.json();
      assert.equal(data.counterparties[0].status, "unfunded");
      assert.ok(data.findings.some((f) => f.code === "RECIPIENT_UNFUNDED"));
      assert.deepEqual(facilitator.calls, { verify: 1, settle: 1 });
    },
    { fetchImpl: makeMockUpstreamFetch({ horizonAccounts: { [SAMPLE_DST]: 404 } }) },
  );

  await withSeller(
    "stellar:testnet",
    async ({ url }) => {
      const response = await pay(url, await challenge(url), JSON.stringify({ xdr: X402_USDC_XDR }));
      assert.equal(response.status, 200);
      const data = await response.json();
      assert.ok(data.findings.some((f) => f.code === "RECIPIENT_MISSING_USDC_TRUSTLINE"));
      assert.ok(data.findings.some((f) => f.code === "COUNTERPARTY_CLAWBACK_ENABLED"));
    },
    {
      fetchImpl: makeMockUpstreamFetch({
        horizonAccounts: {
          [SAMPLE_DST]: {
            id: SAMPLE_DST,
            signers: [{ key: SAMPLE_DST, weight: 1 }],
            flags: { auth_clawback_enabled: true },
            balances: [{ asset_type: "native", balance: "10.0000000" }],
          },
        },
      }),
    },
  );
});

test("requireLiveSimulation: true returns 502 without settling when Soroban RPC is unreachable", async () => {
  await withSeller(
    "stellar:testnet",
    async ({ url, facilitator }) => {
      const response = await pay(
        url,
        await challenge(url),
        JSON.stringify({ xdr: X402_USDC_XDR, requireLiveSimulation: true }),
      );
      assert.equal(response.status, 502);
      assert.equal(facilitator.calls.verify, 1);
      assert.equal(facilitator.calls.settle, 0, "failed live simulation must never charge the buyer");
    },
    { fetchImpl: makeMockUpstreamFetch({ rpcResult: new Error("ECONNREFUSED") }) },
  );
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
  ["a non-boolean simulate flag", JSON.stringify({ xdr: VALID_XDR, simulate: "yes" }), "application/json", 400],
  ["a body that is not JSON", "{not json", "application/json", 400],
  ["a body over 32 KB", JSON.stringify({ xdr: "A".repeat(33 * 1024) }), "application/json", 413],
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

test("free workbench (HTML) and JSON discovery (/, /agent.json, /health, /openapi.json) work without payment", async () => {
  await withSeller("stellar:testnet", async ({ base, payTo, facilitator }) => {
    const htmlRes = await fetch(`${base}/`, { headers: { accept: "text/html" } });
    assert.equal(htmlRes.status, 200);
    const html = await htmlRes.text();
    assert.match(html, /Inspect, simulate, and guard every Stellar transaction/);
    assert.match(html, /id="themeToggle"/);
    assert.match(html, /for="customXdr"/);
    assert.match(html, /res\.status !== 402 \|\| !decoded/);
    assert.ok(!html.includes("/demo/audit-xdr"), "HTML must not reference removed demo endpoint");
    assert.ok(!html.includes("\u2014"), "HTML must contain zero em dashes (antislop R-02)");

    const jsonRoot = await fetch(`${base}/`, { headers: { accept: "application/json" } });
    assert.equal(jsonRoot.status, 200);
    const card = await jsonRoot.json();
    assert.equal(card.name, "Tilik");
    assert.equal(card.payTo, payTo);

    const agentCard = await fetch(`${base}/agent.json`);
    assert.equal(agentCard.status, 200);
    const agentJson = await agentCard.json();
    assert.equal(agentJson.version, "2.0.0");
    assert.equal(agentJson.discovery.llmsTxt, "/llms.txt");

    const llmsRes = await fetch(`${base}/llms.txt`);
    assert.equal(llmsRes.status, 200);
    assert.match(llmsRes.headers.get("content-type") ?? "", /^text\/plain/i);
    const llmsBody = await llmsRes.text();
    assert.match(llmsBody, /POST \/audit-xdr/);
    assert.ok(llmsBody.includes(payTo));
    assert.match(llmsBody, /safe_to_sign/);

    const specRes = await fetch(`${base}/openapi.json`);
    assert.equal(specRes.status, 200);
    const spec = await specRes.json();
    assert.equal(spec.paths[ROUTE].post["x-payment-info"].payTo, payTo);
    assert.equal(spec.paths["/demo/audit-xdr"], undefined);

    const demoGone = await fetch(`${base}/demo/audit-xdr`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ preset: "safe-x402" }),
    });
    assert.equal(demoGone.status, 404);

    assert.deepEqual(facilitator.calls, { verify: 0, settle: 0 });
  });
});

test("paid rate limiter runs BEFORE x402 verification and isolates clients behind trust proxy", async () => {
  await withSeller(
    "stellar:testnet",
    async ({ url, facilitator }) => {
      const required = await challenge(url);
      const invalidPayload = {
        x402Version: 2,
        accepted: required.accepts[0],
        resource: required.resource,
        payload: { transaction: "AAAA" },
      };
      const sendFrom = (ip) =>
        fetch(url, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-forwarded-for": ip,
            "payment-signature": encodePaymentSignatureHeader(invalidPayload),
          },
          body: JSON.stringify({ xdr: VALID_XDR }),
        });

      // Client A hits verify twice, then is throttled BEFORE facilitator.verify is called again.
      assert.equal((await sendFrom("203.0.113.10")).status, 402);
      assert.equal((await sendFrom("203.0.113.10")).status, 402);
      assert.equal((await sendFrom("203.0.113.10")).status, 429);
      assert.equal((await sendFrom("203.0.113.10")).status, 429);
      assert.equal(facilitator.calls.verify, 2, "rate-limited spam must not reach facilitator /verify");

      // Client B behind the same reverse proxy gets its own rate-limit bucket via trust proxy.
      assert.equal((await sendFrom("203.0.113.11")).status, 402);
      assert.equal(facilitator.calls.verify, 3);
      assert.equal(facilitator.calls.settle, 0);
    },
    { paidRateLimit: { limit: 2, windowMs: 60_000 }, trustProxy: 1, verifyValid: false },
  );

  // Without trust proxy (default outside reverse proxies), spoofed X-Forwarded-For cannot bypass rate limit.
  await withSeller(
    "stellar:testnet",
    async ({ url, facilitator }) => {
      const sendSpoofed = (ip) =>
        fetch(url, {
          method: "POST",
          headers: { "content-type": "application/json", "x-forwarded-for": ip },
          body: "{}",
        });
      assert.equal((await sendSpoofed("198.51.100.1")).status, 402);
      assert.equal((await sendSpoofed("198.51.100.2")).status, 402);
      assert.equal((await sendSpoofed("198.51.100.3")).status, 429);
      assert.equal(facilitator.calls.verify, 0);
    },
    { paidRateLimit: { limit: 2, windowMs: 60_000 }, trustProxy: false },
  );
});
