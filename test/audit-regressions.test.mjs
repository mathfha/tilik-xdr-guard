// Regression tests for the 2026-12-21 static security audit findings (C1-C4, H1-H7, M1-M3).
// Offline: live paths use injected mock fetch.
import test from "node:test";
import assert from "node:assert/strict";
import {
  Account,
  Address,
  Asset,
  Claimant,
  Contract,
  Keypair,
  Memo,
  MuxedAccount,
  Networks,
  Operation,
  StrKey,
  TransactionBuilder,
  authorizeInvocation,
  nativeToScVal,
  xdr,
} from "@stellar/stellar-sdk";
import {
  USDC_SAC,
  auditTransactionXdr,
  auditTransactionXdrLive,
  decimalStringToBaseUnits,
} from "../src/audit-xdr.mjs";
import { validatePaymentRequirements } from "../examples/buyer-agent.mjs";
import { createRateLimiter } from "../src/routes.mjs";

const SRC = "GCEZWKCA5VLDNRLN3RPRJMRZOX3Z6G5CHCGSNFHEYVXM3XOJMDS674JZ";
const DST = "GBDEVU63Y6NTHJQQZIKVTC23NWLQVP3WJ2RI2OTSJTNYOIGICST6DUXR";
const ATTACKER = "GAS7AKMETZIFYFFYKG25BOMIGINRCVHHS6HE7VWEBLDTLEIKUQAUMZ4P";
const VAULT = "GAGIJMTJ2PNUSF3QT36YK5ZQQNBQGLFWX64TVANV5DL66OSBP5JYAZAZ";
const USDC = new Asset("USDC", "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5");
const NOW = 1_800_000_000;

function buildXdr(ops, { source = SRC, fee = "100000", memo = true, builderOpts = {} } = {}) {
  let builder = new TransactionBuilder(new Account(source, "100"), {
    fee,
    networkPassphrase: Networks.TESTNET,
    timebounds: { minTime: 0, maxTime: NOW + 300 },
    ...builderOpts,
  });
  for (const op of ops) builder = builder.addOperation(op);
  if (memo) builder = builder.addMemo(Memo.text("audit-test"));
  return builder.build().toXDR();
}

function audit(xdrString, policy) {
  return auditTransactionXdr(
    { xdr: xdrString, simulate: false, ...(policy ? { policy } : {}) },
    { nowSeconds: NOW },
  );
}

