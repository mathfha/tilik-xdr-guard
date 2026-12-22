// Tilik v2: Stellar Transaction Envelope XDR Pre-Sign Firewall.
// Combines local XDR/policy auditing with live Soroban RPC simulation (balance diffs, revert detection,
// hidden contract transfer detection) and live Horizon counterparty intelligence.
import {
  Address,
  FeeBumpTransaction,
  MuxedAccount,
  Networks,
  StrKey,
  Transaction,
  TransactionBuilder,
  scValToNative,
} from "@stellar/stellar-sdk";
import { SimulationUnavailableError, simulateSorobanXdr } from "./simulate-soroban.mjs";
import { inspectCounterparties } from "./horizon-intel.mjs";

const MAX_XDR_LENGTH = 24_000;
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

export const KNOWN_OPERATION_TYPES = new Set([
  "createAccount", "payment", "pathPaymentStrictReceive", "manageSellOffer", "createPassiveSellOffer",
  "setOptions", "changeTrust", "allowTrust", "accountMerge", "inflation", "manageData", "bumpSequence",
  "manageBuyOffer", "pathPaymentStrictSend", "createClaimableBalance", "claimClaimableBalance",
  "beginSponsoringFutureReserves", "endSponsoringFutureReserves", "revokeSponsorship",
  "clawback", "clawbackClaimableBalance", "setTrustLineFlags", "liquidityPoolDeposit",
  "liquidityPoolWithdraw", "invokeHostFunction", "extendFootprintTtl", "restoreFootprint",
]);
// SDK operation type names for sponsorship revocation variants.
for (const t of [
  "revokeAccountSponsorship", "revokeTrustlineSponsorship", "revokeOfferSponsorship",
  "revokeDataSponsorship", "revokeClaimableBalanceSponsorship", "revokeLiquidityPoolSponsorship",
  "revokeSignerSponsorship",
]) KNOWN_OPERATION_TYPES.add(t);

const POLICY_FIELDS = new Set([
  "expectedPayTo", "maxAmountUsdc", "maxFeeXlm", "allowedDestinations",
  "allowedContracts", "forbidOps", "requireMaxTimeSeconds",
]);
const REQUEST_FIELDS = new Set(["xdr", "targetNetwork", "simulate", "requireLiveSimulation", "policy"]);

export function normalizeStellarAddress(value) {
  if (typeof value !== "string") return value;
  if (StrKey.isValidMed25519PublicKey(value)) {
    try {
      return MuxedAccount.fromAddress(value, "0").baseAccount().accountId();
    } catch {
      return value;
    }
  }
  return value;
}

export class InvalidXdrError extends Error {}
export { SimulationUnavailableError };

function isValidStellarAddress(value) {
  return (
    typeof value === "string" &&
    (StrKey.isValidEd25519PublicKey(value) || StrKey.isValidMed25519PublicKey(value) || StrKey.isValidContract(value))
  );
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
  for (const key of Object.keys(rawPolicy)) {
    if (!POLICY_FIELDS.has(key)) {
      throw new InvalidXdrError(`policy.${key} is not a recognized policy field`);
    }
  }
  const policy = {};

  if (rawPolicy.expectedPayTo !== undefined) {
    if (!isValidStellarAddress(rawPolicy.expectedPayTo)) {
      throw new InvalidXdrError("policy.expectedPayTo must be a valid Stellar public (G...) or contract (C...) address");
    }
    policy.expectedPayTo = normalizeStellarAddress(rawPolicy.expectedPayTo);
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
    policy.allowedDestinations = [...new Set(rawPolicy.allowedDestinations.map(normalizeStellarAddress))];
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
    const forbidOps = [...new Set(rawPolicy.forbidOps.map((op) => op.trim()))];
    for (const op of forbidOps) {
      if (!KNOWN_OPERATION_TYPES.has(op)) {
        throw new InvalidXdrError(`policy.forbidOps contains unknown operation type "${op}"`);
      }
    }
    policy.forbidOps = forbidOps;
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

function nativeArgSummary(value) {
  if (typeof value === "bigint") return value.toString();
  if (Array.isArray(value)) return value.map(nativeArgSummary);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).slice(0, 12).map(([k, v]) => [k, nativeArgSummary(v)]));
  }
  return value;
}

function decodeInvocation(invocation, targetNetwork, depth = 0) {
  if (!invocation || depth > 8) return { type: "unknown", subInvocations: [] };
  try {
    const fn = invocation.function();
    const arm = fn.switch().name;
    const subInvocations = (invocation.subInvocations?.() ?? []).map((sub) => decodeInvocation(sub, targetNetwork, depth + 1));
    if (arm === "sorobanAuthorizedFunctionTypeContractFn") {
      const invoke = fn.contractFn();
      const contractId = Address.fromScAddress(invoke.contractAddress()).toString();
      const functionName = invoke.functionName().toString("utf8");
      let args = [];
      try {
        args = invoke.args().map((arg) => nativeArgSummary(scValToNative(arg)));
      } catch {
        args = ["<undecodable>"];
      }
      const decoded = { type: "contract", contractId, functionName, args, subInvocations };
      if ((functionName === "transfer" || functionName === "approve") && args.length >= 3) {
        const amount = (() => { try { return BigInt(args[2]); } catch { return null; } })();
        if (amount !== null) {
          decoded.tokenMovement = {
            kind: functionName,
            contractId,
            isOfficialUsdcSac: contractId === USDC_SAC[targetNetwork],
            from: String(args[0]),
            to: String(args[1]),
            amountBaseUnits: amount.toString(),
            amountUsdc: baseUnitsToDecimal(amount),
          };
        }
      }
      return decoded;
    }
    if (arm === "sorobanAuthorizedFunctionTypeCreateContractHostFn" || arm.includes("CreateContract")) {
      return { type: "createContract", subInvocations };
    }
    return { type: arm, subInvocations };
  } catch {
    return { type: "unknown", subInvocations: [] };
  }
}

function flattenInvocations(invocation, out = []) {
  if (!invocation) return out;
  out.push(invocation);
  for (const sub of invocation.subInvocations ?? []) flattenInvocations(sub, out);
  return out;
}

function invocationKey(invocation) {
  if (!invocation || invocation.type !== "contract") return invocation?.type ?? "unknown";
  return `${invocation.contractId}|${invocation.functionName}|${JSON.stringify(invocation.args)}`;
}

function decodeAuthEntries(op, targetNetwork) {
  const entries = Array.isArray(op.auth) ? op.auth : [];
  return entries.map((entry) => {
    try {
      const cred = entry.credentials();
      const credentialType = cred.switch().name;
      let address = null;
      let nonce = null;
      let signatureExpirationLedger = null;
      const addrCred =
        credentialType === "sorobanCredentialsAddress" ? cred.address()
        : credentialType === "sorobanCredentialsAddressV2" ? cred.addressV2()
        : credentialType === "sorobanCredentialsAddressWithDelegates" ? cred.addressWithDelegates()?.addressCredentials?.()
        : null;
      if (addrCred) {
        address = Address.fromScAddress(addrCred.address()).toString();
        nonce = addrCred.nonce().toString();
        signatureExpirationLedger = addrCred.signatureExpirationLedger();
      }
      return {
        credentialType,
        address,
        nonce,
        signatureExpirationLedger,
        invocation: decodeInvocation(entry.rootInvocation(), targetNetwork),
      };
    } catch {
      return { credentialType: "unknown", address: null, nonce: null, signatureExpirationLedger: null, invocation: { type: "unknown", subInvocations: [] } };
    }
  });
}

