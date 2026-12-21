// Tilik: pure local Stellar Transaction Envelope XDR pre-sign firewall (zero external network calls).
// Decodes classic, FeeBump, and Soroban/x402 USDC SAC transactions, evaluates built-in security rules
// plus optional caller-supplied agent policy, and returns a machine-readable sign verdict.
import {
  FeeBumpTransaction,
  Networks,
  StrKey,
  Transaction,
  TransactionBuilder,
  scValToNative,
} from "@stellar/stellar-sdk";

const MAX_XDR_LENGTH = 12_000;
const BASE64_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/;
const HIGH_TOTAL_FEE_STROOPS = 10_000_000; // 1 XLM
const HIGH_OP_FEE_STROOPS = 1_000_000; // 0.1 XLM
const MAX_TRUSTLINE_LIMIT = "922337203685.4775807";
const USDC_DECIMALS = 1e7;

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
  return (stroops / USDC_DECIMALS).toFixed(7);
}

function baseUnitsToUsdc(amountBigInt) {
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

      // Inspect SEP-41 / SAC transfer(from, to, amount) used by Stellar x402 payments.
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
              amountUsdc: baseUnitsToUsdc(amountBigInt),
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

function analyzeFindings({ innerTx, operations, feeStroops, timeBounds, memo }) {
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
    add(
      "EXPIRED_TIMEBOUNDS",
      "high",
      25,
      `Transaction maxTime (${timeBounds.maxTime}) is already in the past.`,
    );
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
    add(
      "BATCH_TRANSACTION",
      "low",
      5,
      `Envelope bundles ${operations.length} operations; verify each operation independently.`,
    );
  }

  let hasPaymentWithoutMemo = false;

  for (const [index, op] of innerTx.operations.entries()) {
    if (op.type === "accountMerge") {
      add(
        "ACCOUNT_MERGE",
        "critical",
        60,
        `Operation ${index} merges and deletes the account into ${op.destination}.`,
        index,
      );
    }

    if (op.type === "setOptions") {
      if (op.masterWeight === 0) {
        add(
          "MASTER_WEIGHT_ZERO",
          "critical",
          55,
          `Operation ${index} sets masterWeight to 0, locking out the primary signing key.`,
          index,
        );
      }
      if (op.signer !== undefined) {
        add(
          "SIGNER_MODIFIED",
          "high",
          35,
          `Operation ${index} modifies account signers (weight ${op.signer.weight ?? "unknown"}).`,
          index,
        );
      }
      if (op.lowThreshold !== undefined || op.medThreshold !== undefined || op.highThreshold !== undefined) {
        add(
          "THRESHOLD_MODIFIED",
          "high",
          30,
          `Operation ${index} changes signature thresholds.`,
          index,
        );
      }
    }

    if (op.type === "clawback" || op.type === "clawbackClaimableBalance") {
      add("CLAWBACK_OPERATION", "high", 35, `Operation ${index} performs an asset clawback.`, index);
    }

    if (op.type === "setTrustLineFlags") {
      add(
        "TRUSTLINE_FLAGS_MODIFIED",
        "medium",
        20,
        `Operation ${index} modifies trustline authorization flags.`,
        index,
      );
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
          `Operation ${index} invokes Soroban host function (${target}); inspect contract state effects before signing.`,
          index,
        );
      }
    }

    if (op.type === "changeTrust") {
      const limit = op.limit ?? MAX_TRUSTLINE_LIMIT;
      if (limit === MAX_TRUSTLINE_LIMIT) {
        add(
          "UNLIMITED_TRUSTLINE",
          "low",
          10,
          `Operation ${index} sets an unlimited trustline limit (${MAX_TRUSTLINE_LIMIT}).`,
          index,
        );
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
    add(
      "PAYMENT_WITHOUT_MEMO",
      "low",
      5,
      "Payment operation has no memo; custodial exchanges and anchors often require a memo.",
    );
  }

  return findings;
}

