# Wasit UX Session Notes: Tilik (`tilik-xdr-guard`)

- **Date:** 2026-12-22 (UTC)
- **Project:** [mathfha/tilik-xdr-guard](https://github.com/mathfha/tilik-xdr-guard) (`POST /audit-xdr`, `$0.01` USDC over x402)
- **Live Service (Stellar Testnet):** https://tilik-xdr-guard.vercel.app
- **Wasit CLI Version:** `@wasit-dev/cli@0.8.0`
- **Wasit Action Commit:** `45e6802ae7856a691fa625a2aa4ba8c8ce7534d1`
- **Video Walkthrough & UX Session Recording:** https://youtu.be/FmPshlu34DY (3m 13s, Unlisted, no secrets shown)
- **Wasit Report Issue:** https://github.com/wasit-labs/wasit/issues/107

---

## 1. Environment & Wallet Setup

- **OS / Runtime:** Linux, Node.js v22, Express 5
- **Receiver Wallet (Freighter, pinned in `wasit.config.json`):** `GDQUVW25RTNSHI7XMJQFFQIWZD7NKKUBARUQV375BDCK7VNMAGHWYJ5I`
  - Added Circle USDC trustline on Stellar testnet (`GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`, confirmed at ledger `6380345`).
- **Dedicated Testnet Payer Account (public key only):** `GAGIJMTJ2PNUSF3QT36YK5ZQQNBQGLFWX64TVANV5DL66OSBP5JYAZAZ`
  - Private keys and OpenZeppelin Channels facilitator API keys were loaded from an env file outside the repository and unset immediately after each run.
- **Offline Test Suite:** `npm test` passes 72/72 tests (including `test/safety.test.mjs` and security regression tests).

---

## 2. Commands Run & Observed Results

### 2.1 Mainnet Read-Only Conformance (Terminal)

Started the seller on `stellar:pubnet` (`PORT=4414`, `OZ_API_KEY` set for mainnet) and ran:

```sh
npx -y @wasit-dev/cli@0.8.0 run --read-only --env mainnet
```

**Result (2026-12-22 08:44 UTC):** `conformant`, **5/5 checks passed (`X402-01` to `X402-05`)**, `X402-06` to `X402-11` skipped by design in read-only mode (`exit 0`).

### 2.2 Testnet Full Payment Conformance (Terminal)

Started the seller on `stellar:testnet` (`PORT=4413`, `OZ_API_KEY` set for testnet) and ran:

```sh
npx -y @wasit-dev/cli@0.8.0 run --tier payment --env testnet
```

**Result (2026-12-22 08:44 UTC):** `conformant`, **11/11 checks passed (`X402-01` to `X402-11`)**, `exit 0`.
- `X402-06`: Settled exactly `100000` base units (`$0.01` USDC) of `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA` to Freighter `GDQU...YJ5I`, verified on-chain ([Stellar Expert testnet tx](https://stellar.expert/explorer/testnet/tx/341a38194d5c413a00dd1754be4534485179f4d0418f76faca1507bb168bfd26)).
- `X402-07` to `X402-10`: Corrupted signature, replay, underpayment (`50000` vs `100000`), and expired authorization were all rejected with HTTP `402`.
- `X402-11`: Invalid request (`{"note": "missing xdr field"}`) was refused with HTTP `400`, and Wasit confirmed on-chain at ledger `6381109` that the authorization expired unused at ledger `6381108` with zero debit from the payer balance.

### 2.3 End-to-End Autonomous Buyer Agent

Ran `node examples/buyer-agent.mjs` against `http://127.0.0.1:4413`:
- Routine 10 XLM payment XDR -> paid `$0.01` USDC via x402 -> returned `safe_to_sign` (`risk=low`, `score=0/100`).
- Malicious `setOptions (masterWeight: 0)` + `accountMerge` XDR -> paid `$0.01` USDC via x402 -> returned `do_not_sign` (`risk=critical`, `score=100/100`) and blocked signing.
- Confirmed `+0.01 USDC` contract settlement entries directly inside Freighter History.

### 2.4 GitHub Actions CI Conformance

- **Pull Request #2** ([PR #2](https://github.com/mathfha/tilik-xdr-guard/pull/2)): `Wasit (testnet)` read-only 5/5 PASS (`X402-01` to `X402-05`); payment checks safely skipped on PR because `WASIT_TESTNET_PAYER` is never exposed on pull requests.
- **Push to `main`** ([Run 51019860102](https://github.com/mathfha/tilik-xdr-guard/actions/runs/51019860102), commit `e114a41`):
  - `Wasit (testnet)` (job `157516848515`): **11/11 PASS** (`X402-01` to `X402-11`).
  - `Wasit (mainnet, read-only)` (job `157516839976`): **5/5 PASS** (`X402-01` to `X402-05`).
  - `Wasit conformance` (job `157517240896`): **PASS**.

---

## 3. What Worked Well

1. **On-chain settlement verification and `X402-11`:** Checking real ledger transfer events instead of trusting HTTP `200`, and waiting for refused-request authorizations to expire unused, enforced clean separation between payment verification, live Soroban RPC simulation, and request validation.
2. **Transparent progress during ledger polling:** The `X402-11` progress message (`reading the chain once a ledger until its authorization expires at ledger ...`) made the ~60 second wait clear instead of looking stuck.
3. **Starter safety guardrails:** `test/safety.test.mjs`, pinned `payTo` single source of truth in `wasit.config.json`, and separate local ports (`4413` testnet / `4414` mainnet) prevented secret leaks and accidental cross-network calls.
4. **PR comments and check runs:** The GitHub Action PR summary table and check-run annotations worked out of the box.

---

## 4. What Was Confusing, Slow, or Missing

1. **First `npx` cold start and `ERESOLVE` warnings:** The first `npx -y @wasit-dev/cli@0.8.0` invocation took ~2 minutes and printed npm `ERESOLVE` peer dependency warnings (`@stellar/mpp@0.7.1` expecting `@stellar/stellar-sdk@^15.1.0` and `mppx@^0.6.29`), which initially looked like a failed install even though the run succeeded.
2. **Circle testnet faucet latency:** `faucet.circle.com` displayed "Tokens sent", yet the testnet USDC balance stayed at `0` for over 10 minutes. Swapping 5 Friendbot XLM for 5 USDC on Stellar testnet SDEX unblocked the run in seconds; noting this fallback in the workshop docs would save builders time.
3. **`test/safety.test.mjs` vs local log files:** Leaving `testnet-run.txt` (which contains the 64-hex `X402-06` transaction hash) in the repository root caused `npm test` to fail until logs were moved outside the repository.
4. **Concurrent payer spend in CI (`no-verdict`):** On an earlier push run (`50817755836`), `X402-01` to `X402-10` passed but `X402-11` returned `no-verdict` because a local `buyer-agent.mjs` run spent `$0.02` from the same testnet payer key while CI was polling the balance. A clearer hint suggesting a dedicated CI payer key would make diagnosis immediate.
5. **Node.js 20 deprecation notice in GitHub Actions:** Pinned action SHAs (`actions/checkout`, `actions/setup-node`, `actions/upload-artifact`) in the starter workflow emitted Node.js 20 deprecation warnings.

---

## 5. Suggestions for Wasit Next

1. First-class `--report-md` / `--report-json` CLI flags so builders can export clean conformance artifacts without `tee` capturing npm peer-dependency warnings.
2. Peer-dependency alignment in `@wasit-dev/cli` with `@stellar/stellar-sdk@16` to eliminate `ERESOLVE` noise.
3. Optional OpenAPI (`x-payment-info`) discovery checks and MPP Session mode conformance support.
