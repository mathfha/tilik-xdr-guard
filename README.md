# Tilik (`tilik-xdr-guard`)

> **Pre-sign Stellar and Soroban transaction firewall sold over x402 (`POST /audit-xdr`, `$0.01` USDC per check): live Soroban VM simulation, predicted balance diffs, Horizon counterparty checks, and deterministic spending guardrails for AI agents.**

Built for **Workshop and Build a Mini Agent** (Stellar x Rise In x Wasit Labs) and verified for x402 conformance with [Wasit](https://github.com/wasit-labs/wasit) (`@wasit-dev/cli@0.8.0`).

### Live Service, Demo & Verified Conformance Proof

- **Live Workbench & API (Stellar Testnet):** https://tilik-xdr-guard.vercel.app
- **Live Soroban Demo:** [Simulate a testnet USDC transfer](https://tilik-xdr-guard.vercel.app/soroban-demo) under two spending limits, without a wallet.
- **Video Demo & UX Walkthrough (3m 13s):** [Watch on YouTube](https://youtu.be/FmPshlu34DY)
- **Wasit Report Issue:** [wasit-labs/wasit#107](https://github.com/wasit-labs/wasit/issues/107) | **UX Session Notes:** [docs/ux-session.md](docs/ux-session.md)
- **Testnet Payment Checks (`X402-01`..`X402-11`):** **11/11 PASS** (`X402-06` settled `$0.01` USDC on-chain: [Stellar Expert testnet tx](https://stellar.expert/explorer/testnet/tx/341a38194d5c413a00dd1754be4534485179f4d0418f76faca1507bb168bfd26); `X402-11` refused invalid request with zero settlement)
- **Mainnet Read-Only Checks (`X402-01`..`X402-05`):** **5/5 PASS** in [GitHub Actions](https://github.com/mathfha/tilik-xdr-guard/actions) (`Wasit (mainnet, read-only)`)

### Try Live in 5 Seconds (No Clone Needed)

Open https://tilik-xdr-guard.vercel.app in a browser and click **Request HTTP 402 quote**, or probe directly from a terminal:

```sh
curl -i -X POST https://tilik-xdr-guard.vercel.app/audit-xdr \
  -H 'content-type: application/json' -d '{}'
```

You get an HTTP `402 Payment Required` response with the `payment-required` x402 v2 quote (`$0.01` USDC to `GDQU...YJ5I`, `stellar:testnet`, sponsored fees). Free discovery endpoints: [`/agent.json`](https://tilik-xdr-guard.vercel.app/agent.json), [`/openapi.json`](https://tilik-xdr-guard.vercel.app/openapi.json), [`/llms.txt`](https://tilik-xdr-guard.vercel.app/llms.txt), and [`/health`](https://tilik-xdr-guard.vercel.app/health).

---

## Why Static XDR Parsing Is Not Enough

Autonomous AI agents pay APIs and execute Stellar/Soroban transactions without a human clicking a wallet confirmation popup. **Wasit** protects buyers from dishonest sellers by verifying x402 settlement on-chain, while on the **signing side**, an agent still signs external TransactionEnvelope XDRs blindly.

Static XDR parsing alone is easy to fool: a malicious Soroban contract exposing an innocent-looking function like `claim_airdrop()` can secretly invoke `USDC.transfer(victim, attacker, 500_0000000)` or a hidden `clawback` inside WASM. You cannot see that from top-level XDR arguments; you must **simulate the transaction against live Soroban RPC**, decode emitted CAP-67/SEP-41 contract events, and verify counterparty account state on Horizon.

## How Tilik Works

*Tilik* (Indonesian: *"to inspect closely"*, natural counterpart to *Wasit* / *"referee"*) is an **x402 seller** on Stellar (`POST /audit-xdr`, **$0.01 USDC per check**). Instead of forcing every AI agent to maintain Soroban RPC connections, diagnostic event decoders, Horizon lookups, and security heuristics, one `$0.01` x402 call returns a Blowfish-style pre-sign firewall verdict:

```text
AI Agent (buyer) --POST /audit-xdr (xdr + policy)--> Tilik (x402 seller)
                 <--402 ($0.01 USDC, payTo)----------
                 --retry + x402 payment signature---> verify (Facilitator)
                                                      1. Decode classic / FeeBump / Soroban XDR
                                                      2. Live Soroban RPC simulateTransaction()
                                                         -> balance diffs, hidden drains, VM reverts
                                                      3. Live Horizon counterparty lookup
                                                         -> funded?, USDC trustline?, clawback flags
                                                      4. Enforce agent policy on static + simulated ops
                                                      settle on Stellar (only if HTTP 200)
                 <--200 verdict + balanceChanges-----
Agent signs ONLY if recommendation === "safe_to_sign"
```

### Key Capabilities

1. **Live Soroban RPC Simulation (`src/simulate-soroban.mjs`):** Executes Soroban XDRs via `simulateTransaction` on Soroban RPC (override per network with `SOROBAN_RPC_URL_TESTNET` / `SOROBAN_RPC_URL_PUBNET`), decodes CAP-67/SEP-41 `DiagnosticEvent` transfer, mint, burn, clawback, and approve events from known SACs or policy-allowed token contracts (unverified contracts are excluded from amounts and flagged), flags `SIMULATION_REVERTED`, catches single and duplicate-charge `HIDDEN_ASSET_DRAIN` via multiset matching, and reports `latestLedger` + `minResourceFee`. If simulation is unavailable or skipped for a Soroban envelope, the verdict fails closed (`do_not_sign` / `review_required`), never `safe_to_sign`.
2. **Predicted Balance Changes (`balanceChanges[]`):** Per-address asset deltas synthesized from live Soroban VM events and classic operations, including transaction fees, exact rational `manageBuyOffer` math (handling tiny scientific-notation prices such as `1e-8`), path payments, claimable balances, DEX offers, and liquidity-pool operations. When an operation cannot be fully reflected, the report sets `balanceChangesPartial: true` and lists `balanceChangesUnreflected`.
3. **Live Horizon Counterparty Intelligence (`src/horizon-intel.mjs`):** Checks destination, claimant, spender, and `createAccount` targets on Horizon (muxed `M...` normalized to base account; up to 25 accounts, truncation flagged) for existence (`RECIPIENT_UNFUNDED`, `RECIPIENT_ALREADY_EXISTS`), Circle USDC trustline readiness including `changeTrust` in the same tx, issuer authorization and limit headroom, multisig signers, `home_domain`, and `auth_clawback_enabled`. Horizon unavailability is flagged (`HORIZON_UNAVAILABLE`), never silently passed.
4. **Native x402 Payment & Policy Firewall:** Verifies official Circle USDC SAC contract IDs (`CBIEL...DAMA` testnet / `CCW67...MI75` pubnet) and enforces caller policies (`expectedPayTo`, `maxAmountUsdc`, `maxFeeXlm`, `allowedDestinations`, `allowedContracts`, `forbidOps`, `requireMaxTimeSeconds`) across static XDR operations, Soroban auth entries, simulated transfers, and USDC `approve()` allowances. Unknown request or policy fields are rejected with HTTP `400`, and unmodeled operation types fail closed (`UNMODELED_OPERATION`).
5. **Web Workbench & Agent Discovery (`GET /`, `/llms.txt`):** Browsers get a light/dark firewall workbench with a live HTTP `402` challenge prober and API reference; API clients and AI agents requesting `Accept: application/json` (or `GET /agent.json`, `GET /openapi.json`, `GET /llms.txt`) receive machine-readable discovery documents.
6. **Strict X402-11 & Anti-Spam Protections:** Pre-x402 per-IP rate limiting prevents invalid `payment-signature` spam from hitting the upstream Facilitator `/verify` endpoint; invalid XDR/policy payloads return HTTP `400` and failed `requireLiveSimulation: true` calls return HTTP `502` with zero on-chain settlement.

---

## API Reference

| Method & Path | Cost | Purpose |
| --- | --- | --- |
| `GET /` | Free | Interactive Web Workbench (HTML) or Agent Discovery Card (JSON) |
| `GET /agent.json` | Free | Always-JSON agent discovery card |
| `GET /openapi.json` | Free | OpenAPI 3.1.0 spec with `x-payment-info` |
| `GET /llms.txt` | Free | Plain-text discovery summary for LLM and coding agents |
| `GET /health` | Free | Readiness check (`{ ok: true, network }`) |
| `POST /audit-xdr` | `$0.01` USDC (x402) | Live Soroban simulation + Horizon intel + pre-sign firewall for any XDR |

### Request: `POST /audit-xdr`

```json
{
  "xdr": "<base64 Stellar TransactionEnvelope XDR>",
  "targetNetwork": "testnet",
  "simulate": true,
  "requireLiveSimulation": false,
  "policy": {
    "expectedPayTo": "GDQUVW25RTNSHI7XMJQFFQIWZD7NKKUBARUQV375BDCK7VNMAGHWYJ5I",
    "maxAmountUsdc": 0.05,
    "maxFeeXlm": 0.01,
    "allowedContracts": ["CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA"],
    "forbidOps": ["accountMerge", "setOptions"],
    "requireMaxTimeSeconds": 300
  }
}
```

### Built-in Detection Rules

| Code | Severity | Source | Trigger |
| --- | --- | --- | --- |
| `HIDDEN_ASSET_DRAIN` | critical | Soroban VM | Inner contract transfers, burns, or claws back funds (including identical double-charges) from a protected account not matched 1:1 by top-level XDR args |
| `UNMODELED_OPERATION` / `AUTH_INVOCATION_MISMATCH` | critical | Static XDR | Operation type not modeled, or a Soroban auth entry authorizing something other than the top-level invocation |
| `ACCOUNT_MERGE` / `MASTER_WEIGHT_ZERO` | critical | Static XDR | Merges and deletes source account, or sets `masterWeight = 0` (permanent lockout) |
| `SIMULATION_REVERTED` / `SIMULATION_UNAVAILABLE` | high | Soroban RPC | Live simulation failed or RPC unavailable for a Soroban envelope (fails closed) |
| `RECIPIENT_UNFUNDED` / `RECIPIENT_ALREADY_EXISTS` | high | Horizon | Payment target does not exist on-chain, or `createAccount` target already exists (`op_already_exist`) |
| `RECIPIENT_MISSING_USDC_TRUSTLINE` | high | Horizon | Sending USDC to an existing or newly created account lacking a Circle USDC trustline (`op_no_trust`) |
| `NON_OFFICIAL_TOKEN_CONTRACT` | high | Static / VM | Calls `transfer()` on a non-official USDC token contract |
| `SIGNER_MODIFIED` / `THRESHOLD_MODIFIED` | high | Static XDR | Modifies account signers or multisig thresholds |
| `CLAWBACK_OPERATION` / `EXPIRED_TIMEBOUNDS` | high | Static XDR | Performs asset clawback, or `maxTime` is already in the past |
| `TOKEN_APPROVAL_GRANTED` | medium/high | Soroban VM | Emits SEP-41 `approve()` allowance event (also enforced against `policy.maxAmountUsdc`) |
| `COUNTERPARTY_CLAWBACK_ENABLED` | medium | Horizon | Counterparty account has `auth_clawback_enabled` |
| `FOOTPRINT_RESTORE_REQUIRED` | medium | Soroban VM | Archived contract footprint needs restoration (at least `review_required`) |
| `UNBOUNDED_TIMEBOUNDS` / `HIGH_FEE` | medium | Static XDR | No replay expiration or unusually high fee |
| `DEX_OFFER_CANCELLED` | low | Static XDR | Cancels an existing DEX offer (`amount = 0` with `offerId > 0`; allowed cleanly without false `INVALID_AMOUNT`) |

---

## Quick Start

### Install & Run Offline Tests (Zero Network Calls)

```sh
npm ci
npm test
```

Runs 72 offline unit, security regression, and repo-hygiene tests.

### Run Locally (Web Workbench + Live Buyer Agent)

```sh
# Terminal 1: start Tilik on testnet (http://127.0.0.1:4413)
npm start
# Open http://127.0.0.1:4413 in your browser to inspect the workbench

# Terminal 2: run live x402 buyer agent ($0.01 testnet USDC per audit)
printf 'Testnet payer secret: '; read -rs STELLAR_PRIVATE_KEY; echo; export STELLAR_PRIVATE_KEY
node examples/buyer-agent.mjs
unset STELLAR_PRIVATE_KEY
```

### Run Wasit Conformance Checks (`@wasit-dev/cli@0.8.0`)

```sh
# 1. Testnet free read-only (X402-01..05)
npx -y @wasit-dev/cli@0.8.0 run --read-only --start

# 2. Testnet full payment checks (X402-01..11)
printf 'Testnet payer secret: '; read -rs STELLAR_PRIVATE_KEY; echo; export STELLAR_PRIVATE_KEY
npx -y @wasit-dev/cli@0.8.0 run --start 2>&1 | tee ../testnet-run.txt
unset STELLAR_PRIVATE_KEY

# 3. Mainnet free read-only (X402-01..05, no payment or signing)
printf 'OZ mainnet key: '; read -rs OZ_API_KEY; echo; export OZ_API_KEY
X402_NETWORK=stellar:pubnet npm start
# In Terminal 2:
npx -y @wasit-dev/cli@0.8.0 run --read-only --env mainnet 2>&1 | tee ../mainnet-read-only.txt
```

---

## Trust Assumptions & Limits

- Simulation and counterparty results trust the configured Soroban RPC and Horizon providers. Pin a provider you trust via `SOROBAN_RPC_URL_TESTNET` / `SOROBAN_RPC_URL_PUBNET` and `HORIZON_URL_TESTNET` / `HORIZON_URL_PUBNET`.
- Request limits: XDR up to 24,000 base64 characters, JSON body up to 32 KB, pre-x402 per-IP rate limits (`TRUST_PROXY` defaults to `false` locally and `1` behind Vercel/Netlify), and a cap on concurrent live audits.
- `balanceChanges` can be partial; always check `balanceChangesPartial` before acting on it.
- Tilik is a pre-sign check, not a guarantee: only sign on `safe_to_sign`, and treat `review_required` as "do not sign automatically".

## Roadmap (Instawards / SCF Build Award)

- **Freighter Wallet & Browser Extension Snap-in:** Surface Tilik's live Soroban balance-diff card directly inside Stellar wallets.
- **MCP Server (`@tilik/mcp`):** Drop-in Model Context Protocol guard for Claude, Gemini, and autonomous trading/payment agents.
- **SEP-1 `stellar.toml` & Known-Scam Registry:** Cross-check `home_domain` asset issuers and community-reported malicious Soroban contracts.
- **MPP Session Mode:** High-frequency payment channel mode for DeFi agents auditing hundreds of XDRs per minute.

## License

MIT
