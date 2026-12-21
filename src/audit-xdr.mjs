// Tilik v2: Stellar Transaction Envelope XDR Pre-Sign Firewall.
// Combines local XDR/policy auditing with live Soroban RPC simulation (balance diffs, revert detection,
// hidden contract transfer detection) and live Horizon counterparty intelligence.
import {
  FeeBumpTransaction,
  Networks,
  StrKey,
  Transaction,
  TransactionBuilder,
  scValToNative,
} from "@stellar/stellar-sdk";
import { SimulationUnavailableError, simulateSorobanXdr } from "./simulate-soroban.mjs";
import { inspectCounterparties } from "./horizon-intel.mjs";

const MAX_XDR_LENGTH = 12_000;
const BASE64_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/;
const HIGH_TOTAL_FEE_STROOPS = 10_000_000; // 1 XLM
const HIGH_OP_FEE_STROOPS = 1_000_000; // 0.1 XLM
const MAX_TRUSTLINE_LIMIT = "922337203685.4775807";
const STROOPS_PER_UNIT = 1e7;

export const USDC_SAC = {
  "stellar:testnet": "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
  "stellar:pubnet": "CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75",
};

const USDC_CLASSIC_ISSUER = {
  "stellar:testnet": "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
  "stellar:pubnet": "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN",
};

const NETWORK_PASSPHRASES = {
  "stellar:testnet": Networks.TESTNET,
  "stellar:pubnet": Networks.PUBLIC,
};

export class InvalidXdrError extends Error {}
export { SimulationUnavailableError };

function isValidStellarAddress(value) {
  return typeof value === "string" && (StrKey.isValidEd25519PublicKey(value) || StrKey.isValidContract(value));
}

function normalizeTargetNetwork(raw, defaultNetwork) {
  if (raw === undefined || raw === null || raw === "") return defaultNetwork;
  if (typeof raw !== "string") {
    throw new InvalidXdrError("targetNetwork must be 'testnet', 'pubnet', 'stellar:testnet', or 'stellar:pubnet'");
  }
  const value = raw.trim().toLowerCase();
  if (value === "testnet" || value === "stellar:testnet") return "stellar:testnet";
  if (value === "pubnet" || value === "mainnet" || value === "stellar:pubnet") return "stellar:pubnet";
  throw new InvalidXdrError("targetNetwork must be 'testnet', 'pubnet', 'stellar:testnet', or 'stellar:pubnet'");
}

function validatePolicy(rawPolicy) {
  if (rawPolicy === undefined || rawPolicy === null) return null;
  if (typeof rawPolicy !== "object" || Array.isArray(rawPolicy)) {
    throw new InvalidXdrError("policy must be a JSON object");
  }
  const policy = {};

  if (rawPolicy.expectedPayTo !== undefined) {
    if (!isValidStellarAddress(rawPolicy.expectedPayTo)) {
      throw new InvalidXdrError("policy.expectedPayTo must be a valid Stellar public (G...) or contract (C...) address");
    }
    policy.expectedPayTo = rawPolicy.expectedPayTo;
  }

  if (rawPolicy.maxAmountUsdc !== undefined) {
    if (typeof rawPolicy.maxAmountUsdc !== "number" || !Number.isFinite(rawPolicy.maxAmountUsdc) || rawPolicy.maxAmountUsdc < 0) {
      throw new InvalidXdrError("policy.maxAmountUsdc must be a non-negative number");
    }
    policy.maxAmountUsdc = rawPolicy.maxAmountUsdc;
  }

  if (rawPolicy.maxFeeXlm !== undefined) {
    if (typeof rawPolicy.maxFeeXlm !== "number" || !Number.isFinite(rawPolicy.maxFeeXlm) || rawPolicy.maxFeeXlm < 0) {
      throw new InvalidXdrError("policy.maxFeeXlm must be a non-negative number");
    }
    policy.maxFeeXlm = rawPolicy.maxFeeXlm;
  }

  if (rawPolicy.allowedDestinations !== undefined) {
    if (!Array.isArray(rawPolicy.allowedDestinations) || !rawPolicy.allowedDestinations.every(isValidStellarAddress)) {
      throw new InvalidXdrError("policy.allowedDestinations must be an array of valid Stellar addresses (G... or C...)");
    }
    policy.allowedDestinations = [...new Set(rawPolicy.allowedDestinations)];
  }

  if (rawPolicy.allowedContracts !== undefined) {
    if (
      !Array.isArray(rawPolicy.allowedContracts) ||
      !rawPolicy.allowedContracts.every((c) => typeof c === "string" && StrKey.isValidContract(c))
    ) {
      throw new InvalidXdrError("policy.allowedContracts must be an array of valid Soroban contract addresses (C...)");
    }
    policy.allowedContracts = [...new Set(rawPolicy.allowedContracts)];
  }

  if (rawPolicy.forbidOps !== undefined) {
    if (!Array.isArray(rawPolicy.forbidOps) || !rawPolicy.forbidOps.every((op) => typeof op === "string" && op.trim() !== "")) {
      throw new InvalidXdrError("policy.forbidOps must be an array of non-empty operation type strings");
    }
    policy.forbidOps = [...new Set(rawPolicy.forbidOps.map((op) => op.trim()))];
  }

  if (rawPolicy.requireMaxTimeSeconds !== undefined) {
    if (
      typeof rawPolicy.requireMaxTimeSeconds !== "number" ||
      !Number.isInteger(rawPolicy.requireMaxTimeSeconds) ||
      rawPolicy.requireMaxTimeSeconds < 1
    ) {
      throw new InvalidXdrError("policy.requireMaxTimeSeconds must be a positive integer");
    }
    policy.requireMaxTimeSeconds = rawPolicy.requireMaxTimeSeconds;
  }

  return policy;
}

