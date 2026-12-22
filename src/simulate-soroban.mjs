// Live Soroban RPC simulateTransaction engine for Tilik v2.
// Executes submitted Soroban XDRs against Stellar Soroban RPC before signing to detect
// on-chain reverts, exact resource fees, restore requirements, and hidden SAC token transfers/approvals.
import { StrKey, scValToNative, xdr } from "@stellar/stellar-sdk";

export const SOROBAN_RPC_URLS = {
  "stellar:testnet": "https://soroban-testnet.stellar.org",
  "stellar:pubnet": "https://mainnet.sorobanrpc.com",
};

// Stellar Asset Contracts whose events may be treated as asset transfers. Any other
// contract's transfer-like events are reported as unverified and excluded from
// balance changes and policy amounts, unless the caller's policy allows that contract.
export const KNOWN_SAC = {
  "stellar:testnet": {
    CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA: "USDC",
    CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC: "XLM",
  },
  "stellar:pubnet": {
    CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75: "USDC",
    CAS3J7GYLGKMF6TDJBBYYSE3HQ6BBSMLNUQ34T6TZMYMW2EVH34XOWMA: "XLM",
  },
};

const SOROBAN_OP_TYPES = new Set(["invokeHostFunction", "extendFootprintTtl", "restoreFootprint"]);
const SIMULATION_TIMEOUT_MS = 5000;

export class SimulationUnavailableError extends Error {}

function formatSevenDecimals(amountBigInt) {
  const negative = amountBigInt < 0n;
  const abs = negative ? -amountBigInt : amountBigInt;
  const whole = abs / 10_000_000n;
  const frac = (abs % 10_000_000n).toString().padStart(7, "0");
  return `${negative ? "-" : ""}${whole}.${frac}`;
}

function extractAmountBigInt(data) {
  if (typeof data === "bigint") return data;
  if (typeof data === "number" && Number.isFinite(data)) return BigInt(Math.trunc(data));
  if (data && typeof data === "object" && !Array.isArray(data)) {
    const inner = data.amount ?? data.value;
    if (typeof inner === "bigint") return inner;
    if (typeof inner === "number" && Number.isFinite(inner)) return BigInt(Math.trunc(inner));
  }
  return null;
}

function normalizeAssetLabel(contractId, targetNetwork, officialUsdcSac) {
  if (contractId && contractId === officialUsdcSac) return "USDC";
  const known = KNOWN_SAC[targetNetwork]?.[contractId];
  if (known) return known;
  // Never trust the event's self-declared asset label: a hostile contract can
  // emit topics claiming "USDC:<official issuer>" from a non-SAC contract.
  return contractId ? `TOKEN:${contractId.slice(0, 8)}...` : "UNKNOWN";
}

function isVerifiedTokenContract(contractId, targetNetwork, allowedContracts) {
  if (!contractId) return false;
  return Boolean(KNOWN_SAC[targetNetwork]?.[contractId]) || allowedContracts.includes(contractId);
}

