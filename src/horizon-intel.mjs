// Live Stellar Horizon counterparty & account readiness intelligence for Tilik v2.
// Checks whether destination accounts exist on-chain, hold an authorized USDC trustline
// with enough headroom, use multisig, advertise a home_domain, or enable clawback flags.
// Muxed (M...) addresses are normalized to their base account before lookup.
import { MuxedAccount, StrKey } from "@stellar/stellar-sdk";

export const HORIZON_URLS = {
  "stellar:testnet": "https://horizon-testnet.stellar.org",
  "stellar:pubnet": "https://horizon.stellar.org",
};

const USDC_CLASSIC_ISSUER = {
  "stellar:testnet": "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
  "stellar:pubnet": "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN",
};

const HORIZON_TIMEOUT_MS = 4000;
export const MAX_COUNTERPARTIES = 25;

function normalizeAddress(address) {
  if (typeof address === "string" && StrKey.isValidMed25519PublicKey(address)) {
    try {
      return MuxedAccount.fromAddress(address, "0").baseAccount().accountId();
    } catch {
      return address;
    }
  }
  return address;
}

async function inspectSingleAccount(address, { horizonUrl, usdcIssuer, fetchImpl }) {
  try {
    const res = await fetchImpl(`${horizonUrl}/accounts/${address}`, {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(HORIZON_TIMEOUT_MS),
    });

    if (res.status === 404) {
      return {
        address,
        status: "unfunded",
        exists: false,
        xlmBalance: "0.0000000",
        hasUsdcTrustline: false,
        usdcBalance: null,
        usdcTrustlineAuthorized: null,
        usdcTrustlineLimit: null,
        usdcBuyingLiabilities: null,
        signersCount: 0,
        homeDomain: null,
        flags: { authRequired: false, authRevocable: false, authClawbackEnabled: false },
      };
    }

    if (!res.ok) {
      return { address, status: "unavailable", exists: null, error: `Horizon HTTP ${res.status}` };
    }

    const account = await res.json();
    if (!account || typeof account !== "object" || !Array.isArray(account.balances)) {
      return { address, status: "unavailable", exists: null, error: "Horizon returned a malformed account response" };
    }
    const balances = account.balances;
    const native = balances.find((b) => b.asset_type === "native");
    const usdc = balances.find((b) => b.asset_code === "USDC" && b.asset_issuer === usdcIssuer);
    const flags = account.flags ?? {};

    return {
      address,
      status: "active",
      exists: true,
      sequence: account.sequence ?? null,
      xlmBalance: native?.balance ?? "0.0000000",
      hasUsdcTrustline: Boolean(usdc),
      usdcBalance: usdc?.balance ?? null,
      usdcTrustlineAuthorized: usdc ? usdc.is_authorized !== false : null,
      usdcTrustlineLimit: usdc?.limit ?? null,
      usdcBuyingLiabilities: usdc?.buying_liabilities ?? null,
      signersCount: Array.isArray(account.signers) ? account.signers.length : 1,
      homeDomain: account.home_domain ?? null,
      flags: {
        authRequired: Boolean(flags.auth_required),
        authRevocable: Boolean(flags.auth_revocable),
        authClawbackEnabled: Boolean(flags.auth_clawback_enabled),
      },
    };
  } catch (err) {
    return {
      address,
      status: "unavailable",
      exists: null,
      error: String(err?.message ?? err).slice(0, 160),
    };
  }
}

export async function inspectCounterparties({
  addresses,
  targetNetwork,
  horizonUrl,
  fetchImpl = globalThis.fetch,
}) {
  const normalized = [...new Set(
    addresses.filter((a) => typeof a === "string").map(normalizeAddress),
  )];
  const gAddresses = normalized.filter((a) => StrKey.isValidEd25519PublicKey(a));
  const skippedContracts = normalized.filter((a) => StrKey.isValidContract(a));
  const checked = gAddresses.slice(0, MAX_COUNTERPARTIES);
  const check = {
    totalRequested: gAddresses.length,
    checkedCount: checked.length,
    truncated: gAddresses.length > checked.length,
    skippedContracts,
  };
  if (checked.length === 0) return { counterparties: [], check };

  const envOverride = targetNetwork === "stellar:pubnet"
    ? process.env.HORIZON_URL_PUBNET
    : process.env.HORIZON_URL_TESTNET ?? process.env.HORIZON_URL;
  const base = (horizonUrl ?? envOverride ?? HORIZON_URLS[targetNetwork]).replace(/\/$/, "");
  const usdcIssuer = USDC_CLASSIC_ISSUER[targetNetwork];

  const counterparties = await Promise.all(
    checked.map((address) => inspectSingleAccount(address, { horizonUrl: base, usdcIssuer, fetchImpl })),
  );
  return { counterparties, check };
}