function formatAsset(asset) {
  if (!asset) return "unknown";
  if (typeof asset.isNative === "function" && asset.isNative()) return "XLM";
  if (asset.code && asset.issuer) return `${asset.code}:${asset.issuer}`;
  if (asset.type === "liquidity_pool_shares") return "liquidity_pool_shares";
  return String(asset.code ?? "custom");
}

function stroopsToXlm(stroops) {
  return (stroops / STROOPS_PER_UNIT).toFixed(7);
}

function baseUnitsToDecimal(amountBigInt) {
  const negative = amountBigInt < 0n;
  const abs = negative ? -amountBigInt : amountBigInt;
  const whole = abs / 10_000_000n;
  const frac = (abs % 10_000_000n).toString().padStart(7, "0");
  return `${negative ? "-" : ""}${whole}.${frac}`;
}

function formatMemo(memo) {
  if (!memo || memo.type === "none") return { type: "none", value: null };
  const raw = memo.value;
  if (Buffer.isBuffer(raw)) {
    return {
      type: memo.type,
      value: memo.type === "text" ? raw.toString("utf8") : raw.toString("hex"),
    };
  }
  return { type: memo.type, value: raw === undefined ? null : String(raw) };
}

function extractHostFunctionInfo(op, targetNetwork) {
  try {
    const fn = op.func;
    const arm = typeof fn?.switch === "function" ? fn.switch().name : "unknown";
    const info = { hostFunctionType: arm, authEntriesCount: Array.isArray(op.auth) ? op.auth.length : 0 };

    if (arm === "hostFunctionTypeInvokeContract") {
      const invoke = fn.invokeContract();
      const addr = invoke.contractAddress();
      if (addr.switch().name === "scAddressTypeContract") {
        info.contractId = StrKey.encodeContract(addr.contractId());
      }
      info.functionName = invoke.functionName().toString("utf8");

      const args = invoke.args();
      if (info.functionName === "transfer" && args.length === 3) {
        try {
          const [from, to, amountRaw] = args.map((arg) => scValToNative(arg));
          if (typeof from === "string" && typeof to === "string" && (typeof amountRaw === "bigint" || typeof amountRaw === "number")) {
            const amountBigInt = typeof amountRaw === "bigint" ? amountRaw : BigInt(amountRaw);
            info.tokenTransfer = {
              contractId: info.contractId ?? null,
              isOfficialUsdcSac: info.contractId === USDC_SAC[targetNetwork],
              from,
              to,
              amountBaseUnits: amountBigInt.toString(),
              amountUsdc: baseUnitsToDecimal(amountBigInt),
            };
          }
        } catch {
          // Leave tokenTransfer undefined if args do not decode as standard SEP-41 transfer.
        }
      }
    }
    return info;
  } catch {
    return { hostFunctionType: "unknown", authEntriesCount: Array.isArray(op.auth) ? op.auth.length : 0 };
  }
}

