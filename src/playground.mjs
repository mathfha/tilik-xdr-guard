// Self-contained Blowfish-style interactive Web Playground for Tilik v2 (served on GET / for browsers).
// Uses zero external build steps or extra npm dependencies so `npm ci --ignore-scripts` stays pristine.
import { DEMO_PRESETS } from "./demo-presets.mjs";

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function renderPlaygroundHtml({ network, payTo, price, route }) {
  const presetsJson = JSON.stringify(DEMO_PRESETS).replace(/</g, "\\u003c");
  const safeNet = escapeHtml(network);
  const safePayTo = escapeHtml(payTo);
  const safePrice = escapeHtml(price);
  const safeRoute = escapeHtml(route);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Tilik — Pre-Sign Soroban &amp; XDR Firewall for AI Agents on Stellar</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=Instrument+Serif:ital@0;1&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <style>
    :root {
      --bg: #080a0d;
      --bg-grid: rgba(148, 163, 184, 0.055);
      --panel: #0f1318;
      --panel-2: #141a22;
      --border: #202834;
      --border-strong: #2e394a;
      --ink: #f4f5f0;
      --ink-dim: #9aa4b4;
      --ink-faint: #647084;
      --safe: #10b981;
      --safe-bg: rgba(16, 185, 129, 0.11);
      --warn: #f59e0b;
      --warn-bg: rgba(245, 158, 11, 0.11);
      --danger: #ef4444;
      --danger-bg: rgba(239, 68, 68, 0.12);
      --gold: #eab308;
      --mono: "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
      --sans: "Plus Jakarta Sans", system-ui, -apple-system, sans-serif;
      --serif: "Instrument Serif", Georgia, serif;
    }

    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background-color: var(--bg);
      background-image:
        radial-gradient(circle at 12% 0%, rgba(234, 179, 8, 0.07), transparent 40%),
        radial-gradient(circle at 88% 12%, rgba(16, 185, 129, 0.06), transparent 42%),
        linear-gradient(var(--bg-grid) 1px, transparent 1px),
        linear-gradient(90deg, var(--bg-grid) 1px, transparent 1px);
      background-size: 100% 100%, 100% 100%, 36px 36px, 36px 36px;
      color: var(--ink);
      font-family: var(--sans);
      min-height: 100vh;
      -webkit-font-smoothing: antialiased;
    }

    a { color: inherit; text-decoration: none; }

    .shell {
      max-width: 1240px;
      margin: 0 auto;
      padding: 20px 24px 64px;
    }

    /* Top utility bar */
    .topbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding-bottom: 18px;
      border-bottom: 1px solid var(--border);
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .brand-mark {
      width: 34px;
      height: 34px;
      border: 1px solid var(--gold);
      display: grid;
      place-items: center;
      font-family: var(--mono);
      font-weight: 600;
      font-size: 14px;
      color: var(--gold);
      background: rgba(234, 179, 8, 0.08);
    }
    .brand-name {
      font-family: var(--serif);
      font-size: 28px;
      line-height: 1;
      letter-spacing: 0.01em;
    }
    .brand-sub {
      font-family: var(--mono);
      font-size: 11px;
      color: var(--ink-dim);
      text-transform: uppercase;
      letter-spacing: 0.08em;
    }
    .pills {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      font-family: var(--mono);
      font-size: 11px;
    }
    .pill {
      padding: 5px 10px;
      border: 1px solid var(--border-strong);
      background: var(--panel);
      color: var(--ink-dim);
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .pill.live { border-color: rgba(16, 185, 129, 0.45); color: #6ee7b7; }
    .pill.gold { border-color: rgba(234, 179, 8, 0.45); color: #fde047; }
    .pill:hover.link { border-color: var(--ink-dim); color: var(--ink); }
    .dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: var(--safe);
      box-shadow: 0 0 8px var(--safe);
    }

    /* Editorial hero */
    .hero {
      padding: 28px 0 24px;
      display: grid;
      grid-template-columns: 1.4fr 1fr;
      gap: 24px;
      align-items: end;
      border-bottom: 1px solid var(--border);
    }
    .hero h1 {
      margin: 0 0 10px;
      font-family: var(--serif);
      font-size: clamp(34px, 4.4vw, 52px);
      font-weight: 400;
      line-height: 1.03;
      letter-spacing: -0.01em;
    }
    .hero h1 em {
      color: var(--gold);
      font-style: italic;
    }
    .hero p {
      margin: 0;
      color: var(--ink-dim);
      font-size: 15px;
      line-height: 1.6;
      max-width: 620px;
    }
    .hero-meta {
      background: var(--panel);
      border: 1px solid var(--border);
      padding: 14px 16px;
      font-family: var(--mono);
      font-size: 12px;
      display: grid;
      gap: 7px;
    }
    .meta-row {
      display: flex;
      justify-content: space-between;
      gap: 10px;
    }
    .meta-k { color: var(--ink-faint); }
    .meta-v { color: var(--ink); text-align: right; word-break: break-all; }

    /* Main Asymmetric Command Deck */
    .deck {
      margin-top: 24px;
      display: grid;
      grid-template-columns: 400px 1fr;
      gap: 20px;
      align-items: start;
    }

    .panel {
      background: var(--panel);
      border: 1px solid var(--border);
    }
    .panel-head {
      padding: 12px 16px;
      border-bottom: 1px solid var(--border);
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-family: var(--mono);
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: var(--ink-dim);
    }
    .panel-body { padding: 16px; }

    /* Scenario cards */
    .scenarios { display: grid; gap: 10px; }
    .scenario-btn {
      width: 100%;
      text-align: left;
      background: var(--panel-2);
      border: 1px solid var(--border);
      color: var(--ink);
      padding: 12px 14px;
      cursor: pointer;
      transition: border-color 140ms ease, transform 140ms ease, background 140ms ease;
      font-family: var(--sans);
    }
    .scenario-btn:hover { border-color: var(--border-strong); transform: translateY(-1px); }
    .scenario-btn.active { border-color: var(--gold); background: rgba(234, 179, 8, 0.06); }
    .sc-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      margin-bottom: 5px;
    }
    .sc-title { font-weight: 600; font-size: 13.5px; }
    .sc-summary { font-size: 12px; color: var(--ink-dim); line-height: 1.45; }

    .tag {
      font-family: var(--mono);
      font-size: 10px;
      font-weight: 600;
      padding: 2px 7px;
      letter-spacing: 0.06em;
      border: 1px solid transparent;
    }
    .tag.SAFE { color: var(--safe); background: var(--safe-bg); border-color: rgba(16, 185, 129, 0.35); }
    .tag.REVERT, .tag.BLOCKED, .tag.CRITICAL { color: #fca5a5; background: var(--danger-bg); border-color: rgba(239, 68, 68, 0.35); }

    /* Custom x402 Probe */
    .probe {
      margin-top: 16px;
      border-top: 1px solid var(--border);
      padding-top: 14px;
    }
    .probe label {
      display: block;
      font-family: var(--mono);
      font-size: 11px;
      color: var(--ink-dim);
      margin-bottom: 6px;
      text-transform: uppercase;
      letter-spacing: 0.06em;
    }
    .probe textarea {
      width: 100%;
      min-height: 68px;
      background: #080a0d;
      border: 1px solid var(--border);
      color: var(--ink);
      font-family: var(--mono);
      font-size: 11px;
      padding: 8px 10px;
      resize: vertical;
    }
    .btn-primary {
      margin-top: 8px;
      width: 100%;
      background: var(--gold);
      color: #0b0d10;
      border: none;
      padding: 10px 14px;
      font-family: var(--mono);
      font-weight: 600;
      font-size: 12px;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      cursor: pointer;
    }
    .btn-primary:hover { filter: brightness(1.06); }
    .probe-out {
      margin-top: 10px;
      background: #080a0d;
      border: 1px solid var(--border);
      padding: 10px;
      font-family: var(--mono);
      font-size: 11px;
      color: #fde047;
      white-space: pre-wrap;
      word-break: break-all;
      display: none;
    }

    /* Right Panel: Blowfish Verdict Console */
    .tabs { display: flex; gap: 6px; }
    .tab-btn {
      background: transparent;
      border: 1px solid var(--border);
      color: var(--ink-dim);
      font-family: var(--mono);
      font-size: 11px;
      padding: 4px 10px;
      cursor: pointer;
    }
    .tab-btn.active { border-color: var(--gold); color: var(--gold); }

    .verdict-banner {
      padding: 18px 20px;
      border: 1px solid var(--border);
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 16px;
      margin-bottom: 16px;
    }
    .verdict-banner.safe_to_sign { background: var(--safe-bg); border-color: rgba(16, 185, 129, 0.45); }
    .verdict-banner.review_required { background: var(--warn-bg); border-color: rgba(245, 158, 11, 0.45); }
    .verdict-banner.do_not_sign { background: var(--danger-bg); border-color: rgba(239, 68, 68, 0.5); }
    .verdict-label {
      font-family: var(--mono);
      font-size: 11px;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      color: var(--ink-dim);
    }
    .verdict-stamp {
      font-family: var(--mono);
      font-size: 24px;
      font-weight: 600;
      margin: 4px 0 6px;
    }
    .verdict-banner.safe_to_sign .verdict-stamp { color: #34d399; }
    .verdict-banner.review_required .verdict-stamp { color: #fbbf24; }
    .verdict-banner.do_not_sign .verdict-stamp { color: #f87171; }
    .verdict-exp { font-size: 13px; color: var(--ink); line-height: 1.5; max-width: 600px; }

    .score-box {
      text-align: right;
      min-width: 96px;
      font-family: var(--mono);
    }
    .score-num { font-size: 32px; font-weight: 600; line-height: 1; }
    .score-sub { font-size: 11px; color: var(--ink-dim); margin-top: 4px; text-transform: uppercase; }

    .section-title {
      font-family: var(--mono);
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: var(--ink-faint);
      margin: 18px 0 8px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    /* Balance Diff Table */
    .diff-list { display: grid; gap: 8px; }
    .diff-row {
      background: var(--panel-2);
      border: 1px solid var(--border);
      padding: 10px 14px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      font-family: var(--mono);
      font-size: 12.5px;
    }
    .diff-addr { color: var(--ink-dim); font-size: 11.5px; }
    .diff-val { font-weight: 600; font-size: 14px; }
    .diff-val.out { color: #f87171; }
    .diff-val.in { color: #34d399; }

    /* Telemetry Grid */
    .telemetry {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 8px;
    }
    .stat {
      background: var(--panel-2);
      border: 1px solid var(--border);
      padding: 10px 12px;
      font-family: var(--mono);
    }
    .stat-k { font-size: 10px; color: var(--ink-faint); text-transform: uppercase; }
    .stat-v { font-size: 13px; color: var(--ink); margin-top: 4px; word-break: break-word; }

    /* Findings & Counterparties */
    .card-list { display: grid; gap: 8px; }
    .finding {
      background: var(--panel-2);
      border-left: 3px solid var(--border-strong);
      border-top: 1px solid var(--border);
      border-right: 1px solid var(--border);
      border-bottom: 1px solid var(--border);
      padding: 10px 12px;
      font-size: 12.5px;
    }
    .finding.critical { border-left-color: var(--danger); }
    .finding.high { border-left-color: #fb7185; }
    .finding.medium { border-left-color: var(--warn); }
    .finding.low { border-left-color: #60a5fa; }
    .finding-head {
      display: flex;
      justify-content: space-between;
      font-family: var(--mono);
      font-size: 11px;
      margin-bottom: 4px;
    }
    .finding-msg { color: var(--ink-dim); line-height: 1.45; }

    .revert-box {
      margin-top: 8px;
      background: var(--danger-bg);
      border: 1px solid rgba(239, 68, 68, 0.4);
      padding: 10px 12px;
      font-family: var(--mono);
      font-size: 11.5px;
      color: #fecaca;
      word-break: break-word;
    }

    .raw-json {
      background: #080a0d;
      border: 1px solid var(--border);
      padding: 14px;
      font-family: var(--mono);
      font-size: 11.5px;
      color: #cbd5e1;
      overflow-x: auto;
      max-height: 540px;
      margin: 0;
      display: none;
    }

    .loading {
      padding: 40px 20px;
      text-align: center;
      font-family: var(--mono);
      font-size: 12px;
      color: var(--ink-dim);
    }

    @media (max-width: 960px) {
      .hero, .deck { grid-template-columns: 1fr; }
      .telemetry { grid-template-columns: repeat(2, 1fr); }
    }
  </style>
</head>
<body>
  <div class="shell">
    <header class="topbar">
      <div class="brand">
        <div class="brand-mark">TLK</div>
        <div>
          <div class="brand-name">Tilik</div>
          <div class="brand-sub">Pre-Sign XDR Firewall · Stellar x402 v2</div>
        </div>
      </div>
      <div class="pills">
        <span class="pill live"><span class="dot"></span>${safeNet}</span>
        <span class="pill gold">${safePrice} USDC / audit</span>
        <a class="pill link" href="/openapi.json" target="_blank">OpenAPI 3.1</a>
        <a class="pill link" href="/agent.json" target="_blank">agent.json</a>
        <a class="pill link" href="https://github.com/mathfha/tilik-xdr-guard" target="_blank">GitHub ↗</a>
      </div>
    </header>

    <section class="hero">
      <div>
        <h1>Blowfish for <em>Stellar AI Agents</em> — paid per check over x402.</h1>
        <p>
          Autonomous agents sign Stellar transactions without a wallet popup. Before signing, an agent pays
          <strong>${safePrice} USDC</strong> to <code>POST ${safeRoute}</code>: Tilik simulates Soroban contracts live on
          Soroban RPC, previews net asset balance diffs, verifies counterparties on Horizon, and enforces agent policies.
        </p>
      </div>
      <div class="hero-meta">
        <div class="meta-row"><span class="meta-k">PAID ENDPOINT</span><span class="meta-v">POST ${safeRoute}</span></div>
        <div class="meta-row"><span class="meta-k">SETTLEMENT</span><span class="meta-v">${safePrice} USDC · x402 exact</span></div>
        <div class="meta-row"><span class="meta-k">PAY_TO</span><span class="meta-v">${safePayTo}</span></div>
        <div class="meta-row"><span class="meta-k">WASIT CONFORMANCE</span><span class="meta-v" style="color:#34d399">11/11 Testnet · 5/5 Mainnet RO</span></div>
      </div>
    </section>

    <main class="deck">
      <section class="panel">
        <div class="panel-head">
          <span>Live Attack &amp; Payment Scenarios</span>
          <span>Testnet RPC</span>
        </div>
        <div class="panel-body">
          <div class="scenarios" id="scenarios"></div>

          <div class="probe">
            <label for="customXdr">Probe Paid x402 Endpoint (Live HTTP 402 Challenge)</label>
            <textarea id="customXdr" placeholder="Paste any base64 Stellar TransactionEnvelope XDR (or leave blank to inspect the 402 payment-required header)..."></textarea>
            <button class="btn-primary" id="probeBtn" type="button">Probe POST ${safeRoute} (Live 402)</button>
            <pre class="probe-out" id="probeOut"></pre>
          </div>
        </div>
      </section>

      <section class="panel">
        <div class="panel-head">
          <span id="consoleTitle">Pre-Sign Firewall Verdict</span>
          <div class="tabs">
            <button class="tab-btn active" id="tabVisual" type="button">Firewall Report</button>
            <button class="tab-btn" id="tabJson" type="button">Raw JSON</button>
          </div>
        </div>
        <div class="panel-body">
          <div id="visualView" class="loading">Running live Soroban RPC + Horizon simulation...</div>
          <pre id="jsonView" class="raw-json"></pre>
        </div>
      </section>
    </main>
  </div>

  <script>
    const PRESETS = ${presetsJson};
    const PAID_ROUTE = ${JSON.stringify(route)};

    function esc(s) {
      return String(s ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    }

    function shortAddr(a) {
      if (!a || a.length < 16) return a || "-";
      return a.slice(0, 8) + "…" + a.slice(-6);
    }

    const scenariosEl = document.getElementById("scenarios");
    const visualEl = document.getElementById("visualView");
    const jsonEl = document.getElementById("jsonView");
    const tabVisual = document.getElementById("tabVisual");
    const tabJson = document.getElementById("tabJson");

    tabVisual.addEventListener("click", () => {
      tabVisual.classList.add("active");
      tabJson.classList.remove("active");
      visualEl.style.display = "block";
      jsonEl.style.display = "none";
    });
    tabJson.addEventListener("click", () => {
      tabJson.classList.add("active");
      tabVisual.classList.remove("active");
      visualEl.style.display = "none";
      jsonEl.style.display = "block";
    });

    function renderReport(data) {
      jsonEl.textContent = JSON.stringify(data, null, 2);

      const rec = data.recommendation || "review_required";
      const recText = rec === "safe_to_sign" ? "SAFE TO SIGN" : rec === "do_not_sign" ? "DO NOT SIGN" : "REVIEW REQUIRED";
      const sim = data.simulation || {};
      const diffs = data.balanceChanges || [];
      const cps = data.counterparties || [];
      const allAlerts = [
        ...(data.policyViolations || []).map((v) => ({ ...v, group: "POLICY" })),
        ...(data.findings || []).map((f) => ({ ...f, group: "SECURITY" })),
      ];

      const diffsHtml = diffs.length
        ? diffs
            .map(
              (d) =>
                '<div class="diff-row">' +
                '<div><div>' + esc(shortAddr(d.address)) + '</div><div class="diff-addr">' + esc(d.source) + (d.contractId ? ' · ' + esc(shortAddr(d.contractId)) : '') + '</div></div>' +
                '<div class="diff-val ' + esc(d.direction) + '">' + esc(d.delta) + ' ' + esc(d.asset) + '</div>' +
                '</div>',
            )
            .join("")
        : '<div class="diff-row"><span class="diff-addr">No balance changes predicted (or simulation reverted).</span></div>';

      const revertHtml = sim.error
        ? '<div class="revert-box"><strong>SOROBAN VM REVERT:</strong> ' + esc(sim.error) + '</div>'
        : '';

      const cpHtml = cps.length
        ? cps
            .map((c) => {
              const badge = c.status === "active" ? '<span class="tag SAFE">ACTIVE</span>' : '<span class="tag CRITICAL">' + esc((c.status || "UNKNOWN").toUpperCase()) + '</span>';
              const detail =
                c.status === "active"
                  ? 'XLM: ' + esc(c.xlmBalance) + ' · USDC Trustline: ' + (c.hasUsdcTrustline ? 'YES' : 'MISSING') + ' · Signers: ' + esc(c.signersCount) + (c.flags?.authClawbackEnabled ? ' · CLAWBACK' : '')
                  : 'Account does not exist on ' + esc(data.targetNetwork) + ' (unfunded)';
              return (
                '<div class="finding ' + (c.status === "active" ? "low" : "high") + '">' +
                '<div class="finding-head"><span>' + esc(c.address) + '</span>' + badge + '</div>' +
                '<div class="finding-msg">' + detail + '</div></div>'
              );
            })
            .join("")
        : '<div class="finding"><div class="finding-msg">No external Horizon counterparty lookups needed.</div></div>';

      const alertsHtml = allAlerts.length
        ? allAlerts
            .map(
              (a) =>
                '<div class="finding ' + esc(a.severity) + '">' +
                '<div class="finding-head"><span>[' + esc(a.group) + '] ' + esc(a.code) + '</span><span>' + esc(String(a.severity).toUpperCase()) + '</span></div>' +
                '<div class="finding-msg">' + esc(a.message) + '</div></div>',
            )
            .join("")
        : '<div class="finding" style="border-left-color:var(--safe)"><div class="finding-msg" style="color:#6ee7b7">Zero security findings and zero policy violations.</div></div>';

      visualEl.innerHTML =
        '<div class="verdict-banner ' + esc(rec) + '">' +
          '<div>' +
            '<div class="verdict-label">Firewall Recommendation</div>' +
            '<div class="verdict-stamp">' + recText + '</div>' +
            '<div class="verdict-exp">' + esc(data.explanation) + '</div>' +
          '</div>' +
          '<div class="score-box">' +
            '<div class="score-num">' + esc(data.riskScore) + '<span style="font-size:15px;color:var(--ink-dim)">/100</span></div>' +
            '<div class="score-sub">' + esc(data.riskLevel) + ' risk</div>' +
          '</div>' +
        '</div>' +

        '<div class="section-title"><span>Predicted Net Balance Changes</span><span>' + esc(sim.latestLedger ? "Soroban Ledger #" + sim.latestLedger : data.envelopeType) + '</span></div>' +
        '<div class="diff-list">' + diffsHtml + '</div>' +

        '<div class="section-title"><span>Live Soroban RPC Simulation Telemetry</span><span>' + esc(sim.status || "skipped") + '</span></div>' +
        '<div class="telemetry">' +
          '<div class="stat"><div class="stat-k">VM Status</div><div class="stat-v">' + esc(sim.status || "n/a") + '</div></div>' +
          '<div class="stat"><div class="stat-k">Latest Ledger</div><div class="stat-v">' + esc(sim.latestLedger ?? "-") + '</div></div>' +
          '<div class="stat"><div class="stat-k">Resource Fee</div><div class="stat-v">' + esc(sim.minResourceFeeXlm ? sim.minResourceFeeXlm + " XLM" : data.feeXlm + " XLM") + '</div></div>' +
          '<div class="stat"><div class="stat-k">Contract Events</div><div class="stat-v">' + esc(sim.eventsCount ?? 0) + '</div></div>' +
        '</div>' +
        revertHtml +

        '<div class="section-title"><span>Live Horizon Counterparty Intelligence</span><span>' + esc(data.targetNetwork) + '</span></div>' +
        '<div class="card-list">' + cpHtml + '</div>' +

        '<div class="section-title"><span>Security Findings &amp; Policy Violations (' + allAlerts.length + ')</span></div>' +
        '<div class="card-list">' + alertsHtml + '</div>';
    }

    async function runPreset(id) {
      document.querySelectorAll(".scenario-btn").forEach((b) => b.classList.toggle("active", b.dataset.id === id));
      visualEl.innerHTML = '<div class="loading">Executing live Soroban RPC simulateTransaction + Horizon lookup for <strong>' + esc(id) + '</strong>...</div>';
      try {
        const res = await fetch("/demo/audit-xdr", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ preset: id }),
        });
        const data = await res.json();
        renderReport(data);
      } catch (err) {
        visualEl.innerHTML = '<div class="revert-box">Request failed: ' + esc(err.message) + '</div>';
      }
    }

    PRESETS.forEach((p) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "scenario-btn";
      btn.dataset.id = p.id;
      btn.innerHTML =
        '<div class="sc-top"><span class="sc-title">' + esc(p.title) + '</span><span class="tag ' + esc(p.tag) + '">' + esc(p.tag) + '</span></div>' +
        '<div class="sc-summary">' + esc(p.summary) + '</div>';
      btn.addEventListener("click", () => runPreset(p.id));
      scenariosEl.appendChild(btn);
    });

    document.getElementById("probeBtn").addEventListener("click", async () => {
      const out = document.getElementById("probeOut");
      out.style.display = "block";
      out.textContent = "Probing POST " + PAID_ROUTE + " without payment...";
      try {
        const xdrVal = document.getElementById("customXdr").value.trim();
        const res = await fetch(PAID_ROUTE, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(xdrVal ? { xdr: xdrVal } : { note: "probe" }),
        });
        const hdr = res.headers.get("payment-required");
        let decoded = null;
        if (hdr) {
          decoded = JSON.parse(atob(hdr));
        }
        out.textContent =
          "HTTP " + res.status + " Payment Required (x402 v" + (decoded?.x402Version ?? "2") + ")\\n" +
          JSON.stringify(decoded?.accepts?.[0] ?? {}, null, 2) +
          "\\n\\n# Pay $0.01 USDC & audit from your agent:\\n" +
          "STELLAR_PRIVATE_KEY=<testnet-key> node examples/buyer-agent.mjs";
      } catch (err) {
        out.textContent = "Probe error: " + err.message;
      }
    });

    runPreset("safe-x402");
  </script>
</body>
</html>`;
}