function decodeDiagnosticEvents(rawEvents, officialUsdcSac, targetNetwork, allowedContracts = []) {
  const transfers = [];
  const approvals = [];
  const unverifiedEvents = [];
  const decodedEvents = [];
  let decodeFailures = 0;

  for (const b64 of rawEvents ?? []) {
    try {
      const diag = xdr.DiagnosticEvent.fromXDR(b64, "base64");
      if (!diag.inSuccessfulContractCall()) continue;
      const ev = diag.event();
      if (ev.type().name !== "contract") continue;

      const contractId = ev.contractId() ? StrKey.encodeContract(ev.contractId()) : null;
      const body = ev.body().v0();
      const topics = body.topics().map((t) => scValToNative(t));
      const data = scValToNative(body.data());
      const kind = typeof topics[0] === "string" ? topics[0] : "unknown";

      decodedEvents.push({
        contractId,
        kind,
        topics: topics.map((t) => (typeof t === "bigint" ? t.toString() : String(t))),
      });

      if (kind === "transfer" && topics.length >= 3) {
        const from = String(topics[1]);
        const to = String(topics[2]);
        const amount = extractAmountBigInt(data);
        if (amount !== null) {
          const asset = normalizeAssetLabel(contractId, targetNetwork, officialUsdcSac);
          transfers.push({
            kind: "transfer",
            contractId,
            isOfficialUsdcSac: contractId === officialUsdcSac,
            asset,
            from,
            to,
            amountBaseUnits: amount.toString(),
            amountFormatted: formatSevenDecimals(amount),
          });
        }
      } else if (kind === "mint" && topics.length >= 3) {
        const to = String(topics[2]);
        const amount = extractAmountBigInt(data);
        if (amount !== null) {
          const asset = normalizeAssetLabel(contractId, targetNetwork, officialUsdcSac);
          transfers.push({
            kind: "mint",
            contractId,
            isOfficialUsdcSac: contractId === officialUsdcSac,
            asset,
            from: null,
            to,
            amountBaseUnits: amount.toString(),
            amountFormatted: formatSevenDecimals(amount),
          });
        }
      } else if (kind === "burn" && topics.length >= 2) {
        const from = String(topics[1]);
        const amount = extractAmountBigInt(data);
        if (amount !== null) {
          const asset = normalizeAssetLabel(contractId, targetNetwork, officialUsdcSac);
          transfers.push({
            kind: "burn",
            contractId,
            isOfficialUsdcSac: contractId === officialUsdcSac,
            asset,
            from,
            to: null,
            amountBaseUnits: amount.toString(),
            amountFormatted: formatSevenDecimals(amount),
          });
        }
      } else if (kind === "clawback" && topics.length >= 3) {
        const from = String(topics[2]);
        const amount = extractAmountBigInt(data);
        if (amount !== null) {
          const asset = normalizeAssetLabel(contractId, targetNetwork, officialUsdcSac);
          transfers.push({
            kind: "clawback",
            contractId,
            isOfficialUsdcSac: contractId === officialUsdcSac,
            asset,
            from,
            to: null,
            amountBaseUnits: amount.toString(),
            amountFormatted: formatSevenDecimals(amount),
          });
        }
      } else if (kind === "approve" && topics.length >= 3 && Array.isArray(data) && data.length >= 1) {
        const from = String(topics[1]);
        const spender = String(topics[2]);
        const amount = extractAmountBigInt(data[0]);
        const liveUntilLedger = data[1] !== undefined ? Number(data[1]) : null;
        if (amount !== null) {
          const asset = normalizeAssetLabel(contractId, targetNetwork, officialUsdcSac);
          approvals.push({
            contractId,
            isOfficialUsdcSac: contractId === officialUsdcSac,
            asset,
            from,
            spender,
            amountBaseUnits: amount.toString(),
            amountFormatted: formatSevenDecimals(amount),
            liveUntilLedger: Number.isFinite(liveUntilLedger) ? liveUntilLedger : null,
          });
        }
      }
    } catch {
      decodeFailures += 1;
    }
  }

  const verifiedTransfers = [];
  for (const tr of transfers) {
    if (isVerifiedTokenContract(tr.contractId, targetNetwork, allowedContracts)) verifiedTransfers.push(tr);
    else unverifiedEvents.push(tr);
  }
  const verifiedApprovals = [];
  for (const appr of approvals) {
    if (isVerifiedTokenContract(appr.contractId, targetNetwork, allowedContracts)) verifiedApprovals.push(appr);
    else unverifiedEvents.push({ kind: "approve", ...appr });
  }
  return { decodedEvents, transfers: verifiedTransfers, approvals: verifiedApprovals, unverifiedEvents, decodeFailures };
}

export function hasSorobanOperation(operations) {
  return operations.some((op) => SOROBAN_OP_TYPES.has(op.type));
}

