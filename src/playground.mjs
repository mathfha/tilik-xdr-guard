// Tilik Security Console playground (served on GET / for browsers).
// Self-contained: no build step, no extra npm dependencies. Fonts load from Google Fonts
// with system fallbacks, matching the previous playground's approach.
// All dynamic data is HTML-escaped before insertion (server and client side).
import { DEMO_PRESETS } from "./demo-presets.mjs";

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function renderPlaygroundHtml({ network, payTo, price, route }) {
  const presetsJson = JSON.stringify(
    DEMO_PRESETS.map((preset) => ({
      ...preset,
      title: String(preset.title).replace(/\u2014/g, ":"),
      summary: String(preset.summary).replace(/\u2014/g, ":"),
    })),
  ).replace(/</g, "\\u003c");
  const safeNet = escapeHtml(network);
  const safePayTo = escapeHtml(payTo);
  const safePrice = escapeHtml(price);
  const safeRoute = escapeHtml(route);
  const shortNet = escapeHtml(String(network).replace(/^stellar:/, ""));

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="color-scheme" content="dark" />
  <title>Tilik Security Console: Pre-Sign XDR Firewall for AI Agents on Stellar</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
  <style>
    :root {
      --bg: #0b0d12;
      --surface: #12151e;
      --surface-2: #171b27;
      --surface-3: #1c2130;
      --line: rgba(255, 255, 255, 0.06);
      --line-strong: rgba(255, 255, 255, 0.12);
      --ink: #f2f4f8;
      --ink-dim: #a7b0c2;
      --ink-faint: #6b768c;
      --violet: #7c5cff;
      --blue: #38bdf8;
      --safe: #10b981;
      --safe-bg: rgba(16, 185, 129, 0.12);
      --warn: #f59e0b;
      --warn-bg: rgba(245, 158, 11, 0.12);
      --danger: #ef4444;
      --danger-bg: rgba(239, 68, 68, 0.12);
      --sans: "Plus Jakarta Sans", Inter, system-ui, -apple-system, "Segoe UI", sans-serif;
      --mono: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      --radius: 16px;
    }
    * { box-sizing: border-box; }
    html { scroll-behavior: smooth; }
    body {
      margin: 0;
      background: var(--bg);
      color: var(--ink);
      font-family: var(--sans);
      -webkit-font-smoothing: antialiased;
      line-height: 1.55;
    }
    a { color: inherit; text-decoration: none; }
    code, .mono { font-family: var(--mono); }
    .shell { max-width: 1180px; margin: 0 auto; padding: 0 20px 72px; }

    /* Sticky header: single row on mobile and desktop */
    header {
      position: sticky; top: 0; z-index: 50;
      background: rgba(11, 13, 18, 0.82);
      backdrop-filter: blur(14px);
      -webkit-backdrop-filter: blur(14px);
      border-bottom: 1px solid var(--line);
    }
    .header-in {
      max-width: 1180px; margin: 0 auto; padding: 0 20px;
      height: 58px; display: flex; align-items: center; justify-content: space-between; gap: 12px;
      flex-wrap: nowrap;
    }
    .brand { display: flex; align-items: center; gap: 9px; min-width: 0; white-space: nowrap; }
    .live-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--safe); box-shadow: 0 0 0 4px rgba(16,185,129,.15); flex: none; }
    .wordmark { font-weight: 800; font-size: 19px; letter-spacing: -0.02em; }
    .pill {
      display: inline-flex; align-items: center; gap: 6px;
      font-family: var(--mono); font-size: 11px; color: var(--ink-dim);
      border: 1px solid var(--line-strong); border-radius: 999px; padding: 4px 10px;
      background: rgba(255,255,255,.03); white-space: nowrap;
    }
    .pill .net-long { display: inline; }
    .pill .net-short { display: none; }
    .header-right { display: flex; align-items: center; gap: 10px; flex-wrap: nowrap; }
    .header-link { font-family: var(--mono); font-size: 12px; color: var(--ink-dim); white-space: nowrap; }
    .header-link:hover { color: var(--ink); }
    .btn {
      display: inline-flex; align-items: center; gap: 7px;
      font-family: var(--sans); font-weight: 700; font-size: 13.5px;
      border-radius: 10px; padding: 9px 16px; cursor: pointer;
      border: 1px solid transparent; transition: transform .15s ease, filter .15s ease, background .15s ease, border-color .15s ease;
      white-space: nowrap;
    }
    .btn:hover { transform: translateY(-1px); }
    .btn:active { transform: translateY(0); }
    .btn-primary { background: var(--violet); color: #fff; }
    .btn-primary:hover { filter: brightness(1.1); }
    .btn-ghost { background: transparent; color: var(--ink); border-color: var(--line-strong); }
    .btn-ghost:hover { background: var(--surface-2); }
    .btn-small { padding: 7px 12px; font-size: 12.5px; border-radius: 9px; }

    /* Hero */
    .hero { position: relative; padding: 52px 0 8px; }
    .hero::before {
      content: ""; position: absolute; inset: -40px -10% auto -10%; height: 420px; pointer-events: none;
      background: radial-gradient(ellipse 55% 60% at 32% 30%, rgba(124, 92, 255, 0.11), transparent 70%);
    }
    .hero > * { position: relative; }
    .eyebrow {
      display: inline-flex; align-items: center; gap: 8px;
      font-size: 12px; font-weight: 700; letter-spacing: .04em; color: #c9bcff;
      border: 1px solid rgba(124,92,255,.4); background: rgba(124,92,255,.1);
      border-radius: 999px; padding: 5px 12px;
    }
    h1 {
      margin: 18px 0 14px; max-width: 760px;
      font-size: clamp(34px, 5.4vw, 56px); line-height: 1.06; letter-spacing: -0.03em; font-weight: 800;
    }
    h1 .accent {
      background: linear-gradient(92deg, var(--violet), var(--blue));
      -webkit-background-clip: text; background-clip: text; color: transparent;
    }
    .sub { margin: 0; max-width: 660px; color: var(--ink-dim); font-size: 16.5px; }
    .sub code { color: var(--ink); font-size: 14.5px; }

    .value-strip {
      margin-top: 30px; background: var(--surface); border: 1px solid var(--line);
      border-radius: var(--radius); display: grid; grid-template-columns: repeat(3, 1fr);
    }
    .value { padding: 16px 20px; }
    .value + .value { border-left: 1px solid var(--line); }
    .value h3 { margin: 0 0 4px; font-size: 14px; letter-spacing: -0.01em; }
    .value p { margin: 0; font-size: 13px; color: var(--ink-dim); }
    .value code { font-size: 12px; color: #c9bcff; }

    /* Console */
    .console {
      margin-top: 26px; background: var(--surface); border: 1px solid var(--line);
      border-radius: 18px; overflow: hidden;
      box-shadow: 0 24px 60px rgba(0,0,0,.45);
    }
    .console-head {
      display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
      padding: 14px 20px; border-bottom: 1px solid var(--line);
    }
    .console-head h2 { margin: 0; font-size: 16px; letter-spacing: -0.01em; }
    .head-tags { display: flex; gap: 8px; flex-wrap: wrap; }
    .console-body { padding: 20px; display: grid; gap: 18px; }

    .scenarios { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; }
    .scenario-btn {
      text-align: left; font-family: var(--sans); color: var(--ink); cursor: pointer;
      background: var(--surface-2); border: 1px solid var(--line); border-radius: 14px;
      padding: 13px 15px; transition: background .18s ease, border-color .18s ease, transform .18s ease;
    }
    .scenario-btn:hover { background: var(--surface-3); transform: translateY(-1px); }
    .scenario-btn.active {
      background: var(--surface-3);
      border-color: rgba(124, 92, 255, 0.5);
      box-shadow: inset 0 0 0 1px rgba(124,92,255,.25), inset 0 0 24px rgba(124,92,255,.08);
    }
    .sc-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; }
    .sc-title { font-weight: 700; font-size: 13.5px; line-height: 1.35; }
    .sc-summary { margin-top: 5px; font-size: 12.5px; color: var(--ink-dim); line-height: 1.45; }
    .tag {
      flex: none; font-family: var(--mono); font-size: 10px; font-weight: 600; letter-spacing: .05em;
      border-radius: 999px; padding: 3px 8px; border: 1px solid transparent;
    }
    .tag.SAFE { color: #34d399; background: var(--safe-bg); border-color: rgba(16,185,129,.35); }
    .tag.REVERT, .tag.BLOCKED, .tag.CRITICAL { color: #fca5a5; background: var(--danger-bg); border-color: rgba(239,68,68,.35); }

    .fade { animation: fadeIn .28s ease; }
    @keyframes fadeIn { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }
    @media (prefers-reduced-motion: reduce) { .fade { animation: none; } html { scroll-behavior: auto; } }

    .verdict { border-radius: var(--radius); border: 1px solid var(--line); padding: 20px; background: var(--surface-2); }
    .verdict.safe_to_sign { background: linear-gradient(180deg, rgba(16,185,129,.13), rgba(16,185,129,.05)); border-color: rgba(16,185,129,.4); }
    .verdict.review_required { background: linear-gradient(180deg, rgba(245,158,11,.13), rgba(245,158,11,.05)); border-color: rgba(245,158,11,.4); }
    .verdict.do_not_sign { background: linear-gradient(180deg, rgba(239,68,68,.14), rgba(239,68,68,.05)); border-color: rgba(239,68,68,.45); }
    .verdict-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; flex-wrap: wrap; }
    .verdict-badge {
      display: inline-flex; align-items: center; gap: 8px;
      font-family: var(--mono); font-weight: 600; font-size: 13px; letter-spacing: .06em;
      border-radius: 999px; padding: 7px 14px; border: 1px solid transparent;
    }
    .safe_to_sign .verdict-badge { color: #34d399; background: rgba(16,185,129,.16); border-color: rgba(16,185,129,.45); }
    .review_required .verdict-badge { color: #fbbf24; background: rgba(245,158,11,.16); border-color: rgba(245,158,11,.45); }
    .do_not_sign .verdict-badge { color: #f87171; background: rgba(239,68,68,.16); border-color: rgba(239,68,68,.5); }
    .verdict-exp { margin: 12px 0 0; color: var(--ink-dim); font-size: 14px; max-width: 720px; }
    .risk { min-width: 170px; flex: 0 1 220px; }
    .risk-row { display: flex; justify-content: space-between; align-items: baseline; font-family: var(--mono); font-size: 12px; color: var(--ink-dim); }
    .risk-num { font-size: 22px; font-weight: 600; color: var(--ink); }
    .risk-bar { margin-top: 7px; height: 7px; border-radius: 999px; background: rgba(255,255,255,.09); overflow: hidden; }
    .risk-fill { height: 100%; border-radius: 999px; transition: width .45s ease; }
    .safe_to_sign .risk-fill { background: var(--safe); }
    .review_required .risk-fill { background: var(--warn); }
    .do_not_sign .risk-fill { background: var(--danger); }

    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
    .card { background: var(--surface-2); border: 1px solid var(--line); border-radius: 14px; padding: 16px; }
    .card h3 { margin: 0 0 12px; font-size: 13px; letter-spacing: .02em; color: var(--ink); display: flex; justify-content: space-between; gap: 8px; }
    .card h3 .hint { font-family: var(--mono); font-size: 11px; color: var(--ink-faint); font-weight: 400; }
    .row { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; padding: 9px 0; border-top: 1px solid var(--line); font-size: 13px; }
    .row:first-of-type { border-top: none; padding-top: 0; }
    .row:last-child { padding-bottom: 0; }
    .row .main { min-width: 0; }
    .row .sub2 { color: var(--ink-faint); font-size: 11.5px; font-family: var(--mono); word-break: break-all; }
    .op-type { font-family: var(--mono); font-size: 11px; color: #c9bcff; background: rgba(124,92,255,.12); border: 1px solid rgba(124,92,255,.3); padding: 2px 8px; border-radius: 999px; white-space: nowrap; }
    .diff-val { font-family: var(--mono); font-weight: 600; font-size: 13.5px; white-space: nowrap; }
    .diff-val.out { color: #f87171; }
    .diff-val.in { color: #34d399; }
    .diff-track { height: 5px; border-radius: 999px; background: rgba(255,255,255,.08); margin-top: 6px; overflow: hidden; }
    .diff-fill { height: 100%; border-radius: 999px; }
    .diff-fill.out { background: var(--danger); }
    .diff-fill.in { background: var(--safe); }
    .pass-pill, .fail-pill { flex: none; font-family: var(--mono); font-size: 10px; font-weight: 600; letter-spacing: .05em; border-radius: 999px; padding: 3px 9px; }
    .pass-pill { color: #34d399; background: var(--safe-bg); border: 1px solid rgba(16,185,129,.35); }
    .fail-pill { color: #fca5a5; background: var(--danger-bg); border: 1px solid rgba(239,68,68,.35); }
    .empty { color: var(--ink-faint); font-size: 13px; }
    .telemetry { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; }
    .stat { background: var(--surface-2); border: 1px solid var(--line); border-radius: 12px; padding: 11px 13px; }
    .stat-k { font-size: 10.5px; text-transform: uppercase; letter-spacing: .07em; color: var(--ink-faint); }
    .stat-v { font-family: var(--mono); font-size: 13px; margin-top: 3px; word-break: break-word; }
    .revert-box { background: var(--danger-bg); border: 1px solid rgba(239,68,68,.4); color: #fecaca; border-radius: 12px; padding: 12px 14px; font-family: var(--mono); font-size: 12px; word-break: break-word; }

    .terminal { background: #07090e; border: 1px solid var(--line); border-radius: 14px; overflow: hidden; }
    .terminal-head { display: flex; align-items: center; justify-content: space-between; padding: 10px 14px; border-bottom: 1px solid var(--line); }
    .dots { display: flex; gap: 7px; }
    .dots span { width: 10px; height: 10px; border-radius: 50%; background: #2a3040; }
    .terminal-title { font-family: var(--mono); font-size: 11.5px; color: var(--ink-faint); }
    .terminal pre, .json-pre {
      margin: 0; padding: 14px 16px; font-family: var(--mono); font-size: 12px; line-height: 1.65;
      color: #c7d0e0; overflow-x: auto; white-space: pre-wrap; word-break: break-word;
    }
    .json-pre { max-height: 480px; overflow-y: auto; }
    .action-bar { display: flex; gap: 10px; flex-wrap: wrap; }
    .action-bar .btn { flex: 0 1 auto; }
    .loading { padding: 34px 16px; text-align: center; color: var(--ink-dim); font-family: var(--mono); font-size: 12.5px; }
    .hidden { display: none !important; }

    .probe { border-top: 1px solid var(--line); padding-top: 18px; display: grid; gap: 10px; }
    .probe h3 { margin: 0; font-size: 14px; }
    .probe p { margin: 0; font-size: 13px; color: var(--ink-dim); }
    .probe textarea {
      width: 100%; min-height: 64px; resize: vertical;
      background: #07090e; border: 1px solid var(--line-strong); border-radius: 12px;
      color: var(--ink); font-family: var(--mono); font-size: 12px; padding: 11px 13px;
    }
    .probe textarea:focus { outline: 2px solid rgba(124,92,255,.55); outline-offset: 1px; }

    /* Sections */
    section.block { margin-top: 56px; }
    .block h2 { margin: 0 0 8px; font-size: clamp(24px, 3.4vw, 32px); letter-spacing: -0.02em; }
    .block .lede { margin: 0 0 22px; color: var(--ink-dim); max-width: 640px; font-size: 15px; }
    .timeline { position: relative; display: grid; gap: 0; max-width: 760px; }
    .timeline::before { content: ""; position: absolute; left: 17px; top: 18px; bottom: 18px; width: 1px; background: linear-gradient(180deg, rgba(124,92,255,.55), rgba(56,189,248,.35)); }
    .step { position: relative; display: flex; gap: 18px; padding: 13px 0; }
    .step-icon {
      flex: none; width: 35px; height: 35px; border-radius: 50%; z-index: 1;
      display: grid; place-items: center; background: var(--surface-2);
      border: 1px solid rgba(124,92,255,.45); color: #c9bcff; font-family: var(--mono); font-size: 13px;
    }
    .step h3 { margin: 5px 0 3px; font-size: 15px; font-family: var(--mono); font-weight: 600; }
    .step p { margin: 0; color: var(--ink-dim); font-size: 13.5px; max-width: 600px; }

    .layers { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .layer { background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius); padding: 18px; transition: border-color .18s ease, transform .18s ease; }
    .layer:hover { border-color: var(--line-strong); transform: translateY(-2px); }
    .layer .icon { width: 36px; height: 36px; border-radius: 10px; display: grid; place-items: center; background: rgba(124,92,255,.12); color: #c9bcff; font-family: var(--mono); font-size: 15px; margin-bottom: 12px; }
    .layer h3 { margin: 0 0 5px; font-size: 15px; }
    .layer p { margin: 0; color: var(--ink-dim); font-size: 13.5px; }
    .layer .src { margin-top: 10px; font-family: var(--mono); font-size: 11px; color: var(--ink-faint); }

    .verify-grid { display: grid; grid-template-columns: 1.15fr 1fr; gap: 14px; align-items: start; }
    .check-row { display: flex; gap: 12px; padding: 12px 0; border-top: 1px solid var(--line); }
    .check-row:first-of-type { border-top: none; padding-top: 2px; }
    .check { flex: none; width: 22px; height: 22px; border-radius: 50%; display: grid; place-items: center; background: var(--safe-bg); color: #34d399; border: 1px solid rgba(16,185,129,.4); font-size: 12px; margin-top: 1px; }
    .check-row h3 { margin: 0 0 2px; font-size: 14px; }
    .check-row p { margin: 0; font-size: 13px; color: var(--ink-dim); }
    .check-row code { font-size: 12px; color: var(--ink); }

    .resources { display: flex; flex-wrap: wrap; gap: 10px; }
    .resource {
      display: inline-flex; align-items: center; gap: 8px; padding: 10px 16px;
      background: var(--surface); border: 1px solid var(--line); border-radius: 12px;
      font-size: 13.5px; font-weight: 600; transition: border-color .18s ease, transform .18s ease;
    }
    .resource:hover { border-color: rgba(124,92,255,.5); transform: translateY(-1px); }
    .resource .mono { font-size: 11.5px; color: var(--ink-faint); font-weight: 400; }
    footer { margin-top: 52px; padding-top: 20px; border-top: 1px solid var(--line); color: var(--ink-faint); font-size: 12.5px; display: grid; gap: 6px; }
    footer .mono { font-size: 11.5px; word-break: break-all; }

    @media (max-width: 860px) {
      .grid-2, .layers, .verify-grid { grid-template-columns: 1fr; }
      .telemetry { grid-template-columns: repeat(2, 1fr); }
      .scenarios { grid-template-columns: 1fr; }
      .value-strip { grid-template-columns: 1fr; }
      .value + .value { border-left: none; border-top: 1px solid var(--line); }
      .value { padding: 13px 18px; }
    }
    @media (max-width: 640px) {
      .shell { padding: 0 14px 56px; }
      .header-in { padding: 0 14px; }
      .pill .net-long { display: none; }
      .pill .net-short { display: inline; }
      .desktop-only { display: none !important; }
      .hero { padding-top: 36px; }
      .console-body { padding: 14px; }
      .action-bar .btn { flex: 1 1 0; justify-content: center; }
      section.block { margin-top: 42px; }
    }
  </style>
</head>
<body>
  <header>
    <div class="header-in">
      <div class="brand">
        <span class="live-dot" aria-hidden="true"></span>
        <span class="wordmark">Tilik</span>
        <span class="pill"><span class="net-long">${safeNet} · Live</span><span class="net-short">${shortNet}</span></span>
      </div>
      <div class="header-right">
        <span class="pill desktop-only">${safePrice} USDC / audit via x402</span>
        <a class="header-link desktop-only" href="/openapi.json" target="_blank" rel="noopener">POST ${safeRoute}</a>
        <a class="btn btn-primary btn-small" href="#console">Live Demo ↗</a>
      </div>
    </div>
  </header>

  <div class="shell">
    <section class="hero">
      <span class="eyebrow">Pre-Sign Firewall for AI Agents</span>
      <h1>Inspect every transaction <span class="accent">before</span> your agent signs.</h1>
      <p class="sub">
        Tilik decodes Stellar and Soroban XDR payloads, simulates execution on testnet, and returns
        one decisive verdict: sign it or block it. Agents pay <code>${safePrice} USDC</code> per audit
        through <code>POST ${safeRoute}</code>, with no account and no API key.
      </p>
      <div class="value-strip">
        <div class="value">
          <h3>x402 Pay-Per-Audit</h3>
          <p>Automatic HTTP 402 flow, no API keys or accounts required.</p>
        </div>
        <div class="value">
          <h3>Single Verdict</h3>
          <p>Clear <code>safe_to_sign</code> or block decision instead of vague scores.</p>
        </div>
        <div class="value">
          <h3>Hidden Drain Detection</h3>
          <p>Catches unexpected balance changes during live simulation.</p>
        </div>
      </div>
    </section>

    <main class="console" id="console">
      <div class="console-head">
        <h2>Audit Console</h2>
        <div class="head-tags">
          <span class="pill">Demo Scenarios</span>
          <span class="pill">policy: default-agent</span>
        </div>
      </div>
      <div class="console-body">
        <div class="scenarios" id="scenarios"></div>
        <div id="report"><div class="loading">Running live Soroban RPC simulation and Horizon lookup...</div></div>

        <div class="terminal">
          <div class="terminal-head">
            <div class="dots"><span></span><span></span><span></span></div>
            <span class="terminal-title">execution log</span>
            <button class="btn btn-ghost btn-small" id="copyLog" type="button">Copy</button>
          </div>
          <pre id="logPre">$ tilik audit --policy default-agent</pre>
        </div>

        <div class="action-bar">
          <button class="btn btn-primary" id="rerunBtn" type="button">Re-run Audit</button>
          <button class="btn btn-ghost" id="toggleJson" type="button">View JSON Response</button>
        </div>

        <div class="terminal hidden" id="jsonCard">
          <div class="terminal-head">
            <div class="dots"><span></span><span></span><span></span></div>
            <span class="terminal-title">audit response</span>
            <button class="btn btn-ghost btn-small" id="copyJson" type="button">Copy Payload</button>
          </div>
          <pre class="json-pre" id="jsonPre"></pre>
        </div>

        <div class="probe">
          <h3>Probe the paid endpoint</h3>
          <p>Send a request without payment and inspect the live HTTP 402 challenge. Paste any base64 Stellar TransactionEnvelope XDR, or leave it blank.</p>
          <textarea id="customXdr" placeholder="Base64 XDR (optional)"></textarea>
          <div class="action-bar">
            <button class="btn btn-ghost" id="probeBtn" type="button">Probe POST ${safeRoute}</button>
          </div>
          <div class="terminal hidden" id="probeCard">
            <div class="terminal-head">
              <div class="dots"><span></span><span></span><span></span></div>
              <span class="terminal-title">402 challenge</span>
              <button class="btn btn-ghost btn-small" id="copyProbe" type="button">Copy</button>
            </div>
            <pre id="probeOut"></pre>
          </div>
        </div>
      </div>
    </main>

    <section class="block">
      <h2>Pay-per-audit with x402</h2>
      <p class="lede">Zero accounts. Zero API keys. Agents pay ${safePrice} USDC per request.</p>
      <div class="timeline">
        <div class="step">
          <div class="step-icon">→</div>
          <div><h3>POST ${safeRoute}</h3><p>Agent submits the unsigned XDR payload and its policy rules.</p></div>
        </div>
        <div class="step">
          <div class="step-icon">402</div>
          <div><h3>402 Payment Required</h3><p>Tilik responds with the price (${safePrice} USDC), network, and destination address.</p></div>
        </div>
        <div class="step">
          <div class="step-icon">$</div>
          <div><h3>Pay ${safePrice} USDC</h3><p>Agent settles payment on Stellar and retries the request with payment proof.</p></div>
        </div>
        <div class="step">
          <div class="step-icon">✓</div>
          <div><h3>Verdict Returned</h3><p>Simulation completes. Agent signs only when the verdict is <code>safe_to_sign</code>. Rejected requests are never charged.</p></div>
        </div>
      </div>
    </section>

    <section class="block">
      <h2>What Tilik checks before returning a verdict</h2>
      <p class="lede">Four verification layers run on every paid audit, then collapse into one recommendation.</p>
      <div class="layers">
        <div class="layer">
          <div class="icon">{ }</div>
          <h3>XDR Decoding</h3>
          <p>Parses classic, FeeBump, and Soroban transactions operation by operation.</p>
          <div class="src">Source: Raw XDR</div>
        </div>
        <div class="layer">
          <div class="icon">▶</div>
          <h3>Live Simulation</h3>
          <p>Executes against Soroban RPC to capture true state and balance diffs.</p>
          <div class="src">Source: Testnet RPC</div>
        </div>
        <div class="layer">
          <div class="icon">◎</div>
          <h3>Counterparty Check</h3>
          <p>Verifies destination account history and trust signals on Horizon.</p>
          <div class="src">Source: Ledger state</div>
        </div>
        <div class="layer">
          <div class="icon">⛨</div>
          <h3>Policy Enforcement</h3>
          <p>Evaluates outputs against your agent spending limits and allowlists.</p>
          <div class="src">Source: Agent policy</div>
        </div>
      </div>
    </section>

    <section class="block">
      <h2>Response schema and live verification</h2>
      <p class="lede">One JSON verdict your agent can branch on, served by the live testnet deployment.</p>
      <div class="verify-grid">
        <div class="terminal">
          <div class="terminal-head">
            <div class="dots"><span></span><span></span><span></span></div>
            <span class="terminal-title">Audit Response Schema</span>
            <button class="btn btn-ghost btn-small" id="copySchema" type="button">Copy</button>
          </div>
          <pre id="schemaPre">{
  "recommendation": "safe_to_sign",
  "riskScore": 8,
  "riskLevel": "low",
  "explanation": "Safe to sign: 1 operation, no findings.",
  "operations": [ { "type": "invokeHostFunction", "summary": "..." } ],
  "balanceChanges": [ { "asset": "USDC", "delta": "-0.01", "direction": "out" } ],
  "simulation": { "status": "success", "latestLedger": 6375837 },
  "counterparties": [ { "address": "GD22...XLSI", "status": "active" } ],
  "findings": [],
  "policyViolations": [],
  "network": "${safeNet}"
}</pre>
        </div>
        <div class="card">
          <div class="check-row">
            <span class="check">✓</span>
            <div><h3>Live Testnet Demo</h3><p><code>tilik-xdr-guard.netlify.app</code> public playground, this page.</p></div>
          </div>
          <div class="check-row">
            <span class="check">✓</span>
            <div><h3>Health Endpoint</h3><p><code>GET /health</code> returns ok on <code>${safeNet}</code>.</p></div>
          </div>
          <div class="check-row">
            <span class="check">✓</span>
            <div><h3>x402 Compliance</h3><p>Unpaid requests return HTTP 402 with ${safePrice} USDC pricing.</p></div>
          </div>
          <div class="check-row">
            <span class="check">✓</span>
            <div><h3>Agent Readiness</h3><p>Full Wasit verification suite passing (X402-01 to X402-11) on testnet.</p></div>
          </div>
        </div>
      </div>
    </section>

    <section class="block">
      <h2>Developer and agent resources</h2>
      <p class="lede">Machine-readable discovery first, human docs second.</p>
      <div class="resources">
        <a class="resource" href="#console">API Playground <span class="mono">live demo</span></a>
        <a class="resource" href="/agent.json" target="_blank" rel="noopener">Agent Card <span class="mono">/agent.json</span></a>
        <a class="resource" href="/openapi.json" target="_blank" rel="noopener">OpenAPI <span class="mono">/openapi.json</span></a>
        <a class="resource" href="https://github.com/mathfha/tilik-xdr-guard" target="_blank" rel="noopener">GitHub Repository <span class="mono">mathfha/tilik-xdr-guard</span></a>
        <a class="resource" href="https://developers.stellar.org/docs" target="_blank" rel="noopener">Stellar and Soroban Docs</a>
        <a class="resource" href="https://www.x402.org" target="_blank" rel="noopener">x402 Protocol Specification</a>
      </div>
    </section>

    <footer>
      <div>Pre-sign XDR firewall for Stellar and Soroban AI agents. Demo scenarios run live against Stellar testnet with preset transactions; the paid API audits arbitrary XDR over x402.</div>
      <div class="mono">payTo ${safePayTo} · network ${safeNet} · price ${safePrice} USDC · endpoint POST ${safeRoute}</div>
    </footer>
  </div>

  <script>
    const PRESETS = ${presetsJson};
    const PAID_ROUTE = ${JSON.stringify(route)};
    let currentPreset = PRESETS[0] ? PRESETS[0].id : null;
    let lastReport = null;

    function esc(s) {
      return String(s ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    }
    function clean(s) {
      return String(s ?? "").replace(/\\u2014/g, ":").replace(/\\u2013/g, "-");
    }
    function shortAddr(a) {
      if (!a || a.length < 16) return a || "-";
      return a.slice(0, 8) + "..." + a.slice(-6);
    }

    const scenariosEl = document.getElementById("scenarios");
    const reportEl = document.getElementById("report");
    const logPre = document.getElementById("logPre");
    const jsonCard = document.getElementById("jsonCard");
    const jsonPre = document.getElementById("jsonPre");
    const toggleJson = document.getElementById("toggleJson");

    function copyText(text, btn) {
      const done = () => {
        const original = btn.textContent;
        btn.textContent = "Copied!";
        setTimeout(() => { btn.textContent = original; }, 1600);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done).catch(done);
      } else {
        const ta = document.createElement("textarea");
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand("copy"); } catch (e) { /* clipboard unavailable */ }
        ta.remove();
        done();
      }
    }
    document.getElementById("copyLog").addEventListener("click", (e) => copyText(logPre.textContent, e.currentTarget));
    document.getElementById("copyJson").addEventListener("click", (e) => copyText(jsonPre.textContent, e.currentTarget));
    document.getElementById("copySchema").addEventListener("click", (e) => copyText(document.getElementById("schemaPre").textContent, e.currentTarget));
    document.getElementById("copyProbe").addEventListener("click", (e) => copyText(document.getElementById("probeOut").textContent, e.currentTarget));

    toggleJson.addEventListener("click", () => {
      const show = jsonCard.classList.contains("hidden");
      jsonCard.classList.toggle("hidden", !show);
      toggleJson.textContent = show ? "Hide JSON" : "View JSON Response";
    });
    document.getElementById("rerunBtn").addEventListener("click", () => {
      if (currentPreset) runPreset(currentPreset);
    });

    function renderReport(data, presetId) {
      lastReport = data;
      jsonPre.textContent = JSON.stringify(data, null, 2);

      const rec = data.recommendation || "review_required";
      const recText = rec === "safe_to_sign" ? "SAFE TO SIGN" : rec === "do_not_sign" ? "DO NOT SIGN" : "REVIEW REQUIRED";
      const sim = data.simulation || {};
      const ops = data.operations || [];
      const diffs = data.balanceChanges || [];
      const cps = data.counterparties || [];
      const violations = data.policyViolations || [];
      const findings = data.findings || [];
      const score = Number(data.riskScore ?? 0);

      const opsHtml = ops.length
        ? ops.map((op) =>
            '<div class="row"><div class="main"><div>' + esc(clean(op.summary || op.type)) + '</div>' +
            '<div class="sub2">source ' + esc(shortAddr(op.source)) + '</div></div>' +
            '<span class="op-type">' + esc(op.type) + '</span></div>'
          ).join("")
        : '<div class="empty">No operations decoded.</div>';

      const maxDiff = diffs.reduce((m, d) => Math.max(m, Math.abs(parseFloat(d.delta) || 0)), 0) || 1;
      const diffsHtml = diffs.length
        ? diffs.map((d) => {
            const pct = Math.max(4, Math.round((Math.abs(parseFloat(d.delta) || 0) / maxDiff) * 100));
            return '<div class="row"><div class="main" style="flex:1"><div class="mono" style="font-size:12px">' + esc(shortAddr(d.address)) + '</div>' +
              '<div class="sub2">' + esc(d.source) + (d.contractId ? " · " + esc(shortAddr(d.contractId)) : "") + '</div>' +
              '<div class="diff-track"><div class="diff-fill ' + esc(d.direction) + '" style="width:' + pct + '%"></div></div></div>' +
              '<div class="diff-val ' + esc(d.direction) + '">' + esc(d.delta) + " " + esc(d.asset) + "</div></div>";
          }).join("")
        : '<div class="empty">No balance changes predicted, or the simulation reverted.</div>';

      const policyRows = violations.length
        ? violations.map((v) =>
            '<div class="row"><div class="main"><div>' + esc(clean(v.message)) + '</div>' +
            '<div class="sub2">' + esc(v.code) + " · " + esc(v.severity) + '</div></div>' +
            '<span class="fail-pill">FAIL</span></div>'
          ).join("")
        : '<div class="row"><div class="main">No policy violations detected</div><span class="pass-pill">PASS</span></div>' +
          '<div class="row"><div class="main">Fee ' + esc(data.feeXlm) + ' XLM checked against agent policy</div><span class="pass-pill">PASS</span></div>';

      const findingRows = findings.length
        ? findings.map((f) =>
            '<div class="row"><div class="main"><div>' + esc(clean(f.message)) + '</div>' +
            '<div class="sub2">' + esc(f.code) + " · " + esc(f.severity) + '</div></div>' +
            '<span class="fail-pill">' + esc(String(f.severity).toUpperCase()) + '</span></div>'
          ).join("")
        : '<div class="row"><div class="main">Zero security findings</div><span class="pass-pill">PASS</span></div>';

      const cpRows = cps.length
        ? cps.map((c) => {
            const active = c.status === "active";
            const detail = active
              ? "XLM " + esc(c.xlmBalance) + " · USDC trustline " + (c.hasUsdcTrustline ? "yes" : "missing") + " · signers " + esc(c.signersCount) + (c.flags && c.flags.authClawbackEnabled ? " · clawback" : "")
              : "Account not found on " + esc(data.targetNetwork) + " (unfunded)";
            return '<div class="row"><div class="main"><div class="mono" style="font-size:12px;word-break:break-all">' + esc(c.address) + '</div>' +
              '<div class="sub2">' + detail + '</div></div>' +
              (active ? '<span class="pass-pill">ACTIVE</span>' : '<span class="fail-pill">' + esc(String(c.status || "unknown").toUpperCase()) + "</span>") + "</div>";
          }).join("")
        : '<div class="empty">No external Horizon counterparty lookups needed.</div>';

      const revertHtml = sim.error
        ? '<div class="revert-box">Soroban VM revert: ' + esc(clean(sim.error)) + "</div>"
        : "";

      reportEl.innerHTML =
        '<div class="fade" style="display:grid;gap:14px">' +
        '<div class="verdict ' + esc(rec) + '">' +
          '<div class="verdict-top">' +
            '<span class="verdict-badge">' + recText + "</span>" +
            '<div class="risk"><div class="risk-row"><span>Risk score</span><span><span class="risk-num">' + esc(score) + '</span> / 100 · ' + esc(data.riskLevel) + '</span></div>' +
            '<div class="risk-bar"><div class="risk-fill" style="width:' + Math.min(100, Math.max(0, score)) + '%"></div></div></div>' +
          "</div>" +
          '<p class="verdict-exp">' + esc(clean(data.explanation)) + "</p>" +
        "</div>" +

        '<div class="grid-2">' +
          '<div class="card"><h3>Decoded Operations <span class="hint">' + esc(data.envelopeType || "") + '</span></h3>' + opsHtml + "</div>" +
          '<div class="card"><h3>Simulated Balance Diffs <span class="hint">' + esc(sim.latestLedger ? "ledger #" + sim.latestLedger : "") + '</span></h3>' + diffsHtml + "</div>" +
        "</div>" +

        '<div class="grid-2">' +
          '<div class="card"><h3>Policy Checks</h3>' + policyRows + "</div>" +
          '<div class="card"><h3>Security Findings</h3>' + findingRows + "</div>" +
        "</div>" +

        '<div class="telemetry">' +
          '<div class="stat"><div class="stat-k">Simulation</div><div class="stat-v">' + esc(sim.status || "n/a") + "</div></div>" +
          '<div class="stat"><div class="stat-k">Latest Ledger</div><div class="stat-v">' + esc(sim.latestLedger ?? "-") + "</div></div>" +
          '<div class="stat"><div class="stat-k">Resource Fee</div><div class="stat-v">' + esc(sim.minResourceFeeXlm ? sim.minResourceFeeXlm + " XLM" : data.feeXlm + " XLM") + "</div></div>" +
          '<div class="stat"><div class="stat-k">Contract Events</div><div class="stat-v">' + esc(sim.eventsCount ?? 0) + "</div></div>" +
        "</div>" +
        revertHtml +
        '<div class="card"><h3>Counterparty Intelligence <span class="hint">' + esc(data.targetNetwork || "") + '</span></h3>' + cpRows + "</div>" +
        "</div>";

      logPre.textContent =
        "$ tilik audit " + presetId + ".xdr --policy default-agent\\n" +
        "[decode] " + ops.length + " operation(s), envelope " + (data.envelopeType || "unknown") + ", fee " + data.feeXlm + " XLM\\n" +
        "[simulate] Soroban RPC status: " + (sim.status || "skipped") + (sim.latestLedger ? " at ledger #" + sim.latestLedger : "") + "\\n" +
        "[horizon] " + cps.length + " counterparty check(s)\\n" +
        "[policy] " + violations.length + " violation(s), " + findings.length + " finding(s)\\n" +
        "[verdict] " + rec + " (risk " + score + "/100, " + data.riskLevel + ")";
    }

    async function runPreset(id) {
      currentPreset = id;
      document.querySelectorAll(".scenario-btn").forEach((b) => b.classList.toggle("active", b.dataset.id === id));
      reportEl.innerHTML = '<div class="loading">Executing live Soroban RPC simulation and Horizon lookup for ' + esc(id) + "...</div>";
      logPre.textContent = "$ tilik audit " + id + ".xdr --policy default-agent\\n[run] contacting testnet RPC...";
      try {
        const res = await fetch("/demo/audit-xdr", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ preset: id }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || ("HTTP " + res.status));
        renderReport(data, id);
      } catch (err) {
        reportEl.innerHTML = '<div class="revert-box">Request failed: ' + esc(err.message) + "</div>";
        logPre.textContent = "$ tilik audit " + id + ".xdr --policy default-agent\\n[error] " + err.message;
      }
    }

    PRESETS.forEach((p) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "scenario-btn";
      btn.dataset.id = p.id;
      btn.innerHTML =
        '<div class="sc-top"><span class="sc-title">' + esc(clean(p.title)) + '</span><span class="tag ' + esc(p.tag) + '">' + esc(p.tag) + "</span></div>" +
        '<div class="sc-summary">' + esc(clean(p.summary)) + "</div>";
      btn.addEventListener("click", () => runPreset(p.id));
      scenariosEl.appendChild(btn);
    });

    document.getElementById("probeBtn").addEventListener("click", async () => {
      const card = document.getElementById("probeCard");
      const out = document.getElementById("probeOut");
      card.classList.remove("hidden");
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
        if (hdr) decoded = JSON.parse(atob(hdr));
        out.textContent =
          "HTTP " + res.status + " Payment Required (x402 v" + (decoded && decoded.x402Version ? decoded.x402Version : "2") + ")\\n" +
          JSON.stringify(decoded && decoded.accepts ? decoded.accepts[0] : {}, null, 2) +
          "\\n\\nPay the quoted USDC amount and retry with payment proof to receive the verdict.";
      } catch (err) {
        out.textContent = "Probe error: " + err.message;
      }
    });

    if (currentPreset) runPreset(currentPreset);
  </script>
</body>
</html>`;
}
