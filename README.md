# Tilik v2 (`tilik-xdr-guard`)

> **Blowfish for Stellar AI Agents — live Soroban VM simulation, predicted balance diffs, Horizon counterparty intelligence, and deterministic pre-sign policy guardrails for $0.01 USDC over x402.**

Built for **Workshop and Build a Mini Agent** (Stellar × Rise In × Wasit Labs) and verified for x402 conformance with [Wasit](https://github.com/wasit-labs/wasit) (`@wasit-dev/cli@0.8.0`).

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

1. **Live Soroban RPC Simulation (`src/simulate-soroban.mjs`):** Executes Soroban XDRs via `simulateTransaction` on official Stellar Soroban RPC, decodes `DiagnosticEvent` SAC `transfer` / `mint` / `burn` / `clawback` / `approve` events, flags `SIMULATION_REVERTED` (preventing wasted fees), flags `HIDDEN_ASSET_DRAIN` (secret inner-contract transfers), and reports `latestLedger` + `minResourceFee`.
2. **Predicted Net Balance Changes (`balanceChanges[]`):** Blowfish-style per-address asset deltas (`-0.0100000 USDC` / `+0.0100000 USDC`) synthesized from live Soroban VM events and classic operations.
3. **Live Horizon Counterparty Intelligence (`src/horizon-intel.mjs`):** Checks every destination `G...` account on Horizon for existence (`RECIPIENT_UNFUNDED`), Circle USDC trustline readiness (`RECIPIENT_MISSING_USDC_TRUSTLINE` — prevents `op_no_trust`), multisig signers, `home_domain`, and `auth_clawback_enabled`.
4. **Native x402 Payment & Policy Firewall:** Verifies official Circle USDC SAC contract IDs (`CBIEL...DAMA` testnet / `CCW67...MI75` pubnet) and enforces caller-supplied policies (`expectedPayTo`, `maxAmountUsdc`, `maxFeeXlm`, `allowedDestinations`, `allowedContracts`, `forbidOps`, `requireMaxTimeSeconds`) against **both** static XDR operations and live simulated transfers.
5. **Interactive Web Playground (`GET /`):** Browsers get an interactive Blowfish-style dark security console with 4 one-click live testnet scenarios plus a live HTTP `402` challenge prober; API clients / AI agents requesting `Accept: application/json` (or `GET /agent.json`, `GET /openapi.json`) receive machine-readable discovery documents.
6. **Strict X402-11 Compliance:** Invalid XDRs or policies return HTTP `400`, and failed `requireLiveSimulation: true` calls return HTTP `502` — `@x402/express` never settles any response `>= 400`.

---

## API Reference

| Method & Path | Cost | Purpose |
| --- | --- | --- |
| `GET /` | Free | Interactive Web Playground (HTML) or Agent Discovery Card (JSON) |
| `GET /agent.json` | Free | Always-JSON agent discovery card |
| `GET /health` | Free | Readiness check (`{ ok: true, network }`) |
| `GET /openapi.json` | Free | OpenAPI 3.1.0 spec with `x-payment-info` |
| `POST /demo/audit-xdr` | Free (presets only) | Runs 4 built-in playground scenarios (never accepts arbitrary XDRs) |
| `POST /audit-xdr` | `$0.01` USDC (x402) | Live Soroban simulation + Horizon intel + pre-sign firewall for any XDR |

### Request: `POST /audit-xdr`

```json
{
  "xdr": "<base64 Stellar TransactionEnvelope XDR>",
  "targetNetwork": "testnet",
  "simulate": true,
  "requireLiveSimulation": false,
  "policy": {
    "expectedPayTo": "GD22JNF74I5CBUHMIBGCBPEXT7F2PBBOGO2TBXIKRECONCX23ZIOXLSI",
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
| `HIDDEN_ASSET_DRAIN` | critical | Soroban VM | Inner contract transfers/burns funds from source not visible in top-level XDR args |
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
| `FOOTPRINT_RESTORE_REQUIRED` | medium | Soroban VM | Archived contract footprint needs restoration |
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

## Roadmap (Instawards / SCF Build Award)

- **Varial Wallet & Browser Extension Snap-in:** Surface Tilik's live Soroban balance-diff card directly inside Stellar wallets.
- **MCP Server (`@tilik/mcp`):** Drop-in Model Context Protocol guard for Claude, Gemini, and autonomous trading/payment agents.
- **SEP-1 `stellar.toml` & Known-Scam Registry:** Cross-check `home_domain` asset issuers and community-reported malicious Soroban contracts.
- **MPP Session Mode:** High-frequency payment channel mode for DeFi agents auditing hundreds of XDRs per minute.

## License

MIT