export async function simulateSorobanXdr({
  xdrString,
  targetNetwork,
  operations,
  officialUsdcSac,
  allowedContracts = [],
  rpcUrl,
  fetchImpl = globalThis.fetch,
  requireLive = false,
}) {
  if (!hasSorobanOperation(operations)) {
    return {
      status: "not_applicable",
      rpcUrl: null,
      latestLedger: null,
      minResourceFeeStroops: null,
      minResourceFeeXlm: null,
      restoreRequired: false,
      error: null,
      eventsCount: 0,
      transfers: [],
      approvals: [],
      unverifiedEvents: [],
      decodeFailures: 0,
    };
  }

  const envOverride = targetNetwork === "stellar:pubnet"
    ? process.env.SOROBAN_RPC_URL_PUBNET
    : process.env.SOROBAN_RPC_URL_TESTNET ?? process.env.SOROBAN_RPC_URL;
  const endpoint = rpcUrl ?? envOverride ?? SOROBAN_RPC_URLS[targetNetwork];
  try {
    const response = await fetchImpl(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "simulateTransaction",
        params: { transaction: xdrString },
      }),
      signal: AbortSignal.timeout(SIMULATION_TIMEOUT_MS),
    });

    if (!response.ok) {
      const msg = `Soroban RPC returned HTTP ${response.status}`;
      if (requireLive) throw new SimulationUnavailableError(msg);
      return { status: "unavailable", rpcUrl: endpoint, error: msg, transfers: [], approvals: [], unverifiedEvents: [], decodeFailures: 0, eventsCount: 0 };
    }

    const payload = await response.json();
    if (payload.error) {
      const msg = String(payload.error.message ?? "Soroban RPC JSON-RPC error").slice(0, 240);
      if (requireLive) throw new SimulationUnavailableError(msg);
      return { status: "unavailable", rpcUrl: endpoint, error: msg, transfers: [], approvals: [], unverifiedEvents: [], decodeFailures: 0, eventsCount: 0 };
    }

    if (!payload || typeof payload !== "object" || !payload.result || typeof payload.result !== "object") {
      const msg = "Soroban RPC returned a malformed response";
      if (requireLive) throw new SimulationUnavailableError(msg);
      return { status: "unavailable", rpcUrl: endpoint, error: msg, transfers: [], approvals: [], unverifiedEvents: [], decodeFailures: 0, eventsCount: 0 };
    }
    const result = payload.result;
    const latestLedger = Number.isInteger(result.latestLedger) ? result.latestLedger : null;
    const minFee = result.minResourceFee !== undefined ? Number(result.minResourceFee) : null;
    const restoreRequired = Boolean(result.restorePreamble);

    if (result.error) {
      return {
        status: "reverted",
        rpcUrl: endpoint,
        latestLedger,
        minResourceFeeStroops: Number.isFinite(minFee) ? minFee : null,
        minResourceFeeXlm: Number.isFinite(minFee) ? (minFee / 1e7).toFixed(7) : null,
        restoreRequired,
        error: String(result.error).slice(0, 320),
        eventsCount: (result.events ?? []).length,
        transfers: [],
        approvals: [],
        unverifiedEvents: [],
        decodeFailures: 0,
        stateChangesCount: Array.isArray(result.stateChanges) ? result.stateChanges.length : 0,
        authEntriesReturned: Array.isArray(result.auth) ? result.auth.length : 0,
      };
    }

    const { decodedEvents, transfers, approvals, unverifiedEvents, decodeFailures } = decodeDiagnosticEvents(result.events, officialUsdcSac, targetNetwork, allowedContracts);

    return {
      status: "simulated",
      rpcUrl: endpoint,
      latestLedger,
      minResourceFeeStroops: Number.isFinite(minFee) ? minFee : null,
      minResourceFeeXlm: Number.isFinite(minFee) ? (minFee / 1e7).toFixed(7) : null,
      restoreRequired,
      error: null,
      eventsCount: decodedEvents.length,
      transfers,
      approvals,
      unverifiedEvents,
      decodeFailures,
      stateChangesCount: Array.isArray(result.stateChanges) ? result.stateChanges.length : 0,
      authEntriesReturned: Array.isArray(result.auth) ? result.auth.length : 0,
    };
  } catch (err) {
    if (err instanceof SimulationUnavailableError) throw err;
    const msg = String(err?.message ?? err).slice(0, 200);
    if (requireLive) throw new SimulationUnavailableError(`Soroban RPC unreachable: ${msg}`);
    return { status: "unavailable", rpcUrl: endpoint, error: msg, transfers: [], approvals: [], unverifiedEvents: [], decodeFailures: 0, eventsCount: 0 };
  }
}
