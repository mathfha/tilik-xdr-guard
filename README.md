# Tilik v2 (`tilik-xdr-guard`)

> **Blowfish for Stellar AI Agents — live Soroban VM simulation, predicted balance diffs, Horizon counterparty intelligence, and deterministic pre-sign policy guardrails for $0.01 USDC over x402.**

Built for **Workshop and Build a Mini Agent** (Stellar × Rise In × Wasit Labs) and verified for x402 conformance with [Wasit](https://github.com/wasit-labs/wasit) (`@wasit-dev/cli@0.8.0`).

### Demo & Verified Conformance Proof

- **Video Demo & UX Walkthrough (3m 13s):** [Watch on YouTube](https://youtu.be/FmPshlu34DY)
- **Wasit Report Issue:** [wasit-labs/wasit#107](https://github.com/wasit-labs/wasit/issues/107) · **UX Session Notes:** [docs/ux-session.md](docs/ux-session.md)
- **Testnet Payment Checks (`X402-01`..`X402-11`):** **11/11 PASS** — `X402-06` settled `$0.01` USDC on-chain ([Stellar Expert testnet tx](https://stellar.expert/explorer/testnet/tx/341a38194d5c413a00dd1754be4534485179f4d0418f76faca1507bb168bfd26))
- **Mainnet Read-Only Checks (`X402-01`..`X402-05`):** **5/5 PASS** in [GitHub Actions](https://github.com/mathfha/tilik-xdr-guard/actions) (`Wasit (mainnet, read-only)`)

---

## Why Static XDR Parsing Is Not Enough

Autonomous AI agents pay APIs and execute Stellar/Soroban transactions without a human clicking a wallet confirmation popup. **Wasit** protects buyers from dishonest sellers by verifying x402 settlement on-chain — but on the **signing side**, an agent still signs external TransactionEnvelope XDRs blindly.

Static XDR parsing alone is easy to fool: a malicious Soroban contract exposing an innocent-looking function like `claim_airdrop()` can secretly invoke `USDC.transfer(victim, attacker, 500_0000000)` inside WASM. You cannot see that from top-level XDR arguments — you must **simulate the transaction against live Soroban RPC**, decode emitted SAC contract events, and verify counterparty account state on Horizon.

## Solution: Tilik v2

*Tilik* (Indonesian: *"to inspect closely"*, natural counterpart to *Wasit* / *"referee"*) is an **x402 seller** on Stellar (`POST /audit-xdr`, **$0.01 USDC per check**). Instead of forcing every AI agent to maintain Soroban RPC connections, diagnostic event decoders, Horizon lookups, and security heuristics, one `$0.01` x402 call returns a complete Blowfish-style pre-sign firewall verdict:

```
AI Agent (buyer) ──POST /audit-xdr (xdr + policy)──► Tilik v2 (x402 seller)
                 ◄──402 ($0.01 USDC, payTo)──────────
                 ──retry + x402 payment signature───► verify (Facilitator)
                                                      1. Decode classic / FeeBump / Soroban XDR
                                                      2. Live Soroban RPC simulateTransaction()
                                                         → balance diffs, hidden drains, VM reverts
                                                      3. Live Horizon counterparty lookup
                                                         → funded?, USDC trustline?, clawback flags
                                                      4. Enforce agent policy on static + simulated transfers
                                                      settle on Stellar (only if HTTP 200)
                 ◄──200 verdict + balanceChanges─────
Agent signs ONLY if recommendation === "safe_to_sign"
```

### Key Capabilities

1. **Live Soroban RPC Simulation (`src/simulate-soroban.mjs`):** Executes Soroban XDRs via `simulateTransaction` on Soroban RPC (testnet: Stellar Foundation endpoint; pubnet: a third-party provider by default, override per network with `SOROBAN_RPC_URL_TESTNET` / `SOROBAN_RPC_URL_PUBNET`), decodes `DiagnosticEvent` transfer / mint / burn / clawback / approve events from known SACs or policy-allowed token contracts (other contracts' events are reported as unverified and excluded from amounts), flags `SIMULATION_REVERTED`, flags `HIDDEN_ASSET_DRAIN` (secret inner-contract transfers out of the transaction, operation, or fee source accounts), and reports `latestLedger` + `minResourceFee`. If simulation is unavailable or skipped for a Soroban envelope, the verdict fails closed (`do_not_sign` / `review_required`), never `safe_to_sign`.
2. **Predicted Balance Changes (`balanceChanges[]`):** Blowfish-style per-address asset deltas synthesized from live Soroban VM events and classic operations, including the transaction fee, path payments (worst-case send amount), claimable balances, offers, and liquidity-pool operations. When an operation cannot be fully reflected (account merge balance, pool asset composition, claim amounts, unverified events), the report sets `balanceChangesPartial: true` and lists `balanceChangesUnreflected`.
3. **Live Horizon Counterparty Intelligence (`src/horizon-intel.mjs`):** Checks destination, claimant, spender, and clawback-target accounts on Horizon (muxed `M...` normalized to the base account; up to 25 accounts, truncation is flagged, never silent) for existence (`RECIPIENT_UNFUNDED`), Circle USDC trustline readiness including issuer authorization and limit headroom, multisig signers, `home_domain`, and `auth_clawback_enabled`. Horizon unavailability is a finding, not a silent pass.
4. **Native x402 Payment & Policy Firewall:** Verifies official Circle USDC SAC contract IDs (`CBIEL...DAMA` testnet / `CCW67...MI75` pubnet) and enforces caller-supplied policies (`expectedPayTo`, `maxAmountUsdc`, `maxFeeXlm`, `allowedDestinations`, `allowedContracts`, `forbidOps`, `requireMaxTimeSeconds`) against static XDR operations (including claimable balances, DEX offers, path-payment worst-case amounts, and Soroban auth entries), and live simulated transfers. Unknown request or policy fields are rejected with HTTP `400` instead of being silently ignored, and operation types Tilik does not model fail closed (`UNMODELED_OPERATION`). The verdict is only valid for the `targetNetwork` it was computed on.
5. **Web Workbench & Discovery (`GET /`):** Browsers get a clean light/dark firewall overview with an HTTP `402` challenge prober and API schema; API clients / AI agents requesting `Accept: application/json` (or `GET /agent.json`, `GET /openapi.json`, `GET /llms.txt`) receive machine-readable discovery documents.
6. **Strict X402-11 Compliance:** Invalid XDRs or policies return HTTP `400`, and failed `requireLiveSimulation: true` calls return HTTP `502` — `@x402/express` never settles any response `>= 400`.

---

## API Reference

| Method & Path | Cost | Purpose |
| --- | --- | --- |
| `GET /` | Free | Interactive Web Playground (HTML) or Agent Discovery Card (JSON) |
| `GET /agent.json` | Free | Always-JSON agent discovery card |
| `GET /health` | Free | Readiness check (`{ ok: true, network }`) |
| `GET /openapi.json` | Free | OpenAPI 3.1.0 spec with `x-payment-info` |
| `GET /llms.txt` | Free | Plain-text discovery summary for LLM and coding agents |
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
| `HIDDEN_ASSET_DRAIN` | critical | Soroban VM | Inner contract transfers/burns funds from a protected account (tx/operation/fee source) not visible in top-level XDR args |
| `UNMODELED_OPERATION` / `AUTH_INVOCATION_MISMATCH` | critical | Static XDR | Operation type not modeled, or a Soroban auth entry authorizing something other than the top-level invocation |
| `SIMULATION_UNAVAILABLE` | high | Soroban RPC | Live simulation failed for a Soroban envelope; verdict fails closed |
| `ACCOUNT_MERGE` | critical | Static XDR | Merges and deletes source account |
| `MASTER_WEIGHT_ZERO` | critical | Static XDR | Sets `masterWeight = 0` (permanent lockout) |
| `SIMULATION_REVERTED` | high | Soroban VM | `simulateTransaction` failed — transaction will revert on-chain |
| `RECIPIENT_UNFUNDED` | high | Horizon | Destination account does not exist on-chain |
| `RECIPIENT_MISSING_USDC_TRUSTLINE` | high | Horizon | Sending USDC to an account without Circle USDC trustline (`op_no_trust`) |
| `NON_OFFICIAL_TOKEN_CONTRACT` | high | Static / VM | Calls `transfer()` on a non-official USDC token contract |
| `SIGNER_MODIFIED` / `THRESHOLD_MODIFIED` | high | Static XDR | Modifies account signers or multisig thresholds |
| `CLAWBACK_OPERATION` | high | Static XDR | Performs asset clawback |
| `EXPIRED_TIMEBOUNDS` | high | Static XDR | `maxTime` is already in the past |
| `TOKEN_APPROVAL_GRANTED` | medium/high | Soroban VM | Emits SEP-41 `approve()` allowance event |
| `COUNTERPARTY_CLAWBACK_ENABLED` | medium | Horizon | Counterparty account has `auth_clawback_enabled` |
| `FOOTPRINT_RESTORE_REQUIRED` | medium | Soroban VM | Archived contract footprint needs restoration (at least `review_required`) |
| `UNBOUNDED_TIMEBOUNDS` / `HIGH_FEE` | medium | Static XDR | No replay expiration or unusually high fee |

---

## Quick Start

### Install & Run Offline Tests (Zero Network Calls)

```sh
npm ci
npm test
```

### Run Locally (Web Playground + Live Buyer Agent)

```sh
# Terminal 1: start Tilik v2 on testnet (http://127.0.0.1:4413)
npm start
# Open http://127.0.0.1:4413 in your browser to use the interactive firewall playground!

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
npx -y @wasit-dev/cli@0.8.0 run --start 2>&1 | tee testnet-run.txt
unset STELLAR_PRIVATE_KEY

# 3. Mainnet free read-only (X402-01..05, no payment or signing)
printf 'OZ mainnet key: '; read -rs OZ_API_KEY; echo; export OZ_API_KEY
X402_NETWORK=stellar:pubnet npm start
# In Terminal 2:
npx -y @wasit-dev/cli@0.8.0 run --read-only --env mainnet 2>&1 | tee mainnet-read-only.txt
```

---

## Trust Assumptions & Limits

- Simulation and counterparty results trust the configured Soroban RPC and Horizon providers. A compromised provider can lie; run your own or pin a provider you trust (`SOROBAN_RPC_URL_TESTNET` / `SOROBAN_RPC_URL_PUBNET`, `HORIZON_URL_TESTNET` / `HORIZON_URL_PUBNET`).
- Request limits: XDR up to 24,000 base64 characters, JSON body up to 32 KB, per-IP rate limits, and a cap on concurrent live audits.
- `balanceChanges` can be partial; always check `balanceChangesPartial` before acting on it.
- Tilik is a pre-sign check, not a guarantee: only sign on `safe_to_sign`, and treat `review_required` as "do not sign automatically".

## Roadmap (Instawards / SCF Build Award)

- **Freighter Wallet & Browser Extension Snap-in:** Surface Tilik's live Soroban balance-diff card directly inside Stellar wallets.
- **MCP Server (`@tilik/mcp`):** Drop-in Model Context Protocol guard for Claude, Gemini, and autonomous trading/payment agents.
- **SEP-1 `stellar.toml` & Known-Scam Registry:** Cross-check `home_domain` asset issuers and community-reported malicious Soroban contracts.
- **MPP Session Mode:** High-frequency payment channel mode for DeFi agents auditing hundreds of XDRs per minute.

## License

MIT