function extractHostFunctionInfo(op, targetNetwork) {
  const authEntries = decodeAuthEntries(op, targetNetwork);
  try {
    const fn = op.func;
    const arm = typeof fn?.switch === "function" ? fn.switch().name : "unknown";
    const info = { hostFunctionType: arm, authEntriesCount: authEntries.length, authEntries };

    if (arm === "hostFunctionTypeInvokeContract") {
      const invoke = fn.invokeContract();
      const addr = invoke.contractAddress();
      if (addr.switch().name === "scAddressTypeContract") {
        info.contractId = StrKey.encodeContract(addr.contractId());
      }
      info.functionName = invoke.functionName().toString("utf8");
      try {
        info.args = invoke.args().map((arg) => nativeArgSummary(scValToNative(arg)));
      } catch {
        info.args = ["<undecodable>"];
      }
      info.invocation = {
        type: "contract",
        contractId: info.contractId ?? null,
        functionName: info.functionName,
        args: info.args,
        subInvocations: [],
      };

      const args = invoke.args();
      if (info.functionName === "transfer" && args.length === 3) {
        try {
          const [from, to, amountRaw] = args.map((arg) => scValToNative(arg));
          if (typeof from === "string" && typeof to === "string" && (typeof amountRaw === "bigint" || typeof amountRaw === "number")) {
            const amountBigInt = typeof amountRaw === "bigint" ? amountRaw : BigInt(amountRaw);
            info.tokenTransfer = {
              contractId: info.contractId ?? null,
              isOfficialUsdcSac: info.contractId === USDC_SAC[targetNetwork],
              from: normalizeStellarAddress(from),
              to: normalizeStellarAddress(to),
              amountBaseUnits: amountBigInt.toString(),
              amountUsdc: baseUnitsToDecimal(amountBigInt),
            };
          }
        } catch {
          // Leave tokenTransfer undefined if args do not decode as standard SEP-41 transfer.
        }
      } else if (info.functionName === "approve" && args.length >= 3) {
        try {
          const [from, spender, amountRaw, liveUntilRaw] = args.map((arg) => scValToNative(arg));
          if (typeof from === "string" && typeof spender === "string" && (typeof amountRaw === "bigint" || typeof amountRaw === "number")) {
            const amountBigInt = typeof amountRaw === "bigint" ? amountRaw : BigInt(amountRaw);
            const liveUntilLedger = typeof liveUntilRaw === "bigint" || typeof liveUntilRaw === "number" ? Number(liveUntilRaw) : null;
            info.tokenApproval = {
              contractId: info.contractId ?? null,
              isOfficialUsdcSac: info.contractId === USDC_SAC[targetNetwork],
              from: normalizeStellarAddress(from),
              spender: normalizeStellarAddress(spender),
              amountBaseUnits: amountBigInt.toString(),
              amountUsdc: baseUnitsToDecimal(amountBigInt),
              liveUntilLedger: Number.isFinite(liveUntilLedger) ? liveUntilLedger : null,
            };
          }
        } catch {
          // Leave tokenApproval undefined if args do not decode as standard SEP-41 approve.
        }
      }
    }
    return info;
  } catch {
    return { hostFunctionType: "unknown", authEntriesCount: authEntries.length, authEntries };
  }
}

function claimantDestination(claimant) {
  return claimant?.destination ?? claimant?._destination ?? null;
}