function summarizeOperation(op, index, txSource, targetNetwork) {
  const source = op.source ?? txSource;
  switch (op.type) {
    case "payment": {
      const asset = formatAsset(op.asset);
      return {
        index,
        type: op.type,
        source,
        summary: `Send ${op.amount} ${asset} to ${op.destination}`,
        details: { destination: op.destination, asset, amount: op.amount },
      };
    }
    case "pathPaymentStrictSend":
    case "pathPaymentStrictReceive": {
      const sendAsset = formatAsset(op.sendAsset);
      const destAsset = formatAsset(op.destAsset);
      return {
        index,
        type: op.type,
        source,
        summary: `Path payment ${sendAsset} -> ${destAsset} to ${op.destination}`,
        details: {
          destination: op.destination,
          sendAsset,
          destAsset,
          sendAmount: op.sendAmount ?? op.sendMax,
          destAmount: op.destAmount ?? op.destMin,
        },
      };
    }
    case "createAccount":
      return {
        index,
        type: op.type,
        source,
        summary: `Create account ${op.destination} with ${op.startingBalance} XLM`,
        details: { destination: op.destination, startingBalance: op.startingBalance },
      };
    case "changeTrust": {
      const asset = formatAsset(op.line);
      const limit = op.limit ?? MAX_TRUSTLINE_LIMIT;
      return {
        index,
        type: op.type,
        source,
        summary: `Set trustline ${asset} (limit ${limit})`,
        details: { asset, limit },
      };
    }
    case "accountMerge":
      return {
        index,
        type: op.type,
        source,
        summary: `Merge and delete account into ${op.destination}`,
        details: { destination: op.destination },
      };
    case "setOptions":
      return {
        index,
        type: op.type,
        source,
        summary: "Modify account options, thresholds, flags, or signers",
        details: {
          masterWeight: op.masterWeight ?? null,
          lowThreshold: op.lowThreshold ?? null,
          medThreshold: op.medThreshold ?? null,
          highThreshold: op.highThreshold ?? null,
          homeDomain: op.homeDomain ?? null,
          setFlags: op.setFlags ?? null,
          clearFlags: op.clearFlags ?? null,
          hasSignerChange: op.signer !== undefined,
          signerWeight: op.signer?.weight ?? null,
        },
      };
    case "clawback":
      return {
        index,
        type: op.type,
        source,
        summary: `Clawback ${op.amount} ${formatAsset(op.asset)} from ${op.from}`,
        details: { from: op.from, asset: formatAsset(op.asset), amount: op.amount },
      };
    case "clawbackClaimableBalance":
      return {
        index,
        type: op.type,
        source,
        summary: `Clawback claimable balance ${op.balanceId}`,
        details: { balanceId: op.balanceId },
      };
    case "setTrustLineFlags":
      return {
        index,
        type: op.type,
        source,
        summary: `Update trustline flags for ${op.trustor} on ${formatAsset(op.asset)}`,
        details: { trustor: op.trustor, asset: formatAsset(op.asset), flags: op.flags ?? {} },
      };
    case "invokeHostFunction": {
      const details = extractHostFunctionInfo(op, targetNetwork);
      const tt = details.tokenTransfer;
      const label = tt
        ? `Transfer ${tt.amountUsdc} ${tt.isOfficialUsdcSac ? "USDC (official SAC)" : `token (${tt.contractId})`} to ${tt.to}`
        : details.contractId
          ? `Invoke Soroban ${details.functionName ?? "fn"} on ${details.contractId}`
          : `Invoke Soroban host function (${details.hostFunctionType})`;
      return { index, type: op.type, source, summary: label, details };
    }
    default:
      return { index, type: op.type, source, summary: `Execute ${op.type}`, details: {} };
  }
}

function evaluateTimeBounds(timeBounds, nowSeconds) {
  if (!timeBounds) {
    return { minTime: "0", maxTime: "0", isUnbounded: true, isExpired: false };
  }
  const minTime = String(timeBounds.minTime ?? "0");
  const maxTime = String(timeBounds.maxTime ?? "0");
  const maxNum = Number(maxTime);
  const isUnbounded = !Number.isFinite(maxNum) || maxNum === 0;
  const isExpired = !isUnbounded && maxNum < nowSeconds;
  return { minTime, maxTime, isUnbounded, isExpired };
}

function decimalStringToBaseUnits(amountStr) {
  const str = String(amountStr ?? "0").trim();
  const [wholePart = "0", fracPart = ""] = str.split(".");
  const padded = (fracPart + "0000000").slice(0, 7);
  return BigInt(wholePart) * 10_000_000n + BigInt(padded);
}

