// Live Soroban RPC simulateTransaction engine for Tilik v2.
// Executes submitted Soroban XDRs against Stellar Soroban RPC before signing to detect
// on-chain reverts, exact resource fees, restore requirements, and hidden SAC token transfers/approvals.
import { StrKey, scValToNative, xdr } from "@stellar/stellar-sdk";

export const SOROBAN_RPC_URLS = {
  "stellar:testnet": "https://soroban-testnet.stellar.org",
  "stellar:pubnet": "https://mainnet.sorobanrpc.com",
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

function normalizeAssetLabel(rawAsset, contractId, officialUsdcSac) {
  if (contractId && contractId === officialUsdcSac) return "USDC";
  if (typeof rawAsset === "string" && rawAsset.trim() !== "") {
    if (rawAsset === "native") return "XLM";
    const colon = rawAsset.indexOf(":");
    return colon > 0 ? rawAsset.slice(0, colon) : rawAsset;
  }
  return contractId ? `TOKEN:${contractId.slice(0, 8)}...` : "UNKNOWN";
}

function decodeDiagnosticEvents(rawEvents, officialUsdcSac) {
  const transfers = [];
  const approvals = [];
  const decodedEvents = [];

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
          const asset = normalizeAssetLabel(topics[3], contractId, officialUsdcSac);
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
          const asset = normalizeAssetLabel(topics[3], contractId, officialUsdcSac);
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
          const asset = normalizeAssetLabel(topics[2], contractId, officialUsdcSac);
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
          const asset = normalizeAssetLabel(topics[3], contractId, officialUsdcSac);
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
          const asset = normalizeAssetLabel(topics[3], contractId, officialUsdcSac);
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
      // Skip non-decodable custom diagnostic events cleanly.
    }
  }

  return { decodedEvents, transfers, approvals };
}

export function hasSorobanOperation(operations) {
  return operations.some((op) => SOROBAN_OP_TYPES.has(op.type));
}

export async function simulateSorobanXdr({
  xdrString,
  targetNetwork,
  operations,
  officialUsdcSac,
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
    };
  }

  const endpoint = rpcUrl ?? process.env.SOROBAN_RPC_URL ?? SOROBAN_RPC_URLS[targetNetwork];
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
      return { status: "unavailable", rpcUrl: endpoint, error: msg, transfers: [], approvals: [], eventsCount: 0 };
    }

    const payload = await response.json();
    if (payload.error) {
      const msg = String(payload.error.message ?? "Soroban RPC JSON-RPC error").slice(0, 240);
      if (requireLive) throw new SimulationUnavailableError(msg);
      return { status: "unavailable", rpcUrl: endpoint, error: msg, transfers: [], approvals: [], eventsCount: 0 };
    }

    const result = payload.result ?? {};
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
      };
    }

    const { decodedEvents, transfers, approvals } = decodeDiagnosticEvents(result.events, officialUsdcSac);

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
    };
  } catch (err) {
    if (err instanceof SimulationUnavailableError) throw err;
    const msg = String(err?.message ?? err).slice(0, 200);
    if (requireLive) throw new SimulationUnavailableError(`Soroban RPC unreachable: ${msg}`);
    return { status: "unavailable", rpcUrl: endpoint, error: msg, transfers: [], approvals: [], eventsCount: 0 };
  }
}