function summarizeOperation(op, index, txSource, targetNetwork) {
  const source = op.source ?? txSource;
  const base = { index, type: op.type, source, sourceAccount: normalizeStellarAddress(source) };
  switch (op.type) {
    case "payment": {
      const asset = formatAsset(op.asset);
      return { ...base, summary: `Send ${op.amount} ${asset} to ${op.destination}`,
        details: { destination: normalizeStellarAddress(op.destination), destinationRaw: op.destination, asset, amount: op.amount } };
    }
    case "pathPaymentStrictSend":
    case "pathPaymentStrictReceive": {
      const sendAsset = formatAsset(op.sendAsset);
      const destAsset = formatAsset(op.destAsset);
      const sendAmount = op.sendAmount ?? op.sendMax;
      const destAmount = op.destAmount ?? op.destMin;
      return { ...base, summary: `Path payment ${sendAmount} ${sendAsset} -> ${destAmount} ${destAsset} to ${op.destination}`,
        details: { destination: normalizeStellarAddress(op.destination), destinationRaw: op.destination, sendAsset, destAsset, sendAmount, sendMax: op.sendMax ?? op.sendAmount, destAmount, destMin: op.destMin ?? op.destAmount, pathLength: Array.isArray(op.path) ? op.path.length : 0 } };
    }
    case "createAccount":
      return { ...base, summary: `Create account ${op.destination} with ${op.startingBalance} XLM`,
        details: { destination: normalizeStellarAddress(op.destination), destinationRaw: op.destination, startingBalance: op.startingBalance } };
    case "changeTrust": {
      const asset = formatAsset(op.line);
      const limit = op.limit ?? MAX_TRUSTLINE_LIMIT;
      return { ...base, summary: `Set trustline ${asset} (limit ${limit})`, details: { asset, limit } };
    }
    case "accountMerge":
      return { ...base, summary: `Merge and delete account into ${op.destination}`,
        details: { destination: normalizeStellarAddress(op.destination), destinationRaw: op.destination } };
    case "setOptions":
      return { ...base, summary: "Modify account options, thresholds, flags, or signers",
        details: {
          masterWeight: op.masterWeight ?? null, lowThreshold: op.lowThreshold ?? null,
          medThreshold: op.medThreshold ?? null, highThreshold: op.highThreshold ?? null,
          homeDomain: op.homeDomain ?? null, inflationDest: op.inflationDest ?? null,
          setFlags: op.setFlags ?? null, clearFlags: op.clearFlags ?? null,
          hasSignerChange: op.signer !== undefined, signerWeight: op.signer?.weight ?? null,
          signerKey: op.signer?.ed25519PublicKey ?? op.signer?.key ?? null,
        } };
    case "clawback":
      return { ...base, summary: `Clawback ${op.amount} ${formatAsset(op.asset)} from ${op.from}`,
        details: { from: normalizeStellarAddress(op.from), asset: formatAsset(op.asset), amount: op.amount, issuer: op.asset?.issuer ?? null } };
    case "clawbackClaimableBalance":
      return { ...base, summary: `Clawback claimable balance ${op.balanceId}`, details: { balanceId: op.balanceId } };
    case "setTrustLineFlags":
      return { ...base, summary: `Update trustline flags for ${op.trustor} on ${formatAsset(op.asset)}`,
        details: { trustor: normalizeStellarAddress(op.trustor), asset: formatAsset(op.asset), flags: op.flags ?? {} } };
    case "createClaimableBalance": {
      const asset = formatAsset(op.asset);
      const claimants = (op.claimants ?? []).map(claimantDestination).filter(Boolean);
      return { ...base, summary: `Create claimable balance ${op.amount} ${asset} for ${claimants.join(", ")}`,
        details: { asset, amount: op.amount, claimants: claimants.map(normalizeStellarAddress), destination: claimants[0] ? normalizeStellarAddress(claimants[0]) : null } };
    }
    case "claimClaimableBalance":
      return { ...base, summary: `Claim claimable balance ${op.balanceId}`, details: { balanceId: op.balanceId } };
    case "manageSellOffer":
    case "createPassiveSellOffer": {
      const selling = formatAsset(op.selling); const buying = formatAsset(op.buying);
      const summary = isCancelDexOffer(op)
        ? `Cancel DEX sell offer #${op.offerId}`
        : `Offer to sell ${op.amount} ${selling} for ${buying} at ${op.price}`;
      return { ...base, summary,
        details: { selling, buying, amount: op.amount, price: String(op.price), offerId: op.offerId ?? null } };
    }
    case "manageBuyOffer": {
      const selling = formatAsset(op.selling); const buying = formatAsset(op.buying);
      const summary = isCancelDexOffer(op)
        ? `Cancel DEX buy offer #${op.offerId}`
        : `Offer to buy ${op.buyAmount} ${buying} with ${selling} at ${op.price}`;
      return { ...base, summary,
        details: { selling, buying, buyAmount: op.buyAmount, price: String(op.price), offerId: op.offerId ?? null } };
    }
    case "liquidityPoolDeposit":
      return { ...base, summary: `Deposit up to ${op.maxAmountA} / ${op.maxAmountB} into liquidity pool ${op.liquidityPoolId}`,
        details: { liquidityPoolId: op.liquidityPoolId, maxAmountA: op.maxAmountA, maxAmountB: op.maxAmountB, minPrice: String(op.minPrice), maxPrice: String(op.maxPrice) } };
    case "liquidityPoolWithdraw":
      return { ...base, summary: `Withdraw ${op.amount} pool shares from liquidity pool ${op.liquidityPoolId}`,
        details: { liquidityPoolId: op.liquidityPoolId, amount: op.amount, minAmountA: op.minAmountA, minAmountB: op.minAmountB } };
    case "allowTrust":
      return { ...base, summary: `${op.authorize ? "Authorize" : "Deauthorize"} trustline of ${op.trustor} for ${op.assetCode}`,
        details: { trustor: normalizeStellarAddress(op.trustor), assetCode: op.assetCode, authorize: op.authorize } };
    case "bumpSequence":
      return { ...base, summary: `Bump sequence to ${op.bumpTo}`, details: { bumpTo: String(op.bumpTo) } };
    case "manageData":
      return { ...base, summary: `Manage data entry "${op.name}"`, details: { name: op.name, hasValue: op.value !== null && op.value !== undefined } };
    case "beginSponsoringFutureReserves":
      return { ...base, summary: `Begin sponsoring future reserves for ${op.sponsoredId}`,
        details: { sponsoredId: normalizeStellarAddress(op.sponsoredId), destination: normalizeStellarAddress(op.sponsoredId) } };
    case "endSponsoringFutureReserves":
      return { ...base, summary: "End sponsoring future reserves", details: {} };
    case "inflation":
      return { ...base, summary: "Run inflation operation", details: {} };
    case "extendFootprintTtl":
      return { ...base, summary: `Extend Soroban footprint TTL by ${op.extendTo ?? "unknown"} ledgers`, details: { extendTo: op.extendTo ?? null } };
    case "restoreFootprint":
      return { ...base, summary: "Restore archived Soroban footprint", details: {} };
    case "invokeHostFunction": {
      const details = extractHostFunctionInfo(op, targetNetwork);
      const tt = details.tokenTransfer;
      const label = tt
        ? `Transfer ${tt.amountUsdc} ${tt.isOfficialUsdcSac ? "USDC (official SAC)" : `token (${tt.contractId})`} to ${tt.to}`
        : details.contractId
          ? `Invoke Soroban ${details.functionName ?? "fn"} on ${details.contractId}`
          : `Invoke Soroban host function (${details.hostFunctionType})`;
      return { ...base, summary: label, details };
    }
    default: {
      if (op.type.startsWith("revoke") && op.type.endsWith("Sponsorship")) {
        const target = op.account ?? op.trustor ?? op.seller ?? op.dataAccount ?? op.claimant ?? null;
        return { ...base, summary: `Revoke sponsorship (${op.type})`, details: { target: target ? normalizeStellarAddress(target) : null } };
      }
      return { ...base, summary: `Execute ${op.type}`, details: {}, unmodeled: !KNOWN_OPERATION_TYPES.has(op.type) };
    }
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

const DECIMAL_PATTERN = /^([+-])?(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/;

function parseDecimalRatio(raw) {
  if (raw && typeof raw === "object" && "n" in raw && "d" in raw) {
    const n = BigInt(raw.n);
    const d = BigInt(raw.d);
    if (d <= 0n) throw new RangeError("Price denominator must be positive");
    return { n, d };
  }
  const str = String(raw ?? "0").trim();
  const match = DECIMAL_PATTERN.exec(str);
  if (!match || (!match[2] && !match[3])) {
    throw new SyntaxError(`Invalid decimal value: ${raw}`);
  }
  const [, sign, wholePart = "", fracPart = "", expRaw] = match;
  const exp = expRaw ? Number(expRaw) : 0;
  if (!Number.isSafeInteger(exp) || Math.abs(exp) > 100) {
    throw new RangeError(`Decimal exponent out of bounds: ${raw}`);
  }
  const digits = wholePart + fracPart;
  const scale = exp - fracPart.length;
  let n = BigInt(digits);
  let d = 1n;
  if (scale >= 0) n *= 10n ** BigInt(scale);
  else d = 10n ** BigInt(-scale);
  if (sign === "-") n = -n;
  return { n, d };
}

export function decimalStringToBaseUnits(amountStr) {
  const str = String(amountStr ?? "0").trim();
  if (str === "") return 0n;
  const { n, d } = parseDecimalRatio(str);
  return (n * 10_000_000n) / d;
}

function numberToBaseUnits(value) {
  // Policy caps arrive as JSON numbers; parseDecimalRatio handles decimal and exponent forms.
  return decimalStringToBaseUnits(String(value));
}

function isCancelDexOffer(op) {
  if (op.type !== "manageSellOffer" && op.type !== "manageBuyOffer") return false;
  try {
    if (BigInt(op.offerId ?? "0") <= 0n) return false;
    const rawAmount = op.type === "manageBuyOffer" ? op.buyAmount : op.amount;
    return decimalStringToBaseUnits(rawAmount) === 0n;
  } catch {
    return false;
  }
}

function manageBuyOfferSellUnits(op) {
  const buyUnits = decimalStringToBaseUnits(op.buyAmount);
  if (buyUnits <= 0n) return 0n;
  const { n, d } = parseDecimalRatio(op.price);
  if (n <= 0n) return 0n;
  return (buyUnits * n + d - 1n) / d;
}

function isOfficialUsdcAsset(asset, targetNetwork) {
  return asset?.code === "USDC" && asset?.issuer === USDC_CLASSIC_ISSUER[targetNetwork];
}

function assetLabel(asset, targetNetwork) {
  if (asset?.isNative?.()) return "XLM";
  if (isOfficialUsdcAsset(asset, targetNetwork)) return "USDC";
  return formatAsset(asset);
}

function protectedAccounts({ innerTx, feeSource, operations }) {
  const set = new Set();
  const add = (addr) => { if (addr) set.add(normalizeStellarAddress(addr)); };
  add(innerTx.source);
  add(feeSource);
  for (const op of innerTx.operations) add(op.source ?? innerTx.source);
  for (const { details } of operations) {
    add(details?.tokenTransfer?.from);
    add(details?.tokenApproval?.from);
    for (const entry of details?.authEntries ?? []) add(entry.address);
  }
  return set;
}

function operationDestinations(op, details) {
  const out = [];
  const push = (addr) => { if (addr) out.push(normalizeStellarAddress(addr)); };
  if (details?.tokenTransfer) push(details.tokenTransfer.to);
  if (details?.destination) push(details.destination);
  for (const c of details?.claimants ?? []) push(c);
  if (op.type === "allowTrust" || op.type === "setTrustLineFlags") push(details?.trustor);
  if (op.type === "beginSponsoringFutureReserves") push(details?.sponsoredId);
  return [...new Set(out)];
}

// USDC outflow in base units that policy caps must count, or null when the amount cannot be modeled.
function operationUsdcOutflow(op, details, targetNetwork) {
  const official = (asset) => isOfficialUsdcAsset(asset, targetNetwork);
  switch (op.type) {
    case "payment":
      return official(op.asset) ? decimalStringToBaseUnits(op.amount) : 0n;
    case "pathPaymentStrictReceive":
      return official(op.sendAsset) ? decimalStringToBaseUnits(op.sendMax) : 0n;
    case "pathPaymentStrictSend":
      return official(op.sendAsset) ? decimalStringToBaseUnits(op.sendAmount) : 0n;
    case "createClaimableBalance":
      return official(op.asset) ? decimalStringToBaseUnits(op.amount) : 0n;
    case "manageSellOffer":
    case "createPassiveSellOffer":
      return official(op.selling) ? decimalStringToBaseUnits(op.amount) : 0n;
    case "manageBuyOffer": {
      if (!official(op.selling) || isCancelDexOffer(op)) return 0n;
      // Selling amount is bounded by ceil(buyAmount * price) using exact rational arithmetic.
      return manageBuyOfferSellUnits(op);
    }
    case "liquidityPoolDeposit":
    case "liquidityPoolWithdraw":
      return null; // pool asset composition is not in the envelope
    case "invokeHostFunction":
      return null; // handled via tokenTransfer / simulation to avoid double counting
    default:
      return 0n;
  }
}

function computeBalanceChanges({ innerTx, operations, simulation, targetNetwork, feeStroops, feeSource }) {
  const ledger = new Map();
  const unreflected = [];
  const addDelta = (address, asset, contractId, deltaBaseUnits, source) => {
    if (!address || deltaBaseUnits === 0n) return;
    const addr = normalizeStellarAddress(address);
    const key = `${addr}|${asset}|${contractId ?? ""}`;
    const existing = ledger.get(key) ?? { address: addr, asset, contractId: contractId ?? null, deltaBaseUnits: 0n, source };
    existing.deltaBaseUnits += deltaBaseUnits;
    if (source === "soroban_simulation") existing.source = source;
    ledger.set(key, existing);
  };

  // Transaction fee is always paid by the fee source (fee-bump payer when present).
  addDelta(feeSource ?? innerTx.source, "XLM", null, -BigInt(feeStroops), "fee");

  if (simulation?.status === "simulated" && Array.isArray(simulation.transfers)) {
    for (const tr of simulation.transfers) {
      const units = BigInt(tr.amountBaseUnits);
      if (tr.from) addDelta(tr.from, tr.asset, tr.contractId, -units, "soroban_simulation");
      if (tr.to) addDelta(tr.to, tr.asset, tr.contractId, units, "soroban_simulation");
    }
    if ((simulation.unverifiedEvents ?? []).length > 0) unreflected.push("unverified_contract_events");
    if ((simulation.decodeFailures ?? 0) > 0) unreflected.push("undecodable_simulation_events");
  } else if (simulation?.status !== "reverted") {
    for (const op of operations) {
      const tt = op.details?.tokenTransfer;
      if (!tt) continue;
      const units = BigInt(tt.amountBaseUnits);
      const asset = tt.isOfficialUsdcSac ? "USDC" : `TOKEN:${(tt.contractId ?? "").slice(0, 8)}...`;
      addDelta(tt.from, asset, tt.contractId, -units, "xdr_static");
      addDelta(tt.to, asset, tt.contractId, units, "xdr_static");
    }
    if (operations.some((op) => op.type === "invokeHostFunction" && !op.details?.tokenTransfer)) {
      unreflected.push("soroban_invocation_without_simulation");
    }
  }

  for (const [index, op] of innerTx.operations.entries()) {
    const src = normalizeStellarAddress(op.source ?? innerTx.source);
    const details = operations[index]?.details ?? {};
    switch (op.type) {
      case "payment": {
        const units = decimalStringToBaseUnits(op.amount);
        const asset = assetLabel(op.asset, targetNetwork);
        addDelta(src, asset, null, -units, "classic_xdr");
        addDelta(op.destination, asset, null, units, "classic_xdr");
        break;
      }
      case "pathPaymentStrictSend":
      case "pathPaymentStrictReceive": {
        const sendUnits = decimalStringToBaseUnits(op.sendAmount ?? op.sendMax);
        const destUnits = decimalStringToBaseUnits(op.destAmount ?? op.destMin);
        addDelta(src, assetLabel(op.sendAsset, targetNetwork), null, -sendUnits, "classic_xdr_worst_case");
        addDelta(op.destination, assetLabel(op.destAsset, targetNetwork), null, destUnits, "classic_xdr");
        unreflected.push(`path_payment_actual_send_amount_op_${index}`);
        break;
      }
      case "createAccount": {
        const units = decimalStringToBaseUnits(op.startingBalance);
        addDelta(src, "XLM", null, -units, "classic_xdr");
        addDelta(op.destination, "XLM", null, units, "classic_xdr");
        break;
      }
      case "createClaimableBalance": {
        const units = decimalStringToBaseUnits(op.amount);
        const asset = assetLabel(op.asset, targetNetwork);
        addDelta(src, asset, null, -units, "classic_xdr");
        for (const claimant of details.claimants ?? []) addDelta(claimant, asset, null, units, "claimable_balance_contingent");
        unreflected.push(`claimable_balance_predicates_op_${index}`);
        break;
      }
      case "clawback": {
        const units = decimalStringToBaseUnits(op.amount);
        const asset = assetLabel(op.asset, targetNetwork);
        addDelta(op.from, asset, null, -units, "classic_xdr");
        if (op.asset?.issuer) addDelta(op.asset.issuer, asset, null, units, "classic_xdr");
        break;
      }
      case "manageSellOffer":
      case "createPassiveSellOffer": {
        if (isCancelDexOffer(op)) break;
        const units = decimalStringToBaseUnits(op.amount);
        addDelta(src, assetLabel(op.selling, targetNetwork), null, -units, "offer_locked");
        unreflected.push(`offer_fill_outcome_op_${index}`);
        break;
      }
      case "manageBuyOffer": {
        if (isCancelDexOffer(op)) break;
        const sellUnits = manageBuyOfferSellUnits(op);
        addDelta(src, assetLabel(op.selling, targetNetwork), null, -sellUnits, "offer_locked_worst_case");
        unreflected.push(`offer_fill_outcome_op_${index}`);
        break;
      }
      case "liquidityPoolDeposit":
        addDelta(src, "POOL_ASSET_A", null, -decimalStringToBaseUnits(op.maxAmountA), "liquidity_pool_worst_case");
        addDelta(src, "POOL_ASSET_B", null, -decimalStringToBaseUnits(op.maxAmountB), "liquidity_pool_worst_case");
        unreflected.push(`liquidity_pool_asset_composition_op_${index}`);
        break;
      case "liquidityPoolWithdraw":
        addDelta(src, "POOL_SHARES", null, -decimalStringToBaseUnits(op.amount), "liquidity_pool");
        addDelta(src, "POOL_ASSET_A", null, decimalStringToBaseUnits(op.minAmountA), "liquidity_pool_minimum");
        addDelta(src, "POOL_ASSET_B", null, decimalStringToBaseUnits(op.minAmountB), "liquidity_pool_minimum");
        unreflected.push(`liquidity_pool_asset_composition_op_${index}`);
        break;
      case "accountMerge":
        unreflected.push(`account_merge_entire_balance_op_${index}`);
        break;
      case "claimClaimableBalance":
        unreflected.push(`claim_claimable_balance_amount_op_${index}`);
        break;
      case "clawbackClaimableBalance":
        unreflected.push(`clawback_claimable_balance_amount_op_${index}`);
        break;
      default:
        break;
    }
  }

  const changes = [...ledger.values()]
    .filter((entry) => entry.deltaBaseUnits !== 0n)
    .map((entry) => ({
      address: entry.address,
      asset: entry.asset,
      contractId: entry.contractId,
      delta: `${entry.deltaBaseUnits > 0n ? "+" : ""}${baseUnitsToDecimal(entry.deltaBaseUnits)}`,
      direction: entry.deltaBaseUnits < 0n ? "out" : "in",
      source: entry.source,
    }));
  return { changes, partial: unreflected.length > 0, unreflected: [...new Set(unreflected)] };
}

function analyzeFindings({ innerTx, operations, protectedSet, feeStroops, feeSource, timeBounds, preconditions, memo, simulation, counterparties, counterpartyCheck, targetNetwork, sellerNetwork, policy, nowSeconds }) {
  const findings = [];
  const add = (code, severity, scoreImpact, message, operationIndex = null) => {
    findings.push(
      operationIndex === null
        ? { code, severity, scoreImpact, message }
        : { code, severity, scoreImpact, message, operationIndex },
    );
  };

  if (sellerNetwork && targetNetwork !== sellerNetwork) {
    add("NETWORK_CONTEXT_MISMATCH", "medium", 25,
      `Verdict was computed for ${targetNetwork} while this seller runs on ${sellerNetwork}; it is only valid for ${targetNetwork}.`);
  }
  if (timeBounds.isUnbounded) {
    add("UNBOUNDED_TIMEBOUNDS", "medium", 15,
      "Transaction has no maxTime expiration; a signed envelope could be replayed indefinitely.");
  } else if (timeBounds.isExpired) {
    add("EXPIRED_TIMEBOUNDS", "high", 60, `Transaction maxTime (${timeBounds.maxTime}) is already in the past.`);
  }
  if (Number(timeBounds.minTime) > nowSeconds) {
    add("NOT_YET_VALID_TIMEBOUNDS", "medium", 25, `Transaction minTime (${timeBounds.minTime}) is in the future.`);
  }
  if (preconditions?.extraSigners?.length > 0) {
    add("EXTRA_SIGNERS_REQUIRED", "high", 35,
      `Transaction precondition requires extra signer(s): ${preconditions.extraSigners.join(", ")}.`);
  }
  if (preconditions?.ledgerBounds) {
    add("LEDGER_BOUNDS_PRECONDITION", "medium", 20,
      `Transaction has ledger bounds precondition (${preconditions.ledgerBounds.minLedger}..${preconditions.ledgerBounds.maxLedger}).`);
  }
  if (preconditions?.minAccountSequence || preconditions?.minAccountSequenceAge || preconditions?.minAccountSequenceLedgerGap) {
    add("SEQUENCE_PRECONDITION", "medium", 20, "Transaction has sequence preconditions that must hold at submission.");
  }

  const opCount = Math.max(operations.length, 1);
  if (feeStroops > HIGH_TOTAL_FEE_STROOPS || feeStroops / opCount > HIGH_OP_FEE_STROOPS) {
    add("HIGH_FEE", "medium", 20,
      `Fee of ${stroopsToXlm(feeStroops)} XLM (${feeStroops} stroops) is unusually high.`);
  }
  if (operations.length > 3) {
    add("BATCH_TRANSACTION", "low", 5, `Envelope bundles ${operations.length} operations; verify each operation independently.`);
  }

  let hasPaymentWithoutMemo = false;
  const invalidAmount = (index, label, amountStr) => {
    try {
      if (decimalStringToBaseUnits(amountStr) <= 0n) {
        add("INVALID_AMOUNT", "critical", 70, `Operation ${index} (${label}) has a non-positive amount (${amountStr}).`, index);
        return true;
      }
    } catch {
      add("INVALID_AMOUNT", "critical", 70, `Operation ${index} (${label}) has an unparsable amount (${amountStr}).`, index);
      return true;
    }
    return false;
  };

  for (const [index, op] of innerTx.operations.entries()) {
    const details = operations[index]?.details ?? {};
    if (!KNOWN_OPERATION_TYPES.has(op.type)) {
      add("UNMODELED_OPERATION", "critical", 70,
        `Operation ${index} has type "${op.type}" which Tilik does not model; refusing to call it safe.`, index);
      continue;
    }
    switch (op.type) {
      case "accountMerge":
        add("ACCOUNT_MERGE", "critical", 60, `Operation ${index} merges and deletes the account into ${op.destination}.`, index);
        break;
      case "setOptions": {
        if (op.masterWeight === 0) add("MASTER_WEIGHT_ZERO", "critical", 55, `Operation ${index} sets masterWeight to 0, locking out the primary signing key.`, index);
        if (op.signer !== undefined) add("SIGNER_MODIFIED", "high", 60, `Operation ${index} modifies account signers (weight ${op.signer.weight ?? "unknown"}).`, index);
        if (op.lowThreshold !== undefined || op.medThreshold !== undefined || op.highThreshold !== undefined)
          add("THRESHOLD_MODIFIED", "high", 60, `Operation ${index} changes signature thresholds.`, index);
        if (op.homeDomain !== undefined || op.inflationDest !== undefined || op.setFlags || op.clearFlags)
          add("ACCOUNT_OPTIONS_MODIFIED", "medium", 20, `Operation ${index} changes home domain, inflation destination, or account flags.`, index);
        break;
      }
      case "clawback":
        invalidAmount(index, op.type, op.amount);
        add("CLAWBACK_OPERATION", "high", 60, `Operation ${index} performs an asset clawback from ${op.from}.`, index);
        break;
      case "clawbackClaimableBalance":
        add("CLAWBACK_OPERATION", "high", 60, `Operation ${index} claws back a claimable balance.`, index);
        break;
      case "setTrustLineFlags":
        add("TRUSTLINE_FLAGS_MODIFIED", "medium", 25, `Operation ${index} modifies trustline authorization flags for ${op.trustor}.`, index);
        break;
      case "allowTrust":
        add("TRUSTLINE_AUTHORIZATION_CHANGED", "medium", 25, `Operation ${index} ${op.authorize ? "authorizes" : "deauthorizes"} a trustline of ${op.trustor}.`, index);
        break;
      case "changeTrust": {
        const limit = op.limit ?? MAX_TRUSTLINE_LIMIT;
        if (limit === MAX_TRUSTLINE_LIMIT) add("UNLIMITED_TRUSTLINE", "medium", 20, `Operation ${index} sets an unlimited trustline limit (${MAX_TRUSTLINE_LIMIT}).`, index);
        else if (decimalStringToBaseUnits(limit) === 0n) add("TRUSTLINE_REMOVED", "medium", 20, `Operation ${index} removes a trustline (limit 0).`, index);
        break;
      }
      case "createClaimableBalance":
        invalidAmount(index, op.type, op.amount);
        add("CLAIMABLE_BALANCE_CREATED", "medium", 25,
          `Operation ${index} locks ${op.amount} ${details.asset} in a claimable balance for ${(details.claimants ?? []).join(", ")}.`, index);
        break;
      case "claimClaimableBalance":
        add("CLAIMABLE_BALANCE_CLAIMED", "low", 10, `Operation ${index} claims a claimable balance whose amount is not in the envelope.`, index);
        break;
      case "manageSellOffer":
        if (isCancelDexOffer(op)) {
          add("DEX_OFFER_CANCELLED", "low", 10, `Operation ${index} cancels existing DEX sell offer #${op.offerId}.`, index);
        } else {
          invalidAmount(index, op.type, op.amount);
          add("DEX_OFFER", "high", 35, `Operation ${index} places a DEX sell offer (${details.amount} ${details.selling} at ${details.price}); fills happen at market prices.`, index);
        }
        break;
      case "createPassiveSellOffer":
        invalidAmount(index, op.type, op.amount);
        add("DEX_OFFER", "high", 35, `Operation ${index} places a DEX sell offer (${details.amount} ${details.selling} at ${details.price}); fills happen at market prices.`, index);
        break;
      case "manageBuyOffer":
        if (isCancelDexOffer(op)) {
          add("DEX_OFFER_CANCELLED", "low", 10, `Operation ${index} cancels existing DEX buy offer #${op.offerId}.`, index);
        } else {
          invalidAmount(index, op.type, op.buyAmount);
          add("DEX_OFFER", "high", 35, `Operation ${index} places a DEX buy offer (${details.buyAmount} ${details.buying} at ${details.price}); fills happen at market prices.`, index);
        }
        break;
      case "liquidityPoolDeposit":
      case "liquidityPoolWithdraw":
        add("LIQUIDITY_POOL_OPERATION", "high", 35, `Operation ${index} moves funds ${op.type === "liquidityPoolDeposit" ? "into" : "out of"} a liquidity pool whose asset composition is not in the envelope.`, index);
        break;
      case "pathPaymentStrictSend":
      case "pathPaymentStrictReceive":
        invalidAmount(index, op.type, details.sendAmount);
        invalidAmount(index, op.type, details.destAmount);
        add("PATH_PAYMENT", "medium", 20, `Operation ${index} is a path payment; worst-case send amount is ${details.sendMax} ${details.sendAsset}.`, index);
        break;
      case "payment":
        invalidAmount(index, op.type, op.amount);
        if (memo.type === "none") hasPaymentWithoutMemo = true;
        break;
      case "createAccount":
        invalidAmount(index, op.type, op.startingBalance);
        if (decimalStringToBaseUnits(op.startingBalance) > 100_000_000n)
          add("CREATE_ACCOUNT_FUNDING", "medium", 20, `Operation ${index} funds a new account with ${op.startingBalance} XLM.`, index);
        break;
      case "bumpSequence":
        add("SEQUENCE_BUMPED", "high", 35, `Operation ${index} bumps the account sequence to ${op.bumpTo}, invalidating earlier envelopes.`, index);
        break;
      case "beginSponsoringFutureReserves":
        add("SPONSORSHIP_STARTED", "medium", 20, `Operation ${index} begins sponsoring future reserves for ${op.sponsoredId}.`, index);
        break;
      case "endSponsoringFutureReserves":
        add("SPONSORSHIP_ENDED", "low", 10, `Operation ${index} ends reserve sponsorship.`, index);
        break;
      case "manageData":
        add("ACCOUNT_DATA_MODIFIED", "low", 10, `Operation ${index} modifies account data entry "${op.name}".`, index);
        break;
      case "inflation":
        add("INFLATION_OPERATION", "low", 10, `Operation ${index} runs the inflation operation.`, index);
        break;
      case "extendFootprintTtl":
      case "restoreFootprint":
        add("FOOTPRINT_OPERATION", "low", 10, `Operation ${index} is a Soroban footprint operation (${op.type}).`, index);
        break;
      case "invokeHostFunction": {
        const tt = details.tokenTransfer;
        if (details.hostFunctionType !== "hostFunctionTypeInvokeContract") {
          add("SOROBAN_DEPLOY_OR_UPLOAD", "high", 45,
            `Operation ${index} is a Soroban ${details.hostFunctionType} host function (upload/deploy class), not a contract invocation.`, index);
        } else if (tt) {
          if (BigInt(tt.amountBaseUnits) <= 0n) add("INVALID_AMOUNT", "critical", 70, `Operation ${index} token transfer amount is non-positive.`, index);
          if (!tt.isOfficialUsdcSac) {
            add("NON_OFFICIAL_TOKEN_CONTRACT", "high", 60,
              `Operation ${index} calls transfer() on ${tt.contractId}, which is NOT the official Circle USDC SAC for this network.`, index);
          }
        } else {
          const known = policy?.allowedContracts?.includes(details.contractId);
          const target = details.contractId ? `${details.contractId}::${details.functionName ?? "fn"}` : details.hostFunctionType;
          add("SOROBAN_CONTRACT_CALL", known ? "low" : "medium", known ? 10 : 25,
            `Operation ${index} invokes Soroban host function (${target})${known ? " on a policy-allowed contract" : " on a contract not in policy.allowedContracts"}; inspect simulated balance changes before signing.`, index);
        }
        // Auth entries: what the agent actually authorizes.
        const topKey = details.invocation ? invocationKey(details.invocation) : null;
        const seenAuthAddresses = new Set();
        for (const entry of details.authEntries ?? []) {
          if (entry.address) {
            if (seenAuthAddresses.has(entry.address)) {
              add("DUPLICATE_AUTH_ENTRY", "high", 40, `Operation ${index} carries multiple auth entries for ${entry.address}.`, index);
            }
            seenAuthAddresses.add(entry.address);
          }
          const rootKey = invocationKey(entry.invocation);
          if (topKey && rootKey !== topKey) {
            add("AUTH_INVOCATION_MISMATCH", "critical", 70,
              `Operation ${index} auth entry for ${entry.address ?? "source account"} authorizes ${entry.invocation?.contractId ?? entry.invocation?.type}::${entry.invocation?.functionName ?? ""}, which is not the top-level invocation.`, index);
          }
          for (const inv of flattenInvocations(entry.invocation)) {
            if (inv.type === "createContract") {
              add("AUTH_CREATE_CONTRACT", "high", 45, `Operation ${index} auth entry authorizes contract creation.`, index);
            }
            const move = inv.tokenMovement;
            if (move && (move.kind === "approve")) {
              const amt = BigInt(move.amountBaseUnits);
              add("AUTH_TOKEN_APPROVAL", amt >= 10_000_000_000n ? "high" : "medium", amt >= 10_000_000_000n ? 45 : 25,
                `Operation ${index} auth entry approves ${move.to} to spend ${move.amountUsdc} from ${move.from}.`, index);
            }
          }
        }
        break;
      }
      default:
        if (op.type.startsWith("revoke") && op.type.endsWith("Sponsorship")) {
          add("SPONSORSHIP_REVOKED", "medium", 25, `Operation ${index} revokes sponsorship (${op.type}), which can lock reserves.`, index);
        }
        break;
    }
  }

  if (hasPaymentWithoutMemo) {
    add("PAYMENT_WITHOUT_MEMO", "low", 5, "Payment operation has no memo; custodial exchanges and anchors often require a memo.");
  }

  const hasSoroban = operations.some((op) => ["invokeHostFunction", "extendFootprintTtl", "restoreFootprint"].includes(op.type));
  if (hasSoroban && simulation?.status === "unavailable") {
    add("SIMULATION_UNAVAILABLE", "high", 60,
      `Live Soroban simulation was unavailable (${simulation.error ?? "RPC error"}); refusing to call this envelope safe without simulation.`);
  }
  if (hasSoroban && simulation?.status === "skipped") {
    add("SIMULATION_SKIPPED", "high", 45,
      "Soroban simulation was skipped (simulate:false); verdict is based on static decoding only.");
  }
  if (simulation?.status === "reverted") {
    add("SIMULATION_REVERTED", "high", 60,
      `Live Soroban simulation failed (transaction will revert on-chain): ${simulation.error}`);
  }
  if (simulation?.restoreRequired) {
    add("FOOTPRINT_RESTORE_REQUIRED", "medium", 25,
      "Soroban simulation indicates archived contract state must be restored before execution.");
  }
  if (simulation?.status === "simulated") {
    if (simulation.minResourceFeeStroops !== null && simulation.minResourceFeeStroops !== undefined
        && feeStroops < simulation.minResourceFeeStroops) {
      add("FEE_BELOW_MIN_RESOURCE_FEE", "high", 40,
        `Envelope fee ${feeStroops} stroops is below the simulated minResourceFee ${simulation.minResourceFeeStroops} stroops; submission would fail or be under-resourced.`);
    }
    if ((simulation.decodeFailures ?? 0) > 0) {
      add("UNDECODABLE_SIMULATION_EVENTS", "medium", 25,
        `${simulation.decodeFailures} simulation event(s) could not be decoded; balance changes may be incomplete.`);
    }
    if ((simulation.unverifiedEvents ?? []).length > 0) {
      add("UNVERIFIED_CONTRACT_EVENTS", "medium", 25,
        `${simulation.unverifiedEvents.length} transfer-like event(s) came from contracts that are not a known SAC or policy-allowed token; they are excluded from balance changes and policy amounts.`);
    }
    const topLevelTransferCounts = new Map();
    for (const op of operations) {
      const tt = op.details?.tokenTransfer;
      if (!tt) continue;
      const key = `${tt.contractId}|${tt.from}|${tt.to}|${tt.amountBaseUnits}`;
      topLevelTransferCounts.set(key, (topLevelTransferCounts.get(key) ?? 0) + 1);
    }
    for (const tr of simulation.transfers ?? []) {
      const fromProtected = tr.from && protectedSet.has(normalizeStellarAddress(tr.from));
      if (!fromProtected) continue;
      const key = `${tr.contractId}|${normalizeStellarAddress(tr.from)}|${normalizeStellarAddress(tr.to)}|${tr.amountBaseUnits}`;
      const remaining = tr.kind === "transfer" ? (topLevelTransferCounts.get(key) ?? 0) : 0;
      if (remaining > 0) {
        topLevelTransferCounts.set(key, remaining - 1);
      } else {
        const targetLabel = tr.to ?? (tr.kind === "clawback" ? "clawback" : "burn");
        add("HIDDEN_ASSET_DRAIN", "critical", 70,
          `Hidden inner contract ${tr.kind} drains ${tr.amountFormatted} ${tr.asset} from ${tr.from} to ${targetLabel}; not visible in top-level XDR arguments!`);
      }
    }
    for (const appr of simulation.approvals ?? []) {
      if (!protectedSet.has(normalizeStellarAddress(appr.from))) continue;
      const isLarge = BigInt(appr.amountBaseUnits) >= 10_000_000_000n; // 1000 units
      add("TOKEN_APPROVAL_GRANTED", isLarge ? "high" : "medium", isLarge ? 45 : 25,
        `Simulated contract grants ${appr.spender} approval to spend ${appr.amountFormatted} ${appr.asset} from ${appr.from}.`);
    }
  }

  if (counterpartyCheck?.truncated) {
    add("HORIZON_CHECK_TRUNCATED", "high", 40,
      `Horizon counterparty check covered ${counterpartyCheck.checkedCount} of ${counterpartyCheck.totalRequested} addresses; unchecked counterparties remain.`);
  }
  if (Array.isArray(counterparties) && counterparties.length > 0) {
    const byAddr = new Map(counterparties.map((c) => [c.address, c]));
    const usdcAmountByDest = new Map();
    const checkedTargets = new Set();
    const createdInTx = new Set();
    const mustExistTo = new Set();
    const usdcTrustlineAddedFor = new Set();
    const createdWithoutUsdcTrustline = new Set();
    const addUsdc = (addr, units) => {
      const key = normalizeStellarAddress(addr);
      usdcAmountByDest.set(key, (usdcAmountByDest.get(key) ?? 0n) + units);
      if (createdInTx.has(key) && !usdcTrustlineAddedFor.has(key)) {
        createdWithoutUsdcTrustline.add(key);
      }
    };
    for (const [index, op] of innerTx.operations.entries()) {
      const details = operations[index]?.details ?? {};
      if (op.type === "changeTrust" && isOfficialUsdcAsset(op.line, targetNetwork)) {
        const trustor = normalizeStellarAddress(op.source ?? innerTx.source);
        try {
          if (decimalStringToBaseUnits(op.limit ?? MAX_TRUSTLINE_LIMIT) > 0n) usdcTrustlineAddedFor.add(trustor);
          else usdcTrustlineAddedFor.delete(trustor);
        } catch { /* ignore unparsable limit */ }
      }
      if (op.type === "createAccount") {
        if (details.destination) {
          createdInTx.add(details.destination);
          checkedTargets.add(details.destination);
        }
      } else {
        for (const dest of operationDestinations(op, details)) {
          checkedTargets.add(dest);
          if (!createdInTx.has(dest)) mustExistTo.add(dest);
        }
      }
      if (op.type === "payment" && isOfficialUsdcAsset(op.asset, targetNetwork)) addUsdc(op.destination, decimalStringToBaseUnits(op.amount));
      if (op.type === "createClaimableBalance" && isOfficialUsdcAsset(op.asset, targetNetwork))
        for (const c of details.claimants ?? []) addUsdc(c, decimalStringToBaseUnits(op.amount));
      if (details.tokenTransfer?.isOfficialUsdcSac) {
        // Keep checking the declared recipient's trustline. A successful simulation supplies the amount.
        addUsdc(details.tokenTransfer.to, simulation?.status === "simulated" ? 0n : BigInt(details.tokenTransfer.amountBaseUnits));
      }
    }
    for (const tr of simulation?.transfers ?? []) {
      if (tr.to && (tr.isOfficialUsdcSac || protectedSet.has(normalizeStellarAddress(tr.from ?? "")))) {
        const dest = normalizeStellarAddress(tr.to);
        checkedTargets.add(dest);
        if (!createdInTx.has(dest)) mustExistTo.add(dest);
        if (tr.isOfficialUsdcSac) addUsdc(tr.to, BigInt(tr.amountBaseUnits));
      }
    }
    for (const addr of checkedTargets) {
      const info = byAddr.get(addr);
      if (!info) continue;
      if (info.status === "unavailable") {
        add("HORIZON_UNAVAILABLE", "high", 40,
          `Horizon check for counterparty ${addr} was unavailable (${info.error ?? "lookup failed"}); readiness is unverified.`);
        continue;
      }
      if (createdInTx.has(addr) && info.status === "active") {
        add("RECIPIENT_ALREADY_EXISTS", "high", 60,
          `Horizon check: createAccount target ${addr} already exists on ${targetNetwork} (will fail with op_already_exist).`);
      }
      if (info.status === "unfunded") {
        if (mustExistTo.has(addr)) {
          add("RECIPIENT_UNFUNDED", "high", 60,
            `Horizon check: recipient ${addr} does not exist on ${targetNetwork} (unfunded account; transfer will fail).`);
        } else if (createdInTx.has(addr) && createdWithoutUsdcTrustline.has(addr)) {
          add("RECIPIENT_MISSING_USDC_TRUSTLINE", "high", 60,
            `Horizon check: newly created account ${addr} receives USDC without a Circle USDC changeTrust in this transaction (transfer will fail with op_no_trust).`);
        }
      } else if (info.status === "active" && usdcAmountByDest.has(addr)) {
        if (!info.hasUsdcTrustline && !usdcTrustlineAddedFor.has(addr)) {
          add("RECIPIENT_MISSING_USDC_TRUSTLINE", "high", 60,
            `Horizon check: recipient ${addr} lacks a Circle USDC trustline on ${targetNetwork} (transfer will fail with op_no_trust).`);
        } else if (info.hasUsdcTrustline && info.usdcTrustlineAuthorized === false) {
          add("RECIPIENT_USDC_TRUSTLINE_UNAUTHORIZED", "high", 60,
            `Horizon check: recipient ${addr} USDC trustline is not authorized by the issuer.`);
        } else if (info.hasUsdcTrustline && info.usdcTrustlineLimit !== null && info.usdcTrustlineLimit !== undefined) {
          const headroom = decimalStringToBaseUnits(info.usdcTrustlineLimit)
            - decimalStringToBaseUnits(info.usdcBalance ?? "0")
            - decimalStringToBaseUnits(info.usdcBuyingLiabilities ?? "0");
          if (headroom < usdcAmountByDest.get(addr)) {
            add("RECIPIENT_USDC_LIMIT_INSUFFICIENT", "high", 60,
              `Horizon check: recipient ${addr} USDC trustline headroom is below the amount being sent.`);
          }
        }
      }
      if (info.status === "active" && info.flags?.authClawbackEnabled) {
        add("COUNTERPARTY_CLAWBACK_ENABLED", "medium", 20,
          `Horizon check: counterparty ${addr} has auth_clawback_enabled set.`);
      }
    }
  }

  return findings;
}

function evaluatePolicy({ policy, innerTx, operations, protectedSet, feeStroops, timeBounds, targetNetwork, nowSeconds, simulation }) {
  if (!policy) return [];
  const violations = [];
  const fail = (code, severity, message, operationIndex = null) => {
    violations.push(operationIndex === null ? { code, severity, message } : { code, severity, message, operationIndex });
  };

  if (policy.maxFeeXlm !== undefined) {
    if (BigInt(feeStroops) > numberToBaseUnits(policy.maxFeeXlm)) {
      fail("POLICY_MAX_FEE_EXCEEDED", "high",
        `Fee ${stroopsToXlm(feeStroops)} XLM exceeds policy maxFeeXlm (${policy.maxFeeXlm}).`);
    }
  }
  if (policy.requireMaxTimeSeconds !== undefined) {
    if (timeBounds.isUnbounded) {
      fail("POLICY_MAX_TIME_EXCEEDED", "high",
        `Transaction has no maxTime, violating policy requireMaxTimeSeconds (${policy.requireMaxTimeSeconds}s).`);
    } else {
      const ttl = Number(timeBounds.maxTime) - nowSeconds;
      if (ttl > policy.requireMaxTimeSeconds) {
        fail("POLICY_MAX_TIME_EXCEEDED", "high",
          `Transaction expires in ${ttl}s, exceeding policy requireMaxTimeSeconds (${policy.requireMaxTimeSeconds}s).`);
      }
    }
  }

  let totalUsdcUnits = 0n;
  const checkDestination = (destination, index, context) => {
    const dest = normalizeStellarAddress(destination);
    if (policy.expectedPayTo && dest !== policy.expectedPayTo) {
      fail("POLICY_EXPECTED_PAYTO_MISMATCH", "critical",
        `${context} sends to ${dest}, which does not match policy.expectedPayTo (${policy.expectedPayTo}).`, index);
    }
    if (policy.allowedDestinations && !policy.allowedDestinations.includes(dest)) {
      fail("POLICY_DESTINATION_NOT_ALLOWED", "critical",
        `${context} targets ${dest}, which is not in policy.allowedDestinations.`, index);
    }
  };

  for (const [index, op] of innerTx.operations.entries()) {
    const details = operations[index]?.details ?? {};
    if (policy.forbidOps?.includes(op.type)) {
      fail("POLICY_FORBIDDEN_OPERATION", "critical", `Operation ${index} (${op.type}) is forbidden by policy.forbidOps.`, index);
    }
    for (const dest of operationDestinations(op, details)) {
      checkDestination(dest, index, `Operation ${index}`);
    }
    if (op.type === "invokeHostFunction") {
      if (policy.allowedContracts) {
        if (!details.contractId) {
          fail("POLICY_CONTRACT_NOT_ALLOWED", "critical",
            `Operation ${index} is a ${details.hostFunctionType} host function with no contract id in policy.allowedContracts.`, index);
        } else if (!policy.allowedContracts.includes(details.contractId)) {
          fail("POLICY_CONTRACT_NOT_ALLOWED", "critical",
            `Operation ${index} invokes contract ${details.contractId}, which is not in policy.allowedContracts.`, index);
        }
      }
      for (const entry of details.authEntries ?? []) {
        for (const inv of flattenInvocations(entry.invocation)) {
          if (policy.allowedContracts && inv.contractId && !policy.allowedContracts.includes(inv.contractId)) {
            fail("POLICY_CONTRACT_NOT_ALLOWED", "critical",
              `Operation ${index} auth entry invokes contract ${inv.contractId}, which is not in policy.allowedContracts.`, index);
          }
          const move = inv.tokenMovement;
          if (move && protectedSet.has(normalizeStellarAddress(move.from))) {
            checkDestination(move.to, index, `Operation ${index} auth ${move.kind}`);
            if (policy.maxAmountUsdc !== undefined && (move.kind === "transfer" || move.kind === "approve") && move.isOfficialUsdcSac
                && simulation?.status !== "simulated") {
              // Static top-level transfer/approval is counted below; only count auth movements that differ.
              const top = move.kind === "transfer" ? details.tokenTransfer : details.tokenApproval;
              const topTo = move.kind === "transfer" ? top?.to : top?.spender;
              const sameAsTop = top && top.from === normalizeStellarAddress(move.from)
                && topTo === normalizeStellarAddress(move.to) && top.amountBaseUnits === move.amountBaseUnits;
              if (!sameAsTop) {
                const units = BigInt(move.amountBaseUnits);
                if (units > 0n) totalUsdcUnits += units;
              }
            }
          }
        }
      }
      if (policy.maxAmountUsdc !== undefined && details.tokenTransfer) {
        if (!details.tokenTransfer.isOfficialUsdcSac) {
          fail("POLICY_UNVERIFIED_TOKEN_CONTRACT", "critical",
            `Operation ${index} calls transfer() on non-official USDC contract ${details.tokenTransfer.contractId}.`, index);
        } else if (simulation?.status !== "simulated") {
          const units = BigInt(details.tokenTransfer.amountBaseUnits);
          if (units > 0n) totalUsdcUnits += units;
        }
      }
      if (details.tokenApproval && protectedSet.has(details.tokenApproval.from)) {
        checkDestination(details.tokenApproval.spender, index, `Operation ${index} token approval`);
        if (policy.maxAmountUsdc !== undefined && details.tokenApproval.isOfficialUsdcSac && simulation?.status !== "simulated") {
          const units = BigInt(details.tokenApproval.amountBaseUnits);
          if (units > 0n) totalUsdcUnits += units;
        }
      }
    }
    if (policy.maxAmountUsdc !== undefined && op.type !== "invokeHostFunction") {
      const outflow = operationUsdcOutflow(op, details, targetNetwork);
      if (outflow === null) {
        fail("POLICY_UNMODELED_AMOUNT", "critical",
          `Operation ${index} (${op.type}) moves pool assets whose USDC amount cannot be verified against policy.maxAmountUsdc.`, index);
      } else if (outflow > 0n) {
        totalUsdcUnits += outflow;
      }
    }
  }

  if (simulation?.status === "simulated") {
    for (const tr of simulation.transfers ?? []) {
      const fromProtected = tr.from && protectedSet.has(normalizeStellarAddress(tr.from));
      if (!fromProtected) continue;
      if (tr.to) checkDestination(tr.to, null, "Simulated contract transfer");
      if (policy.maxAmountUsdc !== undefined && tr.isOfficialUsdcSac) {
        const units = BigInt(tr.amountBaseUnits);
        if (units > 0n) totalUsdcUnits += units;
      }
    }
    for (const appr of simulation.approvals ?? []) {
      if (protectedSet.has(normalizeStellarAddress(appr.from))) {
        checkDestination(appr.spender, null, "Simulated token approval");
        if (policy.maxAmountUsdc !== undefined && appr.isOfficialUsdcSac) {
          const units = BigInt(appr.amountBaseUnits);
          if (units > 0n) totalUsdcUnits += units;
        }
      }
    }
  }

  if (policy.maxAmountUsdc !== undefined && totalUsdcUnits > numberToBaseUnits(policy.maxAmountUsdc)) {
    fail("POLICY_MAX_AMOUNT_EXCEEDED", "critical",
      `Total USDC transfer/approval (${baseUnitsToDecimal(totalUsdcUnits)} USDC) exceeds policy.maxAmountUsdc (${policy.maxAmountUsdc} USDC).`);
  }

  const seen = new Set();
  return violations.filter((v) => {
    const k = `${v.code}|${v.operationIndex ?? "tx"}|${v.message}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

const DO_NOT_SIGN_CODES = new Set([
  "SIMULATION_REVERTED", "SIMULATION_UNAVAILABLE", "EXPIRED_TIMEBOUNDS",
  "RECIPIENT_UNFUNDED", "RECIPIENT_ALREADY_EXISTS", "RECIPIENT_MISSING_USDC_TRUSTLINE",
  "RECIPIENT_USDC_TRUSTLINE_UNAUTHORIZED", "RECIPIENT_USDC_LIMIT_INSUFFICIENT",
  "SIGNER_MODIFIED", "THRESHOLD_MODIFIED", "NON_OFFICIAL_TOKEN_CONTRACT", "CLAWBACK_OPERATION",
]);

function scoreSummary(findings, policyViolations) {
  const rawScore = findings.reduce((sum, item) => sum + item.scoreImpact, 0);
  const policyBoost = policyViolations.length > 0 ? 80 : 0;
  const riskScore = Math.min(100, Math.max(rawScore, policyBoost));
  const hasCritical =
    findings.some((item) => item.severity === "critical") ||
    policyViolations.some((item) => item.severity === "critical");
  const hasHigh = findings.some((item) => item.severity === "high");
  const hasDoNotSignCode = findings.some((item) => DO_NOT_SIGN_CODES.has(item.code));
  const riskLevel =
    hasCritical || riskScore >= 75 ? "critical"
    : riskScore >= 50 || hasHigh ? "high"
    : riskScore >= 20 ? "medium" : "low";
  const recommendation =
    hasCritical || policyViolations.length > 0 || hasDoNotSignCode || riskScore >= 60
      ? "do_not_sign"
      : riskScore >= 20 || hasHigh
        ? "review_required"
        : "safe_to_sign";
  return { riskScore, riskLevel, recommendation };
}

function buildExplanation({ operations, x402Payment, findings, policyViolations, riskScore, riskLevel, recommendation, feeXlm, simulation }) {
  const opSummary = `${operations.length} operation(s) (${operations.map((o) => o.type).join(", ")})`
    + (x402Payment
      ? ` including an x402 token transfer of ${x402Payment.amountUsdc} ${x402Payment.isOfficialUsdcSac ? "USDC (official SAC)" : "unverified token"} to ${x402Payment.to}`
      : "");
  const simNote =
    simulation?.status === "simulated" && simulation.latestLedger
      ? ` Verified live on Soroban ledger #${simulation.latestLedger}.`
      : simulation?.status === "unavailable"
        ? " Live simulation was unavailable."
        : simulation?.status === "skipped"
          ? " Live simulation was skipped."
          : "";
  if (recommendation === "safe_to_sign") {
    const findingNote = findings.length === 0
      ? "No security findings or policy violations detected."
      : `Minor finding(s) noted: ${findings.map((f) => f.code).join(", ")}. No policy violations detected.`;
    return `Safe to sign (${riskLevel}, score ${riskScore}/100): ${opSummary} with fee ${feeXlm} XLM.${simNote} ${findingNote}`;
  }
  const reasons = [...policyViolations.map((v) => v.code), ...findings.map((f) => f.code)].slice(0, 4);
  const prefix = recommendation === "do_not_sign" ? "DO NOT SIGN" : "Review required";
  return `${prefix} (${riskLevel}, score ${riskScore}/100) for ${opSummary}: flagged ${reasons.join(", ")}.${simNote}`;
}

function parseRequestCore(body, defaultNetwork) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new InvalidXdrError("request body must be a JSON object containing an xdr string");
  }
  for (const key of Object.keys(body)) {
    if (!REQUEST_FIELDS.has(key)) {
      throw new InvalidXdrError(`"${key}" is not a recognized request field`);
    }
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
  if (body.simulate === false && body.requireLiveSimulation === true) {
    throw new InvalidXdrError("simulate:false contradicts requireLiveSimulation:true");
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
    sellerNetwork: defaultNetwork,
    policy,
    parsed,
    isFeeBump,
    innerTx: isFeeBump ? parsed.innerTransaction : parsed,
    simulate: body.simulate ?? true,
    requireLiveSimulation: body.requireLiveSimulation ?? false,
  };
}

function readPreconditions(innerTx) {
  const extraSigners = (innerTx.extraSigners ?? []).map((s) => {
    try { return typeof s === "string" ? s : s.toString(); } catch { return "unknown"; }
  });
  return {
    ledgerBounds: innerTx.ledgerBounds
      ? { minLedger: innerTx.ledgerBounds.minLedger, maxLedger: innerTx.ledgerBounds.maxLedger }
      : null,
    minAccountSequence: innerTx.minAccountSequence ? String(innerTx.minAccountSequence) : null,
    minAccountSequenceAge: innerTx.minAccountSequenceAge ? String(innerTx.minAccountSequenceAge) : null,
    minAccountSequenceLedgerGap: innerTx.minAccountSequenceLedgerGap ?? null,
    extraSigners,
  };
}

function assembleReport({ parsed, isFeeBump, innerTx, targetNetwork, sellerNetwork, policy, nowSeconds, simulation, counterparties, counterpartyCheck }) {
  const feeStroops = Number(parsed.fee);
  const feeSource = isFeeBump ? parsed.feeSource : innerTx.source;
  const feeXlm = stroopsToXlm(feeStroops);
  const memo = formatMemo(innerTx.memo);
  const timeBounds = evaluateTimeBounds(innerTx.timeBounds, nowSeconds);
  const preconditions = readPreconditions(innerTx);
  const operations = innerTx.operations.map((op, index) => summarizeOperation(op, index, innerTx.source, targetNetwork));
  const protectedSet = protectedAccounts({ innerTx, feeSource, operations });
  const x402Payment = operations.find((op) => op.details?.tokenTransfer)?.details.tokenTransfer ?? null;
  const balance = computeBalanceChanges({ innerTx, operations, simulation, targetNetwork, feeStroops, feeSource });
  const findings = analyzeFindings({
    innerTx, operations, protectedSet, feeStroops, feeSource, timeBounds, preconditions, memo,
    simulation, counterparties, counterpartyCheck, targetNetwork, sellerNetwork, policy, nowSeconds,
  });
  const policyViolations = evaluatePolicy({
    policy, innerTx, operations, protectedSet, feeStroops, timeBounds, targetNetwork, nowSeconds, simulation,
  });
  const { riskScore, riskLevel, recommendation } = scoreSummary(findings, policyViolations);
  const explanation = buildExplanation({
    operations, x402Payment, findings, policyViolations, riskScore, riskLevel, recommendation, feeXlm, simulation,
  });

  return {
    service: "tilik-xdr-guard",
    version: "2.0.0",
    targetNetwork,
    verdictValidForNetwork: targetNetwork,
    envelopeType: isFeeBump ? "fee_bump" : "transaction",
    txHash: parsed.hash().toString("hex"),
    source: innerTx.source,
    feeSource,
    ...(isFeeBump ? { innerFeeStroops: Number(innerTx.fee) } : {}),
    sequence: String(innerTx.sequence),
    feeStroops,
    feeXlm,
    memo,
    timeBounds,
    preconditions,
    signaturesCount: parsed.signatures.length,
    innerSignaturesCount: isFeeBump ? innerTx.signatures.length : parsed.signatures.length,
    protectedAccounts: [...protectedSet],
    operationsCount: operations.length,
    operations,
    x402Payment,
    balanceChanges: balance.changes,
    balanceChangesPartial: balance.partial,
    balanceChangesUnreflected: balance.unreflected,
    simulation,
    counterparties,
    counterpartyCheck: counterpartyCheck ?? null,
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

  const staticDestinations = [];
  for (const [index, op] of core.innerTx.operations.entries()) {
    const details = operations[index]?.details ?? {};
    staticDestinations.push(...operationDestinations(op, details));
    if (details.from) staticDestinations.push(details.from);
    if (details.trustor) staticDestinations.push(details.trustor);
    for (const entry of details.authEntries ?? []) {
      for (const inv of flattenInvocations(entry.invocation)) {
        if (inv.tokenMovement) staticDestinations.push(inv.tokenMovement.to);
      }
    }
  }

  const simulation = await simulateSorobanXdr({
    xdrString: core.xdrString,
    targetNetwork: core.targetNetwork,
    operations,
    officialUsdcSac: USDC_SAC[core.targetNetwork],
    allowedContracts: core.policy?.allowedContracts ?? [],
    rpcUrl,
    fetchImpl,
    requireLive: core.requireLiveSimulation,
  });

  const simDestinations = [
    ...(simulation.transfers ?? []).map((t) => t.to),
    ...(simulation.approvals ?? []).map((a) => a.spender),
  ].filter(Boolean);
  const horizon = await inspectCounterparties({
    addresses: [...staticDestinations, ...simDestinations],
    targetNetwork: core.targetNetwork,
    horizonUrl,
    fetchImpl,
  });

  return assembleReport({
    ...core,
    nowSeconds,
    simulation,
    counterparties: horizon.counterparties,
    counterpartyCheck: horizon.check,
  });
}
