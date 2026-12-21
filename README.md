# Tilik (`tilik-xdr-guard`)

> **The pre-sign firewall for AI agents on Stellar. $0.01 USDC per check, paid over x402.**

Built for **Workshop and Build a Mini Agent** (Stellar × Rise In × Wasit Labs) and verified for x402 conformance with [Wasit](https://github.com/wasit-labs/wasit) (`@wasit-dev/cli@0.8.0`).

---

## Problem

Autonomous AI agents pay for APIs and execute on-chain actions on Stellar using x402 without a human clicking a wallet confirmation screen. While **Wasit** tests whether a seller honestly honors x402 settlement on-chain, the **buyer agent side** remains exposed: an agent that blindly signs an external Stellar TransactionEnvelope XDR can be tricked into:

- Draining and deleting its account (`accountMerge`)
- Locking itself out (`setOptions` with `masterWeight = 0` or rogue signers)
- Paying the wrong recipient, an inflated amount, or an unverified fake token contract instead of official Circle USDC
- Signing an unbounded transaction (`maxTime = 0`) that can be replayed later

## Solution: Tilik

*Tilik* (Indonesian: *"to inspect closely"*, natural counterpart to *Wasit* / *"referee"*) is an **x402 seller** on Stellar that runs a 100% local, zero-upstream-dependency pre-sign XDR security firewall for **$0.01 USDC per call**.

```
AI Agent (buyer) ──POST /audit-xdr (xdr + policy)──► Tilik (x402 seller)
                 ◄──402 ($0.01 USDC, payTo)──────────
                 ──retry + x402 payment signature───► verify (Facilitator)
                                                      decode XDR + rules + policy (local)
                                                      settle on Stellar (only if HTTP 200)
                 ◄──200 verdict + findings───────────
Agent signs ONLY if recommendation === "safe_to_sign"
```

### Core Capabilities

1. **Full Envelope Decoding:** Supports standard `Transaction`, `FeeBumpTransaction`, and Soroban `invokeHostFunction` envelopes locally via `@stellar/stellar-sdk` (no third-party API keys or licensing issues).
2. **Native x402 Payment Inspection:** Decodes SEP-41 / SAC `transfer(from, to, amount)` calls and verifies whether the contract is the **official Circle USDC SAC** (`CBIEL...DAMA` on testnet, `CCW67...MI75` on pubnet).
3. **Deterministic Agent Policy Guardrails:** Callers can pass an optional `policy` object (`expectedPayTo`, `maxAmountUsdc`, `maxFeeXlm`, `allowedDestinations`, `allowedContracts`, `forbidOps`, `requireMaxTimeSeconds`). Any breach returns `do_not_sign`.
4. **LLM-Ready Output:** Returns structured `findings`, `policyViolations`, `riskScore` (`0–100`), `riskLevel`, `recommendation` (`safe_to_sign | review_required | do_not_sign`), and a plain-English `explanation`.
5. **Strict X402-11 Compliance:** Invalid XDRs or malformed `policy` objects return HTTP `400` **after** payment verification so `@x402/express` never settles failed requests.
6. **Agent Discovery:** Free `GET /` service card and `GET /openapi.json` (OpenAPI 3.1 with `x-payment-info`).

---

## API Reference

| Method & Path | Cost | Purpose |
| --- | --- | --- |
| `GET /` | Free | Machine-readable agent discovery card |
| `GET /health` | Free | Readiness check (`{ ok: true, network }`) |
| `GET /openapi.json` | Free | OpenAPI 3.1.0 spec with `x-payment-info` |
| `POST /audit-xdr` | `$0.01` USDC (x402) | Decode & security-audit a Stellar XDR |

### Request: `POST /audit-xdr`

```json
{
  "xdr": "<base64 Stellar TransactionEnvelope XDR>",
  "targetNetwork": "testnet",
  "policy": {
    "expectedPayTo": "GBDEVU63Y6NTHJQQZIKVTC23NWLQVP3WJ2RI2OTSJTNYOIGICST6DUXR",
    "maxAmountUsdc": 0.05,
    "maxFeeXlm": 0.01,
    "allowedContracts": ["CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA"],
    "forbidOps": ["accountMerge", "setOptions"],
    "requireMaxTimeSeconds": 300
  }
}
```

`targetNetwork` and `policy` are optional.

### Response (`200 OK`, settled once)

```json
{
  "service": "tilik-xdr-guard",
  "targetNetwork": "stellar:testnet",
  "envelopeType": "transaction",
  "txHash": "<hex>",
  "source": "G...",
  "sequence": "101",
  "feeStroops": 1000,
  "feeXlm": "0.0001000",
  "memo": { "type": "text", "value": "x402-guard" },
  "timeBounds": { "minTime": "0", "maxTime": "1893456000", "isUnbounded": false, "isExpired": false },
  "signaturesCount": 0,
  "operationsCount": 1,
  "operations": [{ "index": 0, "type": "payment", "summary": "Send 10.0000000 XLM to G..." }],
  "x402Payment": null,
  "findings": [],
  "policyViolations": [],
  "riskScore": 0,
  "riskLevel": "low",
  "recommendation": "safe_to_sign",
  "explanation": "Safe to sign (low, score 0/100): 1 operation(s) (payment) with fee 0.0001000 XLM. No security findings or policy violations detected.",
  "network": "stellar:testnet"
}
```

### Built-in Risk Rules

| Code | Severity | Trigger |
| --- | --- | --- |
| `ACCOUNT_MERGE` | critical | Account merge drains and deletes source account |
| `MASTER_WEIGHT_ZERO` | critical | `setOptions` sets `masterWeight = 0` (lockout) |
| `SIGNER_MODIFIED` | high | `setOptions` adds, removes, or alters a signer |
| `THRESHOLD_MODIFIED` | high | `setOptions` alters signature thresholds |
| `CLAWBACK_OPERATION` | high | `clawback` or `clawbackClaimableBalance` |
| `NON_OFFICIAL_TOKEN_CONTRACT` | high | Soroban `transfer()` on a non-official USDC contract |
| `EXPIRED_TIMEBOUNDS` | high | `maxTime` is already in the past |
| `TRUSTLINE_FLAGS_MODIFIED` | medium | `setTrustLineFlags` alters authorization flags |
| `SOROBAN_CONTRACT_CALL` | medium | General Soroban `invokeHostFunction` call |
| `UNBOUNDED_TIMEBOUNDS` | medium | `maxTime = 0` (no replay expiration) |
| `HIGH_FEE` | medium | Fee > 1 XLM total or > 0.1 XLM per operation |
| `UNLIMITED_TRUSTLINE` | low | `changeTrust` with max limit (`922337203685.4775807`) |
| `PAYMENT_WITHOUT_MEMO` | low | Payment operation without a memo |
| `BATCH_TRANSACTION` | low | More than 3 operations bundled in one envelope |

---

## Quick Start

### Prerequisites

- Node.js 22+
- Testnet payer & receiver accounts (XLM + USDC trustline; payer funded with testnet USDC from `faucet.circle.com`)
- OpenZeppelin Channels API key (`https://channels.openzeppelin.com/gen` for mainnet)

### Install and Run Offline Tests

```sh
npm ci
npm test
```

### Run Seller Locally + Example Buyer Agent

```sh
# Terminal 1: start Tilik on testnet (http://127.0.0.1:4413)
npm start

# Terminal 2: test 402 discovery (dry run, no payment)
node examples/buyer-agent.mjs --dry-run

# Or run live x402 testnet payment ($0.01 testnet USDC per audit)
printf 'Testnet payer secret: '; read -rs STELLAR_PRIVATE_KEY; echo; export STELLAR_PRIVATE_KEY
node examples/buyer-agent.mjs
unset STELLAR_PRIVATE_KEY
```

### Run Wasit Conformance Checks (`@wasit-dev/cli@0.8.0`)

**1. Testnet free read-only checks (`X402-01`–`X402-05`):**

```sh
npx -y @wasit-dev/cli@0.8.0 run --read-only --start
```

**2. Testnet full payment checks (`X402-01`–`X402-11`):**

```sh
printf 'Testnet payer secret: '; read -rs STELLAR_PRIVATE_KEY; echo; export STELLAR_PRIVATE_KEY
npx -y @wasit-dev/cli@0.8.0 run --start 2>&1 | tee testnet-run.txt
unset STELLAR_PRIVATE_KEY
```

**3. Mainnet free read-only checks (`X402-01`–`X402-05`, no payment or signing):**

```sh
# Terminal 1
printf 'OZ mainnet key: '; read -rs OZ_API_KEY; echo; export OZ_API_KEY
X402_NETWORK=stellar:pubnet npm start

# Terminal 2
npx -y @wasit-dev/cli@0.8.0 run --read-only --env mainnet 2>&1 | tee mainnet-read-only.txt
```

---

## Roadmap (Post-Hackathon / Instawards)

- **Soroban Auth Entry & Simulation Inspector:** Parse `SorobanAuthorizationEntry` trees and simulate state diffs via Soroban RPC.
- **MCP Tool Package (`@tilik/mcp`):** Drop-in Model Context Protocol server so Claude, Gemini, and autonomous agent frameworks guard every Stellar signature in one line.
- **MPP Session Mode:** High-frequency off-chain payment channel mode for trading and DeFi agents auditing hundreds of XDRs per minute.

## License

MIT