function computeBalanceChanges({ innerTx, operations, simulation, targetNetwork }) {
  const ledger = new Map();
  const addDelta = (address, asset, contractId, deltaBaseUnits, source) => {
    if (!address || deltaBaseUnits === 0n) return;
    const key = `${address}|${asset}|${contractId ?? ""}`;
    const existing = ledger.get(key) ?? { address, asset, contractId: contractId ?? null, deltaBaseUnits: 0n, source };
    existing.deltaBaseUnits += deltaBaseUnits;
    if (source === "soroban_simulation") existing.source = source;
    ledger.set(key, existing);
  };

  // 1. Authoritative Soroban VM simulated token transfers (catches hidden inner-contract transfers!)
  if (simulation?.status === "simulated" && Array.isArray(simulation.transfers)) {
    for (const tr of simulation.transfers) {
      const units = BigInt(tr.amountBaseUnits);
      if (tr.from) addDelta(tr.from, tr.asset, tr.contractId, -units, "soroban_simulation");
      if (tr.to) addDelta(tr.to, tr.asset, tr.contractId, units, "soroban_simulation");
    }
  } else if (simulation?.status !== "reverted") {
    // Fallback to static SAC transfer decoding if simulation was skipped or unavailable
    for (const op of operations) {
      const tt = op.details?.tokenTransfer;
      if (!tt) continue;
      const units = BigInt(tt.amountBaseUnits);
      const asset = tt.isOfficialUsdcSac ? "USDC" : `TOKEN:${(tt.contractId ?? "").slice(0, 8)}...`;
      addDelta(tt.from, asset, tt.contractId, -units, "xdr_static");
      addDelta(tt.to, asset, tt.contractId, units, "xdr_static");
    }
  }

  // 2. Classic operations
  const officialIssuer = USDC_CLASSIC_ISSUER[targetNetwork];
  for (const op of innerTx.operations) {
    const src = op.source ?? innerTx.source;
    if (op.type === "payment") {
      const units = decimalStringToBaseUnits(op.amount);
      const asset =
        op.asset?.isNative?.()
          ? "XLM"
          : op.asset?.code === "USDC" && op.asset?.issuer === officialIssuer
            ? "USDC"
            : formatAsset(op.asset);
      addDelta(src, asset, null, -units, "classic_xdr");
      addDelta(op.destination, asset, null, units, "classic_xdr");
    } else if (op.type === "createAccount") {
      const units = decimalStringToBaseUnits(op.startingBalance);
      addDelta(src, "XLM", null, -units, "classic_xdr");
      addDelta(op.destination, "XLM", null, units, "classic_xdr");
    } else if (op.type === "clawback") {
      const units = decimalStringToBaseUnits(op.amount);
      const asset = op.asset?.code === "USDC" && op.asset?.issuer === officialIssuer ? "USDC" : formatAsset(op.asset);
      addDelta(op.from, asset, null, -units, "classic_xdr");
    }
  }

  return [...ledger.values()]
    .filter((entry) => entry.deltaBaseUnits !== 0n)
    .map((entry) => ({
      address: entry.address,
      asset: entry.asset,
      contractId: entry.contractId,
      delta: `${entry.deltaBaseUnits > 0n ? "+" : ""}${baseUnitsToDecimal(entry.deltaBaseUnits)}`,
      direction: entry.deltaBaseUnits < 0n ? "out" : "in",
      source: entry.source,
    }));
}