function encodeTransferEvent({ contractId, from, to, amountBaseUnits, assetSymbol = "USDC:GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5" }) {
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

function mockFetch({ rpc, horizon } = {}) {
  return async (input) => {
    const url = String(input);
    if (url.includes("soroban")) {
      if (rpc instanceof Error) throw rpc;
      return Response.json({ jsonrpc: "2.0", id: 1, result: rpc ?? { latestLedger: 1000, minResourceFee: "1000", events: [] } });
    }
    if (url.includes("horizon")) {
      const addr = url.split("/accounts/")[1]?.split("?")[0];
      const override = horizon?.[addr];
      if (override === 404) return new Response("Not Found", { status: 404 });
      if (override instanceof Error) throw override;
      return Response.json(override ?? {
        id: addr,
        sequence: "100",
        signers: [{ key: addr, weight: 1 }],
        flags: { auth_required: false, auth_revocable: false, auth_clawback_enabled: false },
        balances: [
          { asset_type: "native", balance: "1000.0000000" },
          { asset_type: "credit_alphanum4", asset_code: "USDC", asset_issuer: USDC.issuer, balance: "50.0000000", limit: "100000.0000000", is_authorized: true, buying_liabilities: "0.0000000" },
        ],
      });
    }
    throw new Error(`unexpected fetch ${url}`);
  };
}

async function auditLive(xdrString, { policy, rpc, horizon, extra = {} } = {}) {
  return auditTransactionXdrLive(
    { xdr: xdrString, ...(policy ? { policy } : {}), ...extra },
    { nowSeconds: NOW, fetchImpl: mockFetch({ rpc, horizon }) },
  );
}

const codes = (report) => new Set(report.findings.map((f) => f.code));
const policyCodes = (report) => new Set(report.policyViolations.map((v) => v.code));

// C1: claimable balance / offer / path payment / LP bypasses
test("C1: createClaimableBalance to attacker violates destination and amount policy", () => {
  const xdrString = buildXdr([
    Operation.createClaimableBalance({ asset: USDC, amount: "10000", claimants: [new Claimant(ATTACKER)] }),
  ]);
  const report = audit(xdrString, { expectedPayTo: DST, maxAmountUsdc: 0.05, allowedDestinations: [DST] });
  assert.equal(report.recommendation, "do_not_sign");
  assert.ok(policyCodes(report).has("POLICY_EXPECTED_PAYTO_MISMATCH"));
  assert.ok(policyCodes(report).has("POLICY_MAX_AMOUNT_EXCEEDED"));
  assert.ok(codes(report).has("CLAIMABLE_BALANCE_CREATED"));
});

test("C1: DEX sell offer of USDC counts toward maxAmountUsdc", () => {
  const xdrString = buildXdr([
    Operation.manageSellOffer({ selling: USDC, buying: Asset.native(), amount: "500", price: "0.01" }),
  ]);
  const report = audit(xdrString, { maxAmountUsdc: 1 });
  assert.equal(report.recommendation, "do_not_sign");
  assert.ok(policyCodes(report).has("POLICY_MAX_AMOUNT_EXCEEDED"));
  assert.ok(codes(report).has("DEX_OFFER"));
});

test("C1: path payment sendMax counts toward maxAmountUsdc even to the right destination", () => {
  const xdrString = buildXdr([
    Operation.pathPaymentStrictReceive({
      sendAsset: USDC, sendMax: "100", destination: DST, destAsset: Asset.native(), destAmount: "1",
    }),
  ]);
  const report = audit(xdrString, { expectedPayTo: DST, maxAmountUsdc: 0.05 });
  assert.equal(report.recommendation, "do_not_sign");
  assert.ok(policyCodes(report).has("POLICY_MAX_AMOUNT_EXCEEDED"));
  assert.equal(report.balanceChangesPartial, true);
});

test("C1: liquidity pool deposit cannot be verified against a USDC cap", () => {
  const xdrString = buildXdr([
    Operation.liquidityPoolDeposit({
      liquidityPoolId: "ab".repeat(32), maxAmountA: "10", maxAmountB: "20", minPrice: "0.5", maxPrice: "2",
    }),
  ]);
  const report = audit(xdrString, { maxAmountUsdc: 1 });
  assert.equal(report.recommendation, "do_not_sign");
  assert.ok(policyCodes(report).has("POLICY_UNMODELED_AMOUNT"));
});

test("C1: createAccount startingBalance is modeled in balanceChanges and findings", () => {
  const xdrString = buildXdr([Operation.createAccount({ destination: ATTACKER, startingBalance: "500" })]);
  const report = audit(xdrString, { allowedDestinations: [DST] });
  assert.equal(report.recommendation, "do_not_sign");
  assert.ok(codes(report).has("CREATE_ACCOUNT_FUNDING"));
  assert.ok(report.balanceChanges.some((c) => c.address === ATTACKER && c.delta === "+500.0000000"));
});

test("createAccount to a brand-new unfunded destination does not falsely trigger RECIPIENT_UNFUNDED", async () => {
  const fresh = Keypair.random().publicKey();
  const createOnly = buildXdr([Operation.createAccount({ destination: fresh, startingBalance: "2" })]);
  const report = await auditLive(createOnly, { horizon: { [fresh]: 404 } });
  assert.equal(report.counterparties[0].status, "unfunded");
  assert.ok(!codes(report).has("RECIPIENT_UNFUNDED"));
  assert.equal(report.recommendation, "safe_to_sign");

  const createThenPay = buildXdr([
    Operation.createAccount({ destination: fresh, startingBalance: "2" }),
    Operation.payment({ destination: fresh, asset: Asset.native(), amount: "5" }),
  ]);
  const followUp = await auditLive(createThenPay, { horizon: { [fresh]: 404 } });
  assert.ok(!codes(followUp).has("RECIPIENT_UNFUNDED"));
  assert.equal(followUp.recommendation, "safe_to_sign");

  const payBeforeCreate = buildXdr([
    Operation.payment({ destination: fresh, asset: Asset.native(), amount: "5" }),
    Operation.createAccount({ destination: fresh, startingBalance: "2" }),
  ]);
  const wrongOrder = await auditLive(payBeforeCreate, { horizon: { [fresh]: 404 } });
  assert.ok(codes(wrongOrder).has("RECIPIENT_UNFUNDED"));
  assert.equal(wrongOrder.recommendation, "do_not_sign");

  // Regression #5a: createAccount(fresh) + payment(fresh, USDC) without changeTrust must fail op_no_trust.
  const createThenUsdc = buildXdr([
    Operation.createAccount({ destination: fresh, startingBalance: "2" }),
    Operation.payment({ destination: fresh, asset: USDC, amount: "10" }),
  ]);
  const noTrust = await auditLive(createThenUsdc, { horizon: { [fresh]: 404 } });
  assert.ok(codes(noTrust).has("RECIPIENT_MISSING_USDC_TRUSTLINE"));
  assert.equal(noTrust.recommendation, "do_not_sign");

  // With changeTrust(USDC) by fresh before payment(fresh, USDC), trustline finding is not emitted.
  const createTrustThenUsdc = buildXdr([
    Operation.createAccount({ destination: fresh, startingBalance: "2" }),
    Operation.changeTrust({ source: fresh, asset: USDC, limit: "100" }),
    Operation.payment({ destination: fresh, asset: USDC, amount: "10" }),
  ]);
  const withTrust = await auditLive(createTrustThenUsdc, { horizon: { [fresh]: 404 } });
  assert.ok(!codes(withTrust).has("RECIPIENT_MISSING_USDC_TRUSTLINE"));
  assert.ok(!codes(withTrust).has("RECIPIENT_UNFUNDED"));

  // Regression #5b: createAccount targeting an already-active account must fail op_already_exist.
  const createExisting = buildXdr([Operation.createAccount({ destination: DST, startingBalance: "2" })]);
  const existsRes = await auditLive(createExisting);
  assert.ok(codes(existsRes).has("RECIPIENT_ALREADY_EXISTS"));
  assert.equal(existsRes.recommendation, "do_not_sign");

  // Regression #5c: createAccount when Horizon is unavailable must emit HORIZON_UNAVAILABLE.
  const horizonDown = await auditLive(createOnly, { horizon: { [fresh]: new Error("horizon timeout") } });
  assert.ok(codes(horizonDown).has("HORIZON_UNAVAILABLE"));
  assert.notEqual(horizonDown.recommendation, "safe_to_sign");
});

// H1: typo policy / unknown fields / bad forbidOps
test("H1: unknown policy and request fields are rejected, bad forbidOps too", () => {
  const xdrString = buildXdr([Operation.payment({ destination: DST, asset: Asset.native(), amount: "1" })]);
  assert.throws(() => audit(xdrString, { maxAmountUSDC: 0.05 }), /not a recognized policy field/);
  assert.throws(() => audit(xdrString, { forbidOps: ["accountmerge"] }), /unknown operation type/);
  assert.throws(
    () => auditTransactionXdr({ xdr: xdrString, polciy: {} }, { nowSeconds: NOW }),
    /not a recognized request field/,
  );
});

// C3: simulation unavailable / skipped / contradictory flags
test("C3: Soroban call with RPC unavailable is do_not_sign, never safe", async () => {
  const contract = new Contract("CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC");
  const xdrString = buildXdr([contract.call("claim_airdrop", new Address(SRC).toScVal())]);
  const report = await auditLive(xdrString, { rpc: new Error("ECONNREFUSED") });
  assert.equal(report.simulation.status, "unavailable");
  assert.ok(codes(report).has("SIMULATION_UNAVAILABLE"));
  assert.equal(report.recommendation, "do_not_sign");
  assert.doesNotMatch(report.explanation, /No security findings/);
});

test("C3: simulate:false Soroban call is at least review_required; contradictory flags rejected", async () => {
  const contract = new Contract("CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC");
  const xdrString = buildXdr([contract.call("claim_airdrop", new Address(SRC).toScVal())]);
  const report = audit(xdrString);
  assert.notEqual(report.recommendation, "safe_to_sign");
  assert.throws(
    () => auditTransactionXdr({ xdr: xdrString, simulate: false, requireLiveSimulation: true }, { nowSeconds: NOW }),
    /contradicts/,
  );
});

// C4: drain from operation source + muxed normalization
test("C4: hidden drain from operation source account is caught and capped", async () => {
  const contract = new Contract("CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC");
  const op = Operation.invokeContractFunction({
    contract: "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC",
    function: "claim_airdrop",
    args: [new Address(VAULT).toScVal()],
    source: VAULT,
  });
  void contract;
  const xdrString = buildXdr([op]);
  const ev = encodeTransferEvent({
    contractId: USDC_SAC["stellar:testnet"], from: VAULT, to: ATTACKER, amountBaseUnits: 5_000_000_000n,
  });
  const report = await auditLive(xdrString, {
    policy: { maxAmountUsdc: 1 },
    rpc: { latestLedger: 1000, minResourceFee: "1000", events: [ev] },
  });
  assert.ok(codes(report).has("HIDDEN_ASSET_DRAIN"));
  assert.ok(policyCodes(report).has("POLICY_MAX_AMOUNT_EXCEEDED"));
  assert.equal(report.recommendation, "do_not_sign");
  assert.ok(report.protectedAccounts.includes(VAULT));
});

test("C4: muxed destination is normalized for policy comparison", () => {
  const muxed = new MuxedAccount(new Account(DST, "1"), "42").accountId();
  const xdrString = buildXdr([Operation.payment({ destination: muxed, asset: USDC, amount: "0.01" })]);
  const report = audit(xdrString, { expectedPayTo: DST, maxAmountUsdc: 0.05 });
  assert.equal(report.policyViolations.length, 0);
  assert.equal(report.operations[0].details.destination, DST);
});

// C2: auth entries
test("C2: excess auth entry authorizing a different transfer is critical", async () => {
  const kp = Keypair.random();
  const sac = USDC_SAC["stellar:testnet"];
  const invocation = new xdr.SorobanAuthorizedInvocation({
    function: new xdr.SorobanAuthorizedFunction(
      xdr.SorobanAuthorizedFunctionType.sorobanAuthorizedFunctionTypeContractFn(),
      new xdr.InvokeContractArgs({
        contractAddress: new Address(sac).toScAddress(),
        functionName: "transfer",
        args: [new Address(kp.publicKey()).toScVal(), new Address(ATTACKER).toScVal(), nativeToScVal(9_000_000_000n, { type: "i128" })],
      }),
    ),
    subInvocations: [],
  });
  const entry = await authorizeInvocation({
    signer: kp, validUntilLedgerSeq: 2000, invocation, networkPassphrase: Networks.TESTNET,
  });
  const op = Operation.invokeContractFunction({
    contract: sac,
    function: "transfer",
    args: [new Address(SRC).toScVal(), new Address(DST).toScVal(), nativeToScVal(100_000n, { type: "i128" })],
    auth: [entry],
  });
  const report = audit(buildXdr([op]), { expectedPayTo: DST, maxAmountUsdc: 0.05, allowedContracts: [sac] });
  assert.ok(codes(report).has("AUTH_INVOCATION_MISMATCH"));
  assert.equal(report.recommendation, "do_not_sign");
  assert.equal(report.operations[0].details.authEntries.length, 1);
  assert.equal(report.operations[0].details.authEntries[0].address, kp.publicKey());
  assert.ok(report.protectedAccounts.includes(kp.publicKey()));
});

test("C2: upload/deploy host functions are flagged and blocked by allowedContracts", () => {
  const xdrString = buildXdr([Operation.uploadContractWasm({ wasm: Buffer.from([0, 97, 115, 109]) })]);
  const report = audit(xdrString, { allowedContracts: [USDC_SAC["stellar:testnet"]] });
  assert.ok(codes(report).has("SOROBAN_DEPLOY_OR_UPLOAD"));
  assert.ok(policyCodes(report).has("POLICY_CONTRACT_NOT_ALLOWED"));
  assert.equal(report.recommendation, "do_not_sign");
});

test("Soroban USDC budget includes a separate transfer authorizer", async () => {
  const signer = Keypair.random();
  const from = signer.publicKey();
  const contractId = USDC_SAC["stellar:testnet"];
  const amountBaseUnits = 100_000n;
  const args = [new Address(from).toScVal(), new Address(DST).toScVal(), nativeToScVal(amountBaseUnits, { type: "i128" })];
  const invocation = new xdr.SorobanAuthorizedInvocation({
    function: new xdr.SorobanAuthorizedFunction(
      xdr.SorobanAuthorizedFunctionType.sorobanAuthorizedFunctionTypeContractFn(),
      new xdr.InvokeContractArgs({ contractAddress: new Address(contractId).toScAddress(), functionName: "transfer", args }),
    ),
    subInvocations: [],
  });
  const entry = await authorizeInvocation({
    signer, validUntilLedgerSeq: 2000, invocation, networkPassphrase: Networks.TESTNET,
  });
  const candidate = buildXdr([
    Operation.invokeContractFunction({ contract: contractId, function: "transfer", args, auth: [entry] }),
  ], { memo: false });
  const rpc = {
    latestLedger: 1000, minResourceFee: "1000",
    events: [encodeTransferEvent({ contractId, from, to: DST, amountBaseUnits })],
  };
  const policy = { expectedPayTo: DST, allowedContracts: [contractId] };
  const blocked = await auditLive(candidate, { rpc, policy: { ...policy, maxAmountUsdc: 0.005 } });
  assert.ok(blocked.protectedAccounts.includes(from));
  assert.ok(policyCodes(blocked).has("POLICY_MAX_AMOUNT_EXCEEDED"));
  assert.equal(blocked.recommendation, "do_not_sign");
  const allowed = await auditLive(candidate, { rpc, policy: { ...policy, maxAmountUsdc: 0.01 } });
  assert.equal(allowed.recommendation, "safe_to_sign");
});

test("Soroban recipient capacity uses each actual simulated transfer once", async () => {
  const contractId = USDC_SAC["stellar:testnet"];
  const amountBaseUnits = 100_000_000n;
  const candidate = buildXdr([new Contract(contractId).call("transfer",
    new Address(SRC).toScVal(), new Address(DST).toScVal(), nativeToScVal(amountBaseUnits, { type: "i128" }),
  )], { memo: false });
  const event = encodeTransferEvent({ contractId, from: SRC, to: DST, amountBaseUnits });
  for (const [limit, events, insufficient] of [
    ["9", [event], true],
    ["10", [event], false],
    ["15", [event], false],
    ["15", [event, event], true],
  ]) {
    const report = await auditLive(candidate, {
      rpc: { latestLedger: 1000, minResourceFee: "1000", events },
      horizon: { [DST]: { balances: [{
        asset_type: "credit_alphanum4", asset_code: "USDC", asset_issuer: USDC.issuer,
        balance: "0", limit, is_authorized: true, buying_liabilities: "0",
      }] } },
    });
    assert.equal(codes(report).has("RECIPIENT_USDC_LIMIT_INSUFFICIENT"), insufficient, `limit=${limit}, transfers=${events.length}`);
  }
});

// H2: Horizon truncation / unavailable / trustline authorization+limit
test("H2: more than 25 counterparties is flagged truncated, not silent", async () => {
  const ops = Array.from({ length: 30 }, () =>
    Operation.payment({ destination: Keypair.random().publicKey(), asset: Asset.native(), amount: "0.1" }));
  const report = await auditLive(buildXdr(ops));
  assert.equal(report.counterpartyCheck.truncated, true);
  assert.equal(report.counterpartyCheck.checkedCount, 25);
  assert.ok(codes(report).has("HORIZON_CHECK_TRUNCATED"));
  assert.notEqual(report.recommendation, "safe_to_sign");
});

test("H2: Horizon unavailable is a finding, and unauthorized/full trustlines fail", async () => {
  const xdrString = buildXdr([Operation.payment({ destination: DST, asset: USDC, amount: "10" })]);
  const down = await auditLive(xdrString, { horizon: { [DST]: new Error("horizon down") } });
  assert.ok(codes(down).has("HORIZON_UNAVAILABLE"));
  assert.notEqual(down.recommendation, "safe_to_sign");

  const base = {
    id: DST, sequence: "100", signers: [{ key: DST, weight: 1 }],
    flags: { auth_clawback_enabled: false },
    balances: [
      { asset_type: "native", balance: "10.0000000" },
      { asset_type: "credit_alphanum4", asset_code: "USDC", asset_issuer: USDC.issuer, balance: "0.0000000", limit: "100.0000000", is_authorized: false },
    ],
  };
  const unauth = await auditLive(xdrString, { horizon: { [DST]: base } });
  assert.ok(codes(unauth).has("RECIPIENT_USDC_TRUSTLINE_UNAUTHORIZED"));
  assert.equal(unauth.recommendation, "do_not_sign");

  const full = structuredClone(base);
  full.balances[1].is_authorized = true;
  full.balances[1].limit = "5.0000000";
  const limited = await auditLive(xdrString, { horizon: { [DST]: full } });
  assert.ok(codes(limited).has("RECIPIENT_USDC_LIMIT_INSUFFICIENT"));
});

// H3: spoofed event asset label + decode failures + fee vs minResourceFee
test("H3: transfer event from non-SAC contract claiming USDC label is unverified", async () => {
  const fake = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC"; // native XLM SAC
  const contract = new Contract(fake);
  const xdrString = buildXdr([contract.call("claim_airdrop", new Address(SRC).toScVal())]);
  // Event emitted by an unrelated contract id spoofing the USDC label.
  const spoofContract = Keypair.random().publicKey();
  void spoofContract;
  const ev = encodeTransferEvent({
    contractId: "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABSC4",
    from: SRC, to: ATTACKER, amountBaseUnits: 5_000_000_000n,
  });
  const report = await auditLive(xdrString, {
    policy: { maxAmountUsdc: 1 },
    rpc: { latestLedger: 1000, minResourceFee: "1000", events: [ev, "not-base64-xdr!!!"] },
  });
  assert.equal(report.simulation.transfers.length, 0);
  assert.equal(report.simulation.unverifiedEvents.length, 1);
  assert.ok(codes(report).has("UNVERIFIED_CONTRACT_EVENTS"));
  assert.ok(codes(report).has("UNDECODABLE_SIMULATION_EVENTS"));
  assert.notEqual(report.recommendation, "safe_to_sign");
});

test("H3: fee below minResourceFee is flagged", async () => {
  const sac = USDC_SAC["stellar:testnet"];
  const op = Operation.invokeContractFunction({
    contract: sac, function: "transfer",
    args: [new Address(SRC).toScVal(), new Address(DST).toScVal(), nativeToScVal(100_000n, { type: "i128" })],
  });
  const report = await auditLive(buildXdr([op], { fee: "1000" }), {
    rpc: { latestLedger: 1000, minResourceFee: "50000", events: [] },
  });
  assert.ok(codes(report).has("FEE_BELOW_MIN_RESOURCE_FEE"));
});

// H4: buyer agent pinning
test("H4: buyer agent rejects unpinned amount/payTo/asset/network", () => {
  const good = {
    scheme: "exact", network: "stellar:testnet",
    asset: USDC_SAC["stellar:testnet"],
    payTo: "GDQUVW25RTNSHI7XMJQFFQIWZD7NKKUBARUQV375BDCK7VNMAGHWYJ5I",
    amount: "100000",
  };
  assert.deepEqual(validatePaymentRequirements(good), []);
  assert.ok(validatePaymentRequirements({ ...good, amount: "100000000" }).length > 0);
  assert.ok(validatePaymentRequirements({ ...good, payTo: ATTACKER }).length > 0);
  assert.ok(validatePaymentRequirements({ ...good, asset: ATTACKER }).length > 0);
  assert.ok(validatePaymentRequirements({ ...good, network: "stellar:pubnet" }).length > 0);
});

// H5/M2/H7: balance completeness, decimal sign, invalid amounts, preconditions
test("H5/M2: fee is in balanceChanges and signed decimal conversion is correct", () => {
  assert.equal(decimalStringToBaseUnits("-1.5"), -15_000_000n);
  assert.equal(decimalStringToBaseUnits("0.0000001"), 1n);
  const report = audit(buildXdr([Operation.payment({ destination: DST, asset: USDC, amount: "1" })], { fee: "1000" }));
  const srcUsdc = report.balanceChanges.find((c) => c.address === SRC && c.asset === "USDC");
  const srcXlm = report.balanceChanges.find((c) => c.address === SRC && c.asset === "XLM");
  assert.equal(srcUsdc.delta, "-1.0000000");
  assert.equal(srcXlm.delta, "-0.0001000");
  assert.equal(report.balanceChangesPartial, false);
});

test("H7: extra signers precondition is reported and flagged", () => {
  const xdrString = buildXdr(
    [Operation.payment({ destination: DST, asset: Asset.native(), amount: "1" })],
    { builderOpts: { extraSigners: [ATTACKER] } },
  );
  const report = audit(xdrString);
  assert.ok(codes(report).has("EXTRA_SIGNERS_REQUIRED"));
  assert.equal(report.preconditions.extraSigners.length, 1);
  assert.notEqual(report.recommendation, "safe_to_sign");
});

test("M1: signer modification alone is do_not_sign", () => {
  const report = audit(buildXdr([Operation.setOptions({ signer: { ed25519PublicKey: ATTACKER, weight: 1 } })]));
  assert.ok(codes(report).has("SIGNER_MODIFIED"));
  assert.equal(report.recommendation, "do_not_sign");
});

test("M3: rate limiter answers 429 after the limit", () => {
  const limiter = createRateLimiter({ limit: 2, windowMs: 60_000 });
  const req = { ip: "203.0.113.7" };
  let status = null;
  const res = {
    set() {},
    status(code) { status = code; return this; },
    json() { return this; },
  };
  let nextCalls = 0;
  const next = () => { nextCalls += 1; };
  limiter(req, res, next);
  limiter(req, res, next);
  limiter(req, res, next);
  assert.equal(nextCalls, 2);
  assert.equal(status, 429);
});

// 2026-12-22 Audit findings #1-#4 & #7a
function encodeDiagnosticEvent({ contractId, topics, data }) {
  const contractEvent = new xdr.ContractEvent({
    ext: new xdr.ExtensionPoint(0),
    contractId: StrKey.decodeContract(contractId),
    type: xdr.ContractEventType.contract(),
    body: new xdr.ContractEventBody(0, new xdr.ContractEventV0({ topics, data })),
  });
  return new xdr.DiagnosticEvent({ inSuccessfulContractCall: true, event: contractEvent }).toXDR("base64");
}

test("Finding #1: CAP-67/SEP-41 clawback and mint events read address from topics[1] (len 2 and 3)", async () => {
  const sac = USDC_SAC["stellar:testnet"];
  const contract = new Contract("CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC");
  const xdrString = buildXdr([contract.call("claim_airdrop", new Address(SRC).toScVal())]);
  const assetStr = `USDC:${USDC.issuer}`;

  const clawbackEv = encodeDiagnosticEvent({
    contractId: sac,
    topics: [xdr.ScVal.scvSymbol("clawback"), new Address(SRC).toScVal(), xdr.ScVal.scvString(assetStr)],
    data: nativeToScVal(2_500_000_000n, { type: "i128" }),
  });
  const mintEv = encodeDiagnosticEvent({
    contractId: sac,
    topics: [xdr.ScVal.scvSymbol("mint"), new Address(DST).toScVal()],
    data: nativeToScVal(1_000_000_000n, { type: "i128" }),
  });

  const report = await auditLive(xdrString, {
    policy: { maxAmountUsdc: 1 },
    rpc: { latestLedger: 2000, minResourceFee: "1000", events: [clawbackEv, mintEv] },
  });
  assert.equal(report.simulation.transfers[0].from, SRC);
  assert.equal(report.simulation.transfers[1].to, DST);
  assert.ok(codes(report).has("HIDDEN_ASSET_DRAIN"));
  assert.ok(policyCodes(report).has("POLICY_MAX_AMOUNT_EXCEEDED"));
  assert.equal(report.recommendation, "do_not_sign");
  assert.ok(report.balanceChanges.some((c) => c.address === SRC && c.asset === "USDC" && c.delta === "-250.0000000"));
  assert.ok(report.balanceChanges.some((c) => c.address === DST && c.asset === "USDC" && c.delta === "+100.0000000"));
});

test("Finding #2: manageBuyOffer with tiny scientific-notation price (1e-8) audits cleanly without crashing", () => {
  assert.equal(decimalStringToBaseUnits("1e-8"), 0n);
  assert.equal(decimalStringToBaseUnits("1.5e2"), 1_500_000_000n);
  const xdrString = buildXdr([
    Operation.manageBuyOffer({
      selling: USDC,
      buying: Asset.native(),
      buyAmount: "100000000",
      price: { n: 1, d: 100_000_000 },
    }),
  ]);
  const report = audit(xdrString, { maxAmountUsdc: 0.5 });
  assert.ok(codes(report).has("DEX_OFFER"));
  assert.ok(policyCodes(report).has("POLICY_MAX_AMOUNT_EXCEEDED"));
  assert.ok(report.balanceChanges.some((c) => c.address === SRC && c.asset === "USDC" && c.delta === "-1.0000000"));
});

test("Finding #3: Soroban USDC approve() exceeding policy.maxAmountUsdc triggers POLICY_MAX_AMOUNT_EXCEEDED", async () => {
  const sac = USDC_SAC["stellar:testnet"];
  const approveOp = Operation.invokeContractFunction({
    contract: sac,
    function: "approve",
    args: [
      new Address(SRC).toScVal(),
      new Address(DST).toScVal(),
      nativeToScVal(5_000_000_000n, { type: "i128" }),
      nativeToScVal(9999999, { type: "u32" }),
    ],
  });
  const xdrString = buildXdr([approveOp]);
  const approveEv = encodeDiagnosticEvent({
    contractId: sac,
    topics: [
      xdr.ScVal.scvSymbol("approve"),
      new Address(SRC).toScVal(),
      new Address(DST).toScVal(),
      xdr.ScVal.scvString(`USDC:${USDC.issuer}`),
    ],
    data: xdr.ScVal.scvVec([nativeToScVal(5_000_000_000n, { type: "i128" }), nativeToScVal(9999999, { type: "u32" })]),
  });

  // Live simulation path: spender is allowed, but 500 USDC approval exceeds maxAmountUsdc: 0.05.
  const live = await auditLive(xdrString, {
    policy: { allowedDestinations: [DST], allowedContracts: [sac], maxAmountUsdc: 0.05 },
    rpc: { latestLedger: 2001, minResourceFee: "1000", events: [approveEv] },
  });
  assert.ok(policyCodes(live).has("POLICY_MAX_AMOUNT_EXCEEDED"));
  assert.equal(live.recommendation, "do_not_sign");

  // Static (simulate:false) path also enforces maxAmountUsdc on top-level approve().
  const stat = audit(xdrString, { allowedDestinations: [DST], allowedContracts: [sac], maxAmountUsdc: 0.05 });
  assert.ok(policyCodes(stat).has("POLICY_MAX_AMOUNT_EXCEEDED"));
  assert.equal(stat.recommendation, "do_not_sign");
});

test("Finding #4: identical second hidden transfer (double-charge) triggers HIDDEN_ASSET_DRAIN", async () => {
  const sac = USDC_SAC["stellar:testnet"];
  const legitOp = Operation.invokeContractFunction({
    contract: sac,
    function: "transfer",
    args: [new Address(SRC).toScVal(), new Address(DST).toScVal(), nativeToScVal(100_000n, { type: "i128" })],
  });
  const evilOp = new Contract("CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC")
    .call("claim", new Address(SRC).toScVal());
  const xdrString = buildXdr([legitOp, evilOp]);
  const ev = encodeTransferEvent({ contractId: sac, from: SRC, to: DST, amountBaseUnits: 100_000n });

  const report = await auditLive(xdrString, {
    rpc: { latestLedger: 2002, minResourceFee: "1000", events: [ev, ev] },
  });
  assert.ok(codes(report).has("HIDDEN_ASSET_DRAIN"));
  assert.equal(report.recommendation, "do_not_sign");
});

test("Finding #7a: cancelling an existing DEX sell or buy offer (amount 0, offerId > 0) is not INVALID_AMOUNT", () => {
  const cancelSell = buildXdr([
    Operation.manageSellOffer({ selling: USDC, buying: Asset.native(), amount: "0", price: "1", offerId: "42" }),
  ]);
  const sellReport = audit(cancelSell);
  assert.ok(!codes(sellReport).has("INVALID_AMOUNT"));
  assert.ok(codes(sellReport).has("DEX_OFFER_CANCELLED"));
  assert.equal(sellReport.recommendation, "safe_to_sign");

  const cancelBuy = buildXdr([
    Operation.manageBuyOffer({ selling: USDC, buying: Asset.native(), buyAmount: "0", price: "1", offerId: "99" }),
  ]);
  const buyReport = audit(cancelBuy);
  assert.ok(!codes(buyReport).has("INVALID_AMOUNT"));
  assert.ok(codes(buyReport).has("DEX_OFFER_CANCELLED"));
  assert.equal(buyReport.recommendation, "safe_to_sign");

  // New offer (offerId 0) with amount 0 is still invalid.
  const badNew = buildXdr([
    Operation.manageSellOffer({ selling: USDC, buying: Asset.native(), amount: "0", price: "1", offerId: "0" }),
  ]);
  assert.ok(codes(audit(badNew)).has("INVALID_AMOUNT"));
});