function evaluatePolicy({ policy, innerTx, operations, feeStroops, timeBounds, targetNetwork, nowSeconds }) {
  if (!policy) return [];
  const violations = [];
  const fail = (code, severity, message, operationIndex = null) => {
    violations.push(
      operationIndex === null ? { code, severity, message } : { code, severity, message, operationIndex },
    );
  };

  if (policy.maxFeeXlm !== undefined) {
    const feeXlm = feeStroops / USDC_DECIMALS;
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
    const summaryOp = operations[index];
    const details = summaryOp?.details ?? {};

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
        const amt = Number(details.tokenTransfer.amountBaseUnits) / USDC_DECIMALS;
        if (!details.tokenTransfer.isOfficialUsdcSac) {
          fail(
            "POLICY_UNVERIFIED_TOKEN_CONTRACT",
            "critical",
            `Operation ${index} calls transfer() on non-official USDC contract ${details.tokenTransfer.contractId}.`,
            index,
          );
        } else {
          totalUsdc += amt;
        }
      } else if (op.type === "payment" && op.asset?.code === "USDC" && op.asset?.issuer === officialIssuer) {
        totalUsdc += Number(op.amount);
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

  return violations;
}

function scoreSummary(findings, policyViolations) {
  const rawScore = findings.reduce((sum, item) => sum + item.scoreImpact, 0);
  const policyBoost = policyViolations.length > 0 ? 80 : 0;
  const riskScore = Math.min(100, Math.max(rawScore, policyBoost));
  const hasCritical =
    findings.some((item) => item.severity === "critical") ||
    policyViolations.some((item) => item.severity === "critical");
  const hasPolicyViolation = policyViolations.length > 0;
  const riskLevel =
    hasCritical || riskScore >= 75
      ? "critical"
      : riskScore >= 50
        ? "high"
        : riskScore >= 20
          ? "medium"
          : "low";
  const recommendation =
    hasCritical || hasPolicyViolation || riskScore >= 60
      ? "do_not_sign"
      : riskScore >= 20
        ? "review_required"
        : "safe_to_sign";
  return { riskScore, riskLevel, recommendation };
}

function buildExplanation({ operations, x402Payment, findings, policyViolations, riskScore, riskLevel, recommendation, feeXlm }) {
  const opSummary =
    x402Payment
      ? `x402 token transfer of ${x402Payment.amountUsdc} ${x402Payment.isOfficialUsdcSac ? "USDC (official SAC)" : "unverified token"} to ${x402Payment.to}`
      : `${operations.length} operation(s) (${operations.map((o) => o.type).join(", ")})`;

  if (recommendation === "safe_to_sign") {
    return `Safe to sign (${riskLevel}, score ${riskScore}/100): ${opSummary} with fee ${feeXlm} XLM. No security findings or policy violations detected.`;
  }

  const reasons = [
    ...policyViolations.map((v) => v.code),
    ...findings.map((f) => f.code),
  ].slice(0, 4);

  const prefix = recommendation === "do_not_sign" ? "DO NOT SIGN" : "Review required";
  return `${prefix} (${riskLevel}, score ${riskScore}/100) for ${opSummary}: flagged ${reasons.join(", ")}.`;
}

export function auditTransactionXdr(
  body,
  { defaultNetwork = "stellar:testnet", nowSeconds = Math.floor(Date.now() / 1000) } = {},
) {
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

  const innerTx = isFeeBump ? parsed.innerTransaction : parsed;
  const feeStroops = Number(parsed.fee);
  const feeXlm = stroopsToXlm(feeStroops);
  const memo = formatMemo(innerTx.memo);
  const timeBounds = evaluateTimeBounds(innerTx.timeBounds, nowSeconds);
  const operations = innerTx.operations.map((op, index) => summarizeOperation(op, index, innerTx.source, targetNetwork));
  const x402Payment = operations.find((op) => op.details?.tokenTransfer)?.details.tokenTransfer ?? null;
  const findings = analyzeFindings({ innerTx, operations, feeStroops, timeBounds, memo });
  const policyViolations = evaluatePolicy({ policy, innerTx, operations, feeStroops, timeBounds, targetNetwork, nowSeconds });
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
  });

  return {
    service: "tilik-xdr-guard",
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
    findings,
    policyViolations,
    riskScore,
    riskLevel,
    recommendation,
    explanation,
  };
}