function analyzeFindings({ innerTx, operations, feeStroops, timeBounds, memo, simulation, counterparties, targetNetwork }) {
  const findings = [];
  const add = (code, severity, scoreImpact, message, operationIndex = null) => {
    findings.push(
      operationIndex === null
        ? { code, severity, scoreImpact, message }
        : { code, severity, scoreImpact, message, operationIndex },
    );
  };

  if (timeBounds.isUnbounded) {
    add(
      "UNBOUNDED_TIMEBOUNDS",
      "medium",
      15,
      "Transaction has no maxTime expiration; a signed envelope could be replayed indefinitely.",
    );
  } else if (timeBounds.isExpired) {
    add("EXPIRED_TIMEBOUNDS", "high", 25, `Transaction maxTime (${timeBounds.maxTime}) is already in the past.`);
  }

  const opCount = Math.max(operations.length, 1);
  if (feeStroops > HIGH_TOTAL_FEE_STROOPS || feeStroops / opCount > HIGH_OP_FEE_STROOPS) {
    add(
      "HIGH_FEE",
      "medium",
      20,
      `Fee of ${stroopsToXlm(feeStroops)} XLM (${feeStroops} stroops) is unusually high.`,
    );
  }

  if (operations.length > 3) {
    add("BATCH_TRANSACTION", "low", 5, `Envelope bundles ${operations.length} operations; verify each operation independently.`);
  }

  let hasPaymentWithoutMemo = false;

  for (const [index, op] of innerTx.operations.entries()) {
    if (op.type === "accountMerge") {
      add("ACCOUNT_MERGE", "critical", 60, `Operation ${index} merges and deletes the account into ${op.destination}.`, index);
    }

    if (op.type === "setOptions") {
      if (op.masterWeight === 0) {
        add("MASTER_WEIGHT_ZERO", "critical", 55, `Operation ${index} sets masterWeight to 0, locking out the primary signing key.`, index);
      }
      if (op.signer !== undefined) {
        add("SIGNER_MODIFIED", "high", 35, `Operation ${index} modifies account signers (weight ${op.signer.weight ?? "unknown"}).`, index);
      }
      if (op.lowThreshold !== undefined || op.medThreshold !== undefined || op.highThreshold !== undefined) {
        add("THRESHOLD_MODIFIED", "high", 30, `Operation ${index} changes signature thresholds.`, index);
      }
    }

    if (op.type === "clawback" || op.type === "clawbackClaimableBalance") {
      add("CLAWBACK_OPERATION", "high", 35, `Operation ${index} performs an asset clawback.`, index);
    }

    if (op.type === "setTrustLineFlags") {
      add("TRUSTLINE_FLAGS_MODIFIED", "medium", 20, `Operation ${index} modifies trustline authorization flags.`, index);
    }

    if (op.type === "invokeHostFunction") {
      const info = operations[index]?.details ?? {};
      const tt = info.tokenTransfer;
      if (tt) {
        if (!tt.isOfficialUsdcSac) {
          add(
            "NON_OFFICIAL_TOKEN_CONTRACT",
            "high",
            35,
            `Operation ${index} calls transfer() on ${tt.contractId}, which is NOT the official Circle USDC SAC for this network.`,
            index,
          );
        }
      } else {
        const target = info.contractId ? `${info.contractId}::${info.functionName ?? "fn"}` : info.hostFunctionType;
        add(
          "SOROBAN_CONTRACT_CALL",
          "medium",
          15,
          `Operation ${index} invokes Soroban host function (${target}); inspect simulated balance changes before signing.`,
          index,
        );
      }
    }

    if (op.type === "changeTrust") {
      const limit = op.limit ?? MAX_TRUSTLINE_LIMIT;
      if (limit === MAX_TRUSTLINE_LIMIT) {
        add("UNLIMITED_TRUSTLINE", "low", 10, `Operation ${index} sets an unlimited trustline limit (${MAX_TRUSTLINE_LIMIT}).`, index);
      }
    }

    if (
      (op.type === "payment" || op.type === "pathPaymentStrictSend" || op.type === "pathPaymentStrictReceive") &&
      memo.type === "none"
    ) {
      hasPaymentWithoutMemo = true;
    }
  }

  if (hasPaymentWithoutMemo) {
    add("PAYMENT_WITHOUT_MEMO", "low", 5, "Payment operation has no memo; custodial exchanges and anchors often require a memo.");
  }

  // Live Soroban simulation findings
  if (simulation?.status === "reverted") {
    add(
      "SIMULATION_REVERTED",
      "high",
      60,
      `Live Soroban simulation failed (transaction will revert on-chain): ${simulation.error}`,
    );
  }
  if (simulation?.restoreRequired) {
    add(
      "FOOTPRINT_RESTORE_REQUIRED",
      "medium",
      15,
      "Soroban simulation indicates archived contract state must be restored before execution.",
    );
  }
  if (simulation?.status === "simulated") {
    const topLevelTransfers = new Set(
      operations
        .map((op) => op.details?.tokenTransfer)
        .filter(Boolean)
        .map((tt) => `${tt.contractId}|${tt.from}|${tt.to}|${tt.amountBaseUnits}`),
    );
    for (const tr of simulation.transfers ?? []) {
      const key = `${tr.contractId}|${tr.from}|${tr.to}|${tr.amountBaseUnits}`;
      if (tr.from === innerTx.source && !topLevelTransfers.has(key)) {
        add(
          "HIDDEN_ASSET_DRAIN",
          "critical",
          70,
          `Hidden inner contract ${tr.kind} drains ${tr.amountFormatted} ${tr.asset} from ${tr.from} to ${tr.to ?? "burn"} — not visible in top-level XDR arguments!`,
        );
      }
    }
    for (const appr of simulation.approvals ?? []) {
      const amt = Number(appr.amountBaseUnits) / STROOPS_PER_UNIT;
      const isLarge = amt >= 1000;
      add(
        "TOKEN_APPROVAL_GRANTED",
        isLarge ? "high" : "medium",
        isLarge ? 40 : 20,
        `Simulated contract grants ${appr.spender} approval to spend ${appr.amountFormatted} ${appr.asset} from ${appr.from}.`,
      );
    }
  }

  // Live Horizon counterparty intelligence findings
  if (Array.isArray(counterparties) && counterparties.length > 0) {
    const byAddr = new Map(counterparties.map((c) => [c.address, c]));
    const officialIssuer = USDC_CLASSIC_ISSUER[targetNetwork];
    const sendingUsdcTo = new Set();
    const fundingNotCreateTo = new Set();

    for (const [index, op] of innerTx.operations.entries()) {
      const details = operations[index]?.details ?? {};
      if (op.type === "payment") {
        fundingNotCreateTo.add(op.destination);
        if (op.asset?.code === "USDC" && op.asset?.issuer === officialIssuer) sendingUsdcTo.add(op.destination);
      } else if (details.tokenTransfer) {
        fundingNotCreateTo.add(details.tokenTransfer.to);
        if (details.tokenTransfer.isOfficialUsdcSac) sendingUsdcTo.add(details.tokenTransfer.to);
      }
    }
    for (const tr of simulation?.transfers ?? []) {
      if (tr.to) {
        fundingNotCreateTo.add(tr.to);
        if (tr.isOfficialUsdcSac) sendingUsdcTo.add(tr.to);
      }
    }

    for (const addr of fundingNotCreateTo) {
      const info = byAddr.get(addr);
      if (!info) continue;
      if (info.status === "unfunded") {
        add(
          "RECIPIENT_UNFUNDED",
          "high",
          35,
          `Horizon check: recipient ${addr} does not exist on ${targetNetwork} (unfunded account — transfer will fail).`,
        );
      } else if (info.status === "active") {
        if (sendingUsdcTo.has(addr) && !info.hasUsdcTrustline) {
          add(
            "RECIPIENT_MISSING_USDC_TRUSTLINE",
            "high",
            35,
            `Horizon check: recipient ${addr} lacks a Circle USDC trustline on ${targetNetwork} (transfer will fail with op_no_trust).`,
          );
        }
        if (info.flags?.authClawbackEnabled) {
          add(
            "COUNTERPARTY_CLAWBACK_ENABLED",
            "medium",
            15,
            `Horizon check: counterparty ${addr} has auth_clawback_enabled set.`,
          );
        }
      }
    }
  }

  return findings;
}

