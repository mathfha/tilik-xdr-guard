// Live Stellar Horizon counterparty & account readiness intelligence for Tilik v2.
// Checks whether destination accounts exist on-chain, hold a USDC trustline, use multisig,
// advertise a home_domain, or enable clawback/auth_revocable flags.
import { StrKey } from "@stellar/stellar-sdk";

export const HORIZON_URLS = {
  "stellar:testnet": "https://horizon-testnet.stellar.org",
  "stellar:pubnet": "https://horizon.stellar.org",
};

const USDC_CLASSIC_ISSUER = {
  "stellar:testnet": "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
  "stellar:pubnet": "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN",
};

const HORIZON_TIMEOUT_MS = 4000;
const MAX_COUNTERPARTIES = 5;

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
        signersCount: 0,
        homeDomain: null,
        flags: { authRequired: false, authRevocable: false, authClawbackEnabled: false },
      };
    }

    if (!res.ok) {
      return { address, status: "unavailable", exists: null, error: `Horizon HTTP ${res.status}` };
    }

    const account = await res.json();
    const balances = Array.isArray(account.balances) ? account.balances : [];
    const native = balances.find((b) => b.asset_type === "native");
    const usdc = balances.find((b) => b.asset_code === "USDC" && b.asset_issuer === usdcIssuer);
    const flags = account.flags ?? {};

    return {
      address,
      status: "active",
      exists: true,
      xlmBalance: native?.balance ?? "0.0000000",
      hasUsdcTrustline: Boolean(usdc),
      usdcBalance: usdc?.balance ?? null,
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
  const uniqueG = [...new Set(addresses.filter((a) => typeof a === "string" && StrKey.isValidEd25519PublicKey(a)))].slice(
    0,
    MAX_COUNTERPARTIES,
  );
  if (uniqueG.length === 0) return [];

  const base = (horizonUrl ?? process.env.HORIZON_URL ?? HORIZON_URLS[targetNetwork]).replace(/\/$/, "");
  const usdcIssuer = USDC_CLASSIC_ISSUER[targetNetwork];

  return Promise.all(uniqueG.map((address) => inspectSingleAccount(address, { horizonUrl: base, usdcIssuer, fetchImpl })));
}