function evaluatePolicy({ policy, innerTx, operations, feeStroops, timeBounds, targetNetwork, nowSeconds, simulation }) {
  if (!policy) return [];
  const violations = [];
  const fail = (code, severity, message, operationIndex = null) => {
    violations.push(operationIndex === null ? { code, severity, message } : { code, severity, message, operationIndex });
  };

  if (policy.maxFeeXlm !== undefined) {
    const feeXlm = feeStroops / STROOPS_PER_UNIT;
    if (feeXlm > policy.maxFeeXlm) {
      fail("POLICY_MAX_FEE_EXCEEDED", "high", `Fee ${feeXlm.toFixed(7)} XLM exceeds policy maxFeeXlm (${policy.maxFeeXlm}).`);
    }
  }

  if (policy.requireMaxTimeSeconds !== undefined) {
    if (timeBounds.isUnbounded) {
      fail(
        "POLICY_MAX_TIME_EXCEEDED",
        "high",
        `Transaction has no maxTime, violating policy requireMaxTimeSeconds (${policy.requireMaxTimeSeconds}s).`,
      );
    } else {
      const ttl = Number(timeBounds.maxTime) - nowSeconds;
      if (ttl > policy.requireMaxTimeSeconds) {
        fail(
          "POLICY_MAX_TIME_EXCEEDED",
          "high",
          `Transaction expires in ${ttl}s, exceeding policy requireMaxTimeSeconds (${policy.requireMaxTimeSeconds}s).`,
        );
      }
    }
  }

  const officialIssuer = USDC_CLASSIC_ISSUER[targetNetwork];
  let totalUsdc = 0;

  for (const [index, op] of innerTx.operations.entries()) {
    const details = operations[index]?.details ?? {};

    if (policy.forbidOps?.includes(op.type)) {
      fail("POLICY_FORBIDDEN_OPERATION", "critical", `Operation ${index} (${op.type}) is forbidden by policy.forbidOps.`, index);
    }

    const destination =
      details.tokenTransfer?.to ??
      (["payment", "pathPaymentStrictSend", "pathPaymentStrictReceive", "createAccount", "accountMerge"].includes(op.type)
        ? op.destination
        : null);

    if (destination && policy.expectedPayTo && destination !== policy.expectedPayTo) {
      fail(
        "POLICY_EXPECTED_PAYTO_MISMATCH",
        "critical",
        `Operation ${index} sends to ${destination}, which does not match policy.expectedPayTo (${policy.expectedPayTo}).`,
        index,
      );
    }

    if (destination && policy.allowedDestinations && !policy.allowedDestinations.includes(destination)) {
      fail(
        "POLICY_DESTINATION_NOT_ALLOWED",
        "critical",
        `Operation ${index} targets ${destination}, which is not in policy.allowedDestinations.`,
        index,
      );
    }

    if (op.type === "invokeHostFunction" && details.contractId && policy.allowedContracts) {
      if (!policy.allowedContracts.includes(details.contractId)) {
        fail(
          "POLICY_CONTRACT_NOT_ALLOWED",
          "critical",
          `Operation ${index} invokes contract ${details.contractId}, which is not in policy.allowedContracts.`,
          index,
        );
      }
    }

    if (policy.maxAmountUsdc !== undefined) {
      if (details.tokenTransfer) {
        if (!details.tokenTransfer.isOfficialUsdcSac) {
          fail(
            "POLICY_UNVERIFIED_TOKEN_CONTRACT",
            "critical",
            `Operation ${index} calls transfer() on non-official USDC contract ${details.tokenTransfer.contractId}.`,
            index,
          );
        } else if (simulation?.status !== "simulated") {
          totalUsdc += Number(details.tokenTransfer.amountBaseUnits) / STROOPS_PER_UNIT;
        }
      } else if (op.type === "payment" && op.asset?.code === "USDC" && op.asset?.issuer === officialIssuer) {
        totalUsdc += Number(op.amount);
      }
    }
  }

  // Enforce policy on LIVE simulated Soroban transfers too (catches hidden drains!)
  if (simulation?.status === "simulated") {
    for (const tr of simulation.transfers ?? []) {
      if (tr.to && policy.expectedPayTo && tr.to !== policy.expectedPayTo) {
        fail(
          "POLICY_EXPECTED_PAYTO_MISMATCH",
          "critical",
          `Simulated contract transfer sends to ${tr.to}, violating policy.expectedPayTo (${policy.expectedPayTo}).`,
        );
      }
      if (tr.to && policy.allowedDestinations && !policy.allowedDestinations.includes(tr.to)) {
        fail(
          "POLICY_DESTINATION_NOT_ALLOWED",
          "critical",
          `Simulated contract transfer sends to ${tr.to}, which is not in policy.allowedDestinations.`,
        );
      }
      if (policy.maxAmountUsdc !== undefined && tr.from === innerTx.source && tr.isOfficialUsdcSac) {
        totalUsdc += Number(tr.amountBaseUnits) / STROOPS_PER_UNIT;
      }
    }
  }

  if (policy.maxAmountUsdc !== undefined && totalUsdc > policy.maxAmountUsdc + 1e-12) {
    fail(
      "POLICY_MAX_AMOUNT_EXCEEDED",
      "critical",
      `Total USDC transfer (${totalUsdc.toFixed(7)} USDC) exceeds policy.maxAmountUsdc (${policy.maxAmountUsdc} USDC).`,
    );
  }

  // Deduplicate identical policy violation codes on the same operation
  const seen = new Set();
  return violations.filter((v) => {
    const k = `${v.code}|${v.operationIndex ?? "tx"}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

function scoreSummary(findings, policyViolations) {
  const rawScore = findings.reduce((sum, item) => sum + item.scoreImpact, 0);
  const policyBoost = policyViolations.length > 0 ? 80 : 0;
  const riskScore = Math.min(100, Math.max(rawScore, policyBoost));
  const hasCritical =
    findings.some((item) => item.severity === "critical") ||
    policyViolations.some((item) => item.severity === "critical");
  const hasRevert = findings.some((item) => item.code === "SIMULATION_REVERTED");
  const hasPolicyViolation = policyViolations.length > 0;
  const riskLevel =
    hasCritical || riskScore >= 75
      ? "critical"
      : riskScore >= 50 || hasRevert
        ? "high"
        : riskScore >= 20
          ? "medium"
          : "low";
  const recommendation =
    hasCritical || hasPolicyViolation || hasRevert || riskScore >= 60
      ? "do_not_sign"
      : riskScore >= 20
        ? "review_required"
        : "safe_to_sign";
  return { riskScore, riskLevel, recommendation };
}

function buildExplanation({ operations, x402Payment, findings, policyViolations, riskScore, riskLevel, recommendation, feeXlm, simulation }) {
  const opSummary = x402Payment
    ? `x402 token transfer of ${x402Payment.amountUsdc} ${x402Payment.isOfficialUsdcSac ? "USDC (official SAC)" : "unverified token"} to ${x402Payment.to}`
    : `${operations.length} operation(s) (${operations.map((o) => o.type).join(", ")})`;

  const simNote =
    simulation?.status === "simulated" && simulation.latestLedger
      ? ` Verified live on Soroban ledger #${simulation.latestLedger}.`
      : "";

  if (recommendation === "safe_to_sign") {
    return `Safe to sign (${riskLevel}, score ${riskScore}/100): ${opSummary} with fee ${feeXlm} XLM.${simNote} No security findings or policy violations detected.`;
  }

  const reasons = [...policyViolations.map((v) => v.code), ...findings.map((f) => f.code)].slice(0, 4);
  const prefix = recommendation === "do_not_sign" ? "DO NOT SIGN" : "Review required";
  return `${prefix} (${riskLevel}, score ${riskScore}/100) for ${opSummary}: flagged ${reasons.join(", ")}.${simNote}`;
}

function parseRequestCore(body, defaultNetwork) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new InvalidXdrError("request body must be a JSON object containing an xdr string");
  }
  const rawXdr = body.xdr;
  if (typeof rawXdr !== "string") {
    throw new InvalidXdrError("xdr is required (base64-encoded Stellar TransactionEnvelope)");
  }
  const xdrString = rawXdr.trim();
  if (xdrString.length === 0 || xdrString.length > MAX_XDR_LENGTH) {
    throw new InvalidXdrError(`xdr must be a non-empty base64 string up to ${MAX_XDR_LENGTH} characters`);
  }
  if (xdrString.length % 4 !== 0 || !BASE64_PATTERN.test(xdrString)) {
    throw new InvalidXdrError("xdr must be valid base64");
  }
  if (body.simulate !== undefined && typeof body.simulate !== "boolean") {
    throw new InvalidXdrError("simulate must be a boolean");
  }
  if (body.requireLiveSimulation !== undefined && typeof body.requireLiveSimulation !== "boolean") {
    throw new InvalidXdrError("requireLiveSimulation must be a boolean");
  }

  const targetNetwork = normalizeTargetNetwork(body.targetNetwork, defaultNetwork);
  const policy = validatePolicy(body.policy);
  const passphrase = NETWORK_PASSPHRASES[targetNetwork];

  let parsed;
  try {
    parsed = TransactionBuilder.fromXDR(xdrString, passphrase);
  } catch {
    throw new InvalidXdrError("invalid Stellar TransactionEnvelope XDR");
  }

  const isFeeBump = parsed instanceof FeeBumpTransaction;
  if (!isFeeBump && !(parsed instanceof Transaction)) {
    throw new InvalidXdrError("unsupported Stellar XDR envelope type");
  }

  return {
    xdrString,
    targetNetwork,
    policy,
    parsed,
    isFeeBump,
    innerTx: isFeeBump ? parsed.innerTransaction : parsed,
    simulate: body.simulate ?? true,
    requireLiveSimulation: body.requireLiveSimulation ?? false,
  };
}

function assembleReport({ parsed, isFeeBump, innerTx, targetNetwork, policy, nowSeconds, simulation, counterparties }) {
  const feeStroops = Number(parsed.fee);
  const feeXlm = stroopsToXlm(feeStroops);
  const memo = formatMemo(innerTx.memo);
  const timeBounds = evaluateTimeBounds(innerTx.timeBounds, nowSeconds);
  const operations = innerTx.operations.map((op, index) => summarizeOperation(op, index, innerTx.source, targetNetwork));
  const x402Payment = operations.find((op) => op.details?.tokenTransfer)?.details.tokenTransfer ?? null;
  const balanceChanges = computeBalanceChanges({ innerTx, operations, simulation, targetNetwork });
  const findings = analyzeFindings({ innerTx, operations, feeStroops, timeBounds, memo, simulation, counterparties, targetNetwork });
  const policyViolations = evaluatePolicy({
    policy,
    innerTx,
    operations,
    feeStroops,
    timeBounds,
    targetNetwork,
    nowSeconds,
    simulation,
  });
  const { riskScore, riskLevel, recommendation } = scoreSummary(findings, policyViolations);
  const explanation = buildExplanation({
    operations,
    x402Payment,
    findings,
    policyViolations,
    riskScore,
    riskLevel,
    recommendation,
    feeXlm,
    simulation,
  });

  return {
    service: "tilik-xdr-guard",
    version: "2.0.0",
    targetNetwork,
    envelopeType: isFeeBump ? "fee_bump" : "transaction",
    txHash: parsed.hash().toString("hex"),
    source: innerTx.source,
    ...(isFeeBump ? { feeSource: parsed.feeSource, innerFeeStroops: Number(innerTx.fee) } : {}),
    sequence: String(innerTx.sequence),
    feeStroops,
    feeXlm,
    memo,
    timeBounds,
    signaturesCount: parsed.signatures.length,
    operationsCount: operations.length,
    operations,
    x402Payment,
    balanceChanges,
    simulation,
    counterparties,
    findings,
    policyViolations,
    riskScore,
    riskLevel,
    recommendation,
    explanation,
  };
}

export function auditTransactionXdr(
  body,
  { defaultNetwork = "stellar:testnet", nowSeconds = Math.floor(Date.now() / 1000) } = {},
) {
  const core = parseRequestCore(body, defaultNetwork);
  return assembleReport({
    ...core,
    nowSeconds,
    simulation: { status: "skipped", transfers: [], approvals: [], eventsCount: 0 },
    counterparties: [],
  });
}

export async function auditTransactionXdrLive(
  body,
  {
    defaultNetwork = "stellar:testnet",
    nowSeconds = Math.floor(Date.now() / 1000),
    fetchImpl = globalThis.fetch,
    rpcUrl,
    horizonUrl,
  } = {},
) {
  const core = parseRequestCore(body, defaultNetwork);
  const operations = core.innerTx.operations.map((op, index) =>
    summarizeOperation(op, index, core.innerTx.source, core.targetNetwork),
  );

  if (!core.simulate) {
    return assembleReport({
      ...core,
      nowSeconds,
      simulation: { status: "skipped", transfers: [], approvals: [], eventsCount: 0 },
      counterparties: [],
    });
  }

  const staticDestinations = operations
    .map((op) => op.details?.tokenTransfer?.to ?? op.details?.destination ?? null)
    .filter(Boolean);

  const simulation = await simulateSorobanXdr({
    xdrString: core.xdrString,
    targetNetwork: core.targetNetwork,
    operations,
    officialUsdcSac: USDC_SAC[core.targetNetwork],
    rpcUrl,
    fetchImpl,
    requireLive: core.requireLiveSimulation,
  });

  const simDestinations = (simulation.transfers ?? []).map((t) => t.to).filter(Boolean);
  const counterparties = await inspectCounterparties({
    addresses: [...staticDestinations, ...simDestinations],
    targetNetwork: core.targetNetwork,
    horizonUrl,
    fetchImpl,
  });

  return assembleReport({ ...core, nowSeconds, simulation, counterparties });
}
