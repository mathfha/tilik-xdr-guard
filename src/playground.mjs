// Tilik Warm Paper Audit Dossier (served on GET / for browsers).
// Direction: DESIGN.md (ENERGY 2 / RHYTHM 3 / MOTION 1). Light archival paper default with full dark toggle.
// Zero build steps, zero extra npm dependencies. All dynamic data is HTML-escaped before insertion.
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
  const shortNet = escapeHtml(String(network).replace(/^stellar:/, ""));
  const safePayTo = escapeHtml(payTo);
  const safePrice = escapeHtml(price);
  const safeRoute = escapeHtml(route);

  return `<!DOCTYPE html>
<html lang="en" data-theme="light">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="color-scheme" content="light dark" />
  <title>Tilik: Pre-Sign Stellar Transaction Firewall</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=IBM+Plex+Sans:wght@400;500;600&family=Newsreader:ital,opsz,wght@0,6..72,500;0,6..72,600;1,6..72,500&display=swap" rel="stylesheet" />
  <style>
    :root {
      --bg: #F6F4EF;
      --surface: #FFFFFF;
      --surface-alt: #ECE8DF;
      --border: #C7C1B5;
      --border-strong: #767067;
      --ink: #14171C;
      --ink-muted: #4B525C;
      --accent: #A63418;
      --accent-ink: #FFFFFF;
      --safe-ink: #0F6546;
      --safe-bg: #E4F3EC;
      --warn-ink: #8A4B00;
      --warn-bg: #FEF2DC;
      --danger-ink: #A61B1B;
      --danger-bg: #FDE8E8;
      --serif: "Newsreader", Georgia, "Times New Roman", serif;
      --sans: "IBM Plex Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      --mono: "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    }

    [data-theme="dark"] {
      --bg: #111315;
      --surface: #181B1F;
      --surface-alt: #22262C;
      --border: #383E47;
      --border-strong: #7E8796;
      --ink: #F2F0EA;
      --ink-muted: #B4B9C2;
      --accent: #F07855;
      --accent-ink: #111315;
      --safe-ink: #6EE7B7;
      --safe-bg: #10261E;
      --warn-ink: #FCD34D;
      --warn-bg: #291F0C;
      --danger-ink: #FCA5A5;
      --danger-bg: #2D1416;
    }

    * { box-sizing: border-box; }
    html { font-size: 100%; }
    body {
      margin: 0;
      background: var(--bg);
      color: var(--ink);
      font-family: var(--sans);
      line-height: 1.55;
      overflow-x: clip;
    }

    /* Base-layer interaction affordances (R-32, R-39) */
    a[href], button, summary, label[for] { cursor: pointer; }
    button:disabled, input:disabled, textarea:disabled { cursor: not-allowed; opacity: 0.6; }
    :focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after { transition: none !important; animation: none !important; }
    }

    a { color: inherit; }
    code, pre, .mono {
      font-family: var(--mono);
      font-variant-numeric: tabular-nums;
    }

    .skip-link {
      position: absolute;
      left: -9999px;
      top: 0;
      background: var(--ink);
      color: var(--bg);
      padding: 12px 16px;
      font-weight: 600;
      z-index: 100;
    }
    .skip-link:focus { left: 16px; top: 12px; }

    .page {
      max-width: 1220px;
      margin: 0 auto;
      padding: 0 clamp(16px, 3vw, 36px) 72px;
    }

    /* Masthead header: double-rule ledger motif */
    .masthead {
      border-bottom: 2px solid var(--ink);
      padding: 14px 0 12px;
    }
    .masthead-inner {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      border-bottom: 1px solid var(--border);
      padding-bottom: 12px;
    }
    .brand-group {
      display: flex;
      align-items: baseline;
      gap: 12px;
      min-width: 0;
    }
    .wordmark {
      font-family: var(--serif);
      font-size: 1.75rem;
      font-weight: 600;
      letter-spacing: -0.02em;
      text-decoration: none;
      line-height: 1;
    }
    .net-label {
      font-family: var(--mono);
      font-size: 0.78rem;
      color: var(--ink-muted);
      border: 1px solid var(--border-strong);
      padding: 2px 8px;
      border-radius: 2px;
      white-space: nowrap;
    }
    .net-short { display: none; }

    .nav-wrap {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .primary-nav {
      display: flex;
      align-items: center;
      gap: 4px;
    }
    .primary-nav a {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      padding: 0 10px;
      font-size: 0.9rem;
      font-weight: 500;
      text-decoration: none;
      border-radius: 4px;
      color: var(--ink-muted);
    }
    .primary-nav a:hover { color: var(--ink); background: var(--surface-alt); }
    .primary-nav a:active { background: var(--border); }

    .theme-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-height: 44px;
      padding: 0 14px;
      background: var(--surface);
      color: var(--ink);
      border: 1px solid var(--border-strong);
      border-radius: 4px;
      font-family: var(--sans);
      font-size: 0.875rem;
      font-weight: 500;
      white-space: nowrap;
    }
    .theme-btn:hover { background: var(--surface-alt); }
    .theme-btn:active { border-color: var(--ink); }

    .mobile-nav { display: none; position: relative; }
    .mobile-nav summary {
      list-style: none;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-height: 44px;
      padding: 0 14px;
      border: 1px solid var(--border-strong);
      border-radius: 4px;
      background: var(--surface);
      font-size: 0.875rem;
      font-weight: 600;
    }
    .mobile-nav summary::-webkit-details-marker { display: none; }
    .mobile-nav[open] summary { background: var(--surface-alt); border-color: var(--ink); }
    .mobile-drawer {
      position: absolute;
      right: 0;
      top: calc(100% + 6px);
      min-width: 210px;
      background: var(--surface);
      border: 1px solid var(--border-strong);
      border-radius: 4px;
      padding: 6px;
      z-index: 40;
      display: grid;
      gap: 4px;
    }
    .mobile-drawer a {
      display: flex;
      align-items: center;
      min-height: 44px;
      padding: 0 12px;
      text-decoration: none;
      font-size: 0.92rem;
      border-radius: 2px;
    }
    .mobile-drawer a:hover { background: var(--surface-alt); }

    /* Section 1: Asymmetric Editorial Opening */
    .opening {
      display: grid;
      grid-template-columns: minmax(0, 1.45fr) minmax(290px, 0.9fr);
      gap: clamp(20px, 4vw, 48px);
      align-items: start;
      padding: clamp(28px, 4vw, 48px) 0 clamp(24px, 3.5vw, 40px);
      border-bottom: 1px solid var(--border);
    }
    h1 {
      margin: 0 0 14px;
      font-family: var(--serif);
      font-size: clamp(2.05rem, 4.1vw, 3.25rem);
      font-weight: 600;
      line-height: 1.08;
      letter-spacing: -0.02em;
    }
    .opening-copy p {
      margin: 0;
      max-width: 60ch;
      color: var(--ink-muted);
      font-size: 1.02rem;
    }
    .opening-copy code {
      color: var(--ink);
      font-size: 0.92em;
      background: var(--surface-alt);
      padding: 1px 5px;
      border-radius: 2px;
      white-space: nowrap;
    }

    .spec-sheet {
      background: var(--surface);
      border: 1px solid var(--border);
      border-top: 2px solid var(--ink);
      padding: 14px 16px;
    }
    .spec-sheet h2 {
      margin: 0 0 10px;
      font-family: var(--mono);
      font-size: 0.78rem;
      font-weight: 600;
      color: var(--ink-muted);
      letter-spacing: 0.04em;
    }
    .spec-list {
      margin: 0;
      display: grid;
      gap: 8px;
    }
    .spec-item {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 12px;
      padding-top: 8px;
      border-top: 1px solid var(--border);
      font-size: 0.85rem;
    }
    .spec-item dt { color: var(--ink-muted); margin: 0; flex: none; }
    .spec-item dd {
      margin: 0;
      font-family: var(--mono);
      font-size: 0.82rem;
      text-align: right;
      word-break: break-all;
    }

    /* Section 2: Main Focal Point: Audit Workbench */
    .bench-section {
      padding-top: clamp(24px, 3.5vw, 40px);
    }
    .section-head {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: baseline;
      gap: 12px;
      margin-bottom: 16px;
    }
    .section-head h2 {
      margin: 0;
      font-family: var(--serif);
      font-size: clamp(1.45rem, 2.5vw, 1.95rem);
      font-weight: 600;
      letter-spacing: -0.015em;
    }
    .section-note {
      margin: 0;
      font-size: 0.88rem;
      color: var(--ink-muted);
    }

    .workbench {
      display: grid;
      grid-template-columns: minmax(280px, 340px) minmax(0, 1fr);
      gap: 24px;
      align-items: start;
    }

    .rail {
      display: grid;
      gap: 10px;
    }
    .rail-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
    }
    .rail-label {
      font-family: var(--mono);
      font-size: 0.78rem;
      font-weight: 600;
      color: var(--ink-muted);
    }

    .scenario-list {
      display: grid;
      gap: 8px;
    }
    .scenario-btn {
      width: 100%;
      min-height: 44px;
      text-align: left;
      padding: 12px 14px;
      background: var(--surface);
      color: var(--ink);
      border: 1px solid var(--border-strong);
      border-radius: 2px;
      font-family: var(--sans);
      display: grid;
      gap: 5px;
    }
    .scenario-btn:hover { background: var(--surface-alt); }
    .scenario-btn:active { border-color: var(--ink); }
    .scenario-btn[aria-pressed="true"] {
      border-color: var(--accent);
      border-left: 4px solid var(--accent);
      padding-left: 11px;
      background: var(--surface);
    }
    .sc-top {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 10px;
    }
    .sc-title {
      font-weight: 600;
      font-size: 0.92rem;
      line-height: 1.3;
    }
    .sc-summary {
      font-size: 0.82rem;
      color: var(--ink-muted);
      line-height: 1.45;
    }

    .status-tag {
      flex: none;
      font-family: var(--mono);
      font-size: 0.72rem;
      font-weight: 600;
      padding: 2px 6px;
      border-radius: 2px;
      border: 1px solid currentColor;
    }
    .status-tag.safe { color: var(--safe-ink); background: var(--safe-bg); }
    .status-tag.warn { color: var(--warn-ink); background: var(--warn-bg); }
    .status-tag.danger { color: var(--danger-ink); background: var(--danger-bg); }

    /* Right audit dossier sheet */
    .dossier {
      background: var(--surface);
      border: 1px solid var(--border-strong);
      border-top: 3px solid var(--ink);
      padding: clamp(16px, 2.5vw, 26px);
      min-width: 0;
    }

    .state-box {
      padding: 28px 16px;
      border: 1px dashed var(--border-strong);
      background: var(--surface-alt);
      display: grid;
      gap: 10px;
      justify-items: start;
    }
    .state-box h3 {
      margin: 0;
      font-family: var(--serif);
      font-size: 1.25rem;
    }
    .state-box p {
      margin: 0;
      color: var(--ink-muted);
      font-size: 0.92rem;
      max-width: 56ch;
    }

    .verdict-header {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: start;
      gap: 16px;
      padding-bottom: 18px;
      border-bottom: 2px solid var(--ink);
    }
    .verdict-stamp {
      display: inline-block;
      font-family: var(--mono);
      font-size: clamp(1.05rem, 2vw, 1.3rem);
      font-weight: 600;
      letter-spacing: 0.06em;
      padding: 6px 14px;
      border: 2px solid currentColor;
      outline: 1px solid currentColor;
      outline-offset: 2px;
      border-radius: 2px;
    }
    .verdict-stamp.safe_to_sign { color: var(--safe-ink); background: var(--safe-bg); }
    .verdict-stamp.review_required { color: var(--warn-ink); background: var(--warn-bg); }
    .verdict-stamp.do_not_sign { color: var(--danger-ink); background: var(--danger-bg); }

    .verdict-explanation {
      margin: 14px 0 0;
      font-size: 0.96rem;
      color: var(--ink);
      max-width: 64ch;
    }

    .score-ledger {
      text-align: right;
      border-left: 1px solid var(--border);
      padding-left: 16px;
      min-width: 132px;
    }
    .score-label {
      font-family: var(--mono);
      font-size: 0.74rem;
      color: var(--ink-muted);
    }
    .score-value {
      font-family: var(--mono);
      font-size: 1.75rem;
      font-weight: 600;
      line-height: 1.15;
    }
    .score-level {
      font-family: var(--mono);
      font-size: 0.78rem;
      color: var(--ink-muted);
    }

    .subhead {
      margin: 22px 0 10px;
      padding-bottom: 6px;
      border-bottom: 1px solid var(--border);
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 10px;
    }
    .subhead h3 {
      margin: 0;
      font-size: 0.92rem;
      font-weight: 600;
    }
    .subhead span {
      font-family: var(--mono);
      font-size: 0.78rem;
      color: var(--ink-muted);
    }

    /* Ledger table for Balance Changes and Counterparties */
    .table-wrap {
      width: 100%;
      overflow-x: auto;
    }
    table.ledger {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.875rem;
    }
    table.ledger th {
      text-align: left;
      font-family: var(--mono);
      font-size: 0.74rem;
      font-weight: 600;
      color: var(--ink-muted);
      background: var(--surface-alt);
      padding: 8px 10px;
      border-bottom: 1px solid var(--border-strong);
    }
    table.ledger td {
      padding: 10px;
      border-bottom: 1px solid var(--border);
      vertical-align: top;
    }
    table.ledger td.num, table.ledger th.num { text-align: right; white-space: nowrap; }
    .delta-out { color: var(--danger-ink); font-weight: 600; }
    .delta-in { color: var(--safe-ink); font-weight: 600; }
    .addr-full { font-family: var(--mono); font-size: 0.8rem; word-break: break-all; }
    .meta-sub { font-family: var(--mono); font-size: 0.76rem; color: var(--ink-muted); margin-top: 2px; }

    /* Operations and Findings registers (flat typographic rows, not cards) */
    .register {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .register li {
      padding: 10px 0;
      border-bottom: 1px solid var(--border);
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      font-size: 0.9rem;
    }
    .register li:last-child { border-bottom: none; }
    .reg-main { min-width: 0; }
    .reg-code {
      font-family: var(--mono);
      font-size: 0.78rem;
      color: var(--ink-muted);
      margin-top: 2px;
      word-break: break-word;
    }

    .sim-strip {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      border: 1px solid var(--border);
      background: var(--surface-alt);
    }
    .sim-cell {
      padding: 10px 12px;
      border-right: 1px solid var(--border);
    }
    .sim-cell:last-child { border-right: none; }
    .sim-k { font-family: var(--mono); font-size: 0.72rem; color: var(--ink-muted); }
    .sim-v { font-family: var(--mono); font-size: 0.88rem; font-weight: 600; margin-top: 2px; word-break: break-word; }

    .revert-alert {
      margin-top: 12px;
      padding: 12px 14px;
      background: var(--danger-bg);
      color: var(--danger-ink);
      border: 1px solid var(--danger-ink);
      font-family: var(--mono);
      font-size: 0.82rem;
      word-break: break-word;
    }

    /* Action buttons */
    .actions {
      margin-top: 20px;
      padding-top: 16px;
      border-top: 1px solid var(--border);
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
    }
    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-height: 44px;
      padding: 0 16px;
      border-radius: 4px;
      font-family: var(--sans);
      font-size: 0.9rem;
      font-weight: 600;
      border: 1px solid var(--border-strong);
      background: var(--surface);
      color: var(--ink);
    }
    .btn:hover { background: var(--surface-alt); }
    .btn:active { border-color: var(--ink); }
    .btn-accent {
      background: var(--accent);
      color: var(--accent-ink);
      border-color: var(--accent);
    }
    .btn-accent:hover { filter: brightness(0.92); background: var(--accent); }
    .btn-accent:active { filter: brightness(0.85); }

    .raw-box {
      margin-top: 14px;
      border: 1px solid var(--border-strong);
      background: var(--surface-alt);
    }
    .raw-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 6px 12px;
      border-bottom: 1px solid var(--border);
      font-family: var(--mono);
      font-size: 0.78rem;
      color: var(--ink-muted);
    }
    .raw-pre {
      margin: 0;
      padding: 14px;
      font-family: var(--mono);
      font-size: 0.8rem;
      line-height: 1.55;
      overflow-x: auto;
      max-height: 420px;
      white-space: pre-wrap;
      word-break: break-word;
    }
    .hidden { display: none !important; }

    /* Section 3: Full-width Live 402 Probe band (distinct composition from workbench) */
    .probe-band {
      margin-top: 44px;
      padding: clamp(20px, 3vw, 30px);
      background: var(--surface);
      border: 1px solid var(--border-strong);
      border-top: 2px solid var(--ink);
    }
    .probe-grid {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
      gap: 24px;
      align-items: start;
      margin-top: 14px;
    }
    .field-label {
      display: block;
      font-weight: 600;
      font-size: 0.88rem;
      margin-bottom: 6px;
    }
    .field-help {
      margin: 0 0 10px;
      font-size: 0.85rem;
      color: var(--ink-muted);
    }
    .xdr-input {
      width: 100%;
      min-height: 92px;
      padding: 10px 12px;
      border: 1px solid var(--border-strong);
      border-radius: 2px;
      background: var(--bg);
      color: var(--ink);
      font-family: var(--mono);
      font-size: 0.82rem;
      resize: vertical;
    }

    /* Section 4: Protocol Flow + Verification Inputs (2-part editorial split, no 4-card grid) */
    .protocol-section {
      margin-top: 48px;
      padding-top: 28px;
      border-top: 2px solid var(--ink);
      display: grid;
      grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr);
      gap: clamp(24px, 4vw, 48px);
      align-items: start;
    }
    .protocol-section h2 {
      margin: 0 0 8px;
      font-family: var(--serif);
      font-size: clamp(1.35rem, 2.3vw, 1.8rem);
      font-weight: 600;
    }
    .protocol-lede {
      margin: 0 0 18px;
      color: var(--ink-muted);
      font-size: 0.94rem;
    }
    .flow-list {
      margin: 0;
      padding: 0;
      list-style: none;
      counter-reset: flow;
    }
    .flow-list li {
      counter-increment: flow;
      display: grid;
      grid-template-columns: 36px minmax(0, 1fr);
      gap: 12px;
      padding: 12px 0;
      border-top: 1px solid var(--border);
    }
    .flow-list li::before {
      content: "0" counter(flow);
      font-family: var(--mono);
      font-size: 0.82rem;
      font-weight: 600;
      color: var(--accent);
      padding-top: 2px;
    }
    .flow-title { font-weight: 600; font-size: 0.95rem; margin-bottom: 3px; }
    .flow-desc { font-size: 0.88rem; color: var(--ink-muted); margin: 0; }

    .check-dl {
      margin: 0;
      border-top: 1px solid var(--border);
    }
    .check-dl dt {
      font-weight: 600;
      font-size: 0.94rem;
      padding-top: 12px;
    }
    .check-dl dd {
      margin: 4px 0 0;
      padding-bottom: 12px;
      border-bottom: 1px solid var(--border);
      font-size: 0.88rem;
      color: var(--ink-muted);
    }

    /* Compact Colophon Footer (not a 4-column template footer) */
    footer {
      margin-top: 56px;
      padding-top: 20px;
      border-top: 1px solid var(--border-strong);
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: flex-start;
      gap: 20px;
      font-size: 0.86rem;
      color: var(--ink-muted);
    }
    .footer-meta { max-width: 58ch; display: grid; gap: 6px; }
    .footer-links { display: flex; flex-wrap: wrap; gap: 8px; }
    .footer-links a {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      padding: 0 12px;
      border: 1px solid var(--border-strong);
      border-radius: 4px;
      text-decoration: none;
      color: var(--ink);
      background: var(--surface);
      font-size: 0.85rem;
      font-weight: 500;
    }
    .footer-links a:hover { background: var(--surface-alt); }

    /* Tablet breakpoint (content-driven: where 2-col workbench gets tight) */
    @media (max-width: 1020px) {
      .opening { grid-template-columns: 1fr; }
      .workbench { grid-template-columns: 1fr; }
      .scenario-list { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .probe-grid, .protocol-section { grid-template-columns: 1fr; }
    }

    /* Mobile breakpoint (where 2-col scenario list & desktop nav break) */
    @media (max-width: 720px) {
      .masthead-inner { gap: 8px; }
      .brand-group { gap: 8px; }
      .wordmark { font-size: 1.5rem; }
      .net-long { display: none; }
      .net-short { display: inline; }
      .primary-nav { display: none; }
      .mobile-nav { display: block; }
      .theme-btn, .mobile-nav summary { padding: 0 11px; font-size: 0.84rem; }
      .scenario-list { grid-template-columns: 1fr; }
      .sim-strip { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .sim-cell:nth-child(2) { border-right: none; }
      .sim-cell:nth-child(1), .sim-cell:nth-child(2) { border-bottom: 1px solid var(--border); }
      .verdict-header { grid-template-columns: 1fr; }
      .score-ledger {
        border-left: none;
        border-top: 1px solid var(--border);
        padding-left: 0;
        padding-top: 10px;
        text-align: left;
        width: 100%;
      }
      .actions .btn { flex: 1 1 140px; }
    }
  </style>
</head>
<body>
  <a class="skip-link" href="#audit-bench">Skip to audit workbench</a>

  <div class="page">
    <header class="masthead">
      <div class="masthead-inner">
        <div class="brand-group">
          <a class="wordmark" href="#audit-bench">Tilik</a>
          <span class="net-label"><span class="net-long">${safeNet}</span><span class="net-short">${shortNet}</span></span>
        </div>

        <div class="nav-wrap">
          <nav class="primary-nav" aria-label="Primary">
            <a href="#audit-bench">Workbench</a>
            <a href="#probe">402 Probe</a>
            <a href="#protocol">x402 Flow</a>
            <a href="/openapi.json" target="_blank" rel="noopener">OpenAPI</a>
            <a href="https://github.com/mathfha/tilik-xdr-guard" target="_blank" rel="noopener">GitHub</a>
          </nav>

          <details class="mobile-nav" id="mobileNav">
            <summary aria-label="Open navigation menu">Menu</summary>
            <div class="mobile-drawer">
              <a href="#audit-bench">Workbench</a>
              <a href="#probe">402 Probe</a>
              <a href="#protocol">x402 Flow</a>
              <a href="/openapi.json" target="_blank" rel="noopener">OpenAPI spec</a>
              <a href="/agent.json" target="_blank" rel="noopener">Agent card</a>
              <a href="https://github.com/mathfha/tilik-xdr-guard" target="_blank" rel="noopener">GitHub repo</a>
            </div>
          </details>

          <button class="theme-btn" id="themeToggle" type="button" aria-pressed="false">Dark mode</button>
        </div>
      </div>
    </header>

    <section class="opening" aria-labelledby="page-title">
      <div class="opening-copy">
        <h1 id="page-title">Inspect every Stellar transaction before your agent signs.</h1>
        <p>
          Tilik decodes Stellar TransactionEnvelope XDR payloads, executes Soroban contracts through
          live Soroban RPC simulation, checks destination accounts on Horizon, and returns one verdict
          (<code>safe_to_sign</code>, <code>review_required</code>, or <code>do_not_sign</code>).
          Agents pay <code>${safePrice} USDC</code> per audit at <code>POST ${safeRoute}</code> over x402.
        </p>
      </div>

      <aside class="spec-sheet" aria-label="Service configuration">
        <h2>SERVICE RECORD</h2>
        <dl class="spec-list">
          <div class="spec-item"><dt>Paid endpoint</dt><dd>POST ${safeRoute}</dd></div>
          <div class="spec-item"><dt>Price per call</dt><dd>${safePrice} USDC (x402 exact)</dd></div>
          <div class="spec-item"><dt>Active network</dt><dd>${safeNet}</dd></div>
          <div class="spec-item"><dt>Settlement payTo</dt><dd>${safePayTo}</dd></div>
        </dl>
      </aside>
    </section>

    <main id="audit-bench" class="bench-section">
      <div class="section-head">
        <h2>Pre-Sign Audit Workbench</h2>
        <p class="section-note">Select a live testnet scenario below to run Soroban RPC simulation and Horizon checks.</p>
      </div>

      <div class="workbench">
        <div class="rail">
          <div class="rail-head">
            <span class="rail-label">TESTNET PRESET SCENARIOS</span>
            <button class="btn" id="clearBtn" type="button" style="min-height:44px;padding:0 12px;font-size:0.8rem">Clear dossier</button>
          </div>
          <div class="scenario-list" id="scenarios" role="group" aria-label="Audit scenarios"></div>
        </div>

        <section class="dossier" aria-label="Audit dossier output" aria-live="polite">
          <div id="dossierBody">
            <div class="state-box">
              <h3>Loading live testnet simulation</h3>
              <p>Contacting Stellar testnet Soroban RPC and Horizon for the initial preset.</p>
            </div>
          </div>

          <div class="actions" id="dossierActions">
            <button class="btn btn-accent" id="rerunBtn" type="button">Re-run live check</button>
            <button class="btn" id="toggleJsonBtn" type="button" aria-expanded="false" aria-controls="rawJsonBox">Show raw JSON</button>
            <button class="btn" id="copyJsonBtn" type="button">Copy JSON</button>
          </div>

          <div class="raw-box hidden" id="rawJsonBox">
            <div class="raw-bar">
              <span>Live JSON audit response</span>
              <span id="rawStatus">Ready</span>
            </div>
            <pre class="raw-pre" id="rawJsonPre"></pre>
          </div>
        </section>
      </div>
    </main>

    <section id="probe" class="probe-band" aria-labelledby="probe-heading">
      <div class="section-head" style="margin-bottom:0">
        <h2 id="probe-heading">Live HTTP 402 Challenge Probe</h2>
        <p class="section-note">Custom XDR audits require x402 payment. Send an unpaid probe to inspect the live payment-required header.</p>
      </div>

      <div class="probe-grid">
        <div>
          <label class="field-label" for="customXdr">Stellar TransactionEnvelope XDR (base64, optional)</label>
          <p class="field-help">Leave empty to send a minimal unpaid request, or paste any base64 XDR envelope.</p>
          <textarea class="xdr-input" id="customXdr" placeholder="Paste base64 Stellar TransactionEnvelope XDR, or leave blank"></textarea>
          <div class="actions" style="border-top:none;margin-top:12px;padding-top:0">
            <button class="btn btn-accent" id="probeBtn" type="button">Request HTTP 402 quote from POST ${safeRoute}</button>
          </div>
        </div>

        <div class="raw-box" style="margin-top:0">
          <div class="raw-bar">
            <span id="probeState">Waiting for probe</span>
            <button class="btn" id="copyProbeBtn" type="button" style="min-height:44px;padding:0 12px;font-size:0.8rem" disabled>Copy quote</button>
          </div>
          <pre class="raw-pre" id="probeOut">Click "Request HTTP 402 quote" to call POST ${safeRoute} without a payment-signature header and decode the live x402 v2 challenge.</pre>
        </div>
      </div>
    </section>

    <section id="protocol" class="protocol-section" aria-labelledby="protocol-heading">
      <div>
        <h2 id="protocol-heading">How x402 settles each audit</h2>
        <p class="protocol-lede">No user accounts and no API keys. Payment happens inside the HTTP request cycle.</p>
        <ol class="flow-list">
          <li>
            <div>
              <div class="flow-title">Agent calls <code>POST ${safeRoute}</code></div>
              <p class="flow-desc">Submits an unsigned Stellar XDR envelope along with optional policy limits (expected recipient, max USDC, forbidden operations).</p>
            </div>
          </li>
          <li>
            <div>
              <div class="flow-title">Tilik replies <code>402 Payment Required</code></div>
              <p class="flow-desc">The <code>payment-required</code> header quotes ${safePrice} USDC on ${safeNet}, the USDC contract address, and the pinned <code>payTo</code> recipient.</p>
            </div>
          </li>
          <li>
            <div>
              <div class="flow-title">Agent retries with signed payment proof</div>
              <p class="flow-desc">The facilitator verifies the payment authorization before Tilik runs Soroban simulation and Horizon checks.</p>
            </div>
          </li>
          <li>
            <div>
              <div class="flow-title">Settlement only on HTTP 200</div>
              <p class="flow-desc">Valid audits settle once on Stellar and return the verdict. Malformed XDR or invalid policy payloads return HTTP 400 and are never charged.</p>
            </div>
          </li>
        </ol>
      </div>

      <div>
        <h2>Four inputs behind every verdict</h2>
        <p class="protocol-lede">Each audit combines static envelope decoding with live chain state.</p>
        <dl class="check-dl">
          <dt>Envelope structure (local SDK)</dt>
          <dd>Decodes classic, FeeBump, and Soroban operations, flags account merges, masterWeight zero lockouts, high fees, and unbounded timebounds.</dd>
          <dt>Live Soroban VM simulation</dt>
          <dd>Calls <code>simulateTransaction</code> on Stellar Soroban RPC to catch on-chain reverts, resource fees, and hidden inner-contract asset transfers.</dd>
          <dt>Horizon counterparty state</dt>
          <dd>Checks destination accounts on Horizon for funding status, Circle USDC trustlines, multisig signers, and clawback flags.</dd>
          <dt>Caller-defined agent policy</dt>
          <dd>Evaluates both static operations and simulated transfers against your expected recipient, USDC cap, allowed contracts, and max expiration.</dd>
        </dl>
      </div>
    </section>

    <footer>
      <div class="footer-meta">
        <div>Demo presets run live against Stellar testnet for inspection. Custom XDR audits run through <code>POST ${safeRoute}</code> over x402.</div>
        <div class="mono">payTo ${safePayTo} | network ${safeNet} | price ${safePrice} USDC</div>
      </div>
      <div class="footer-links">
        <a href="/agent.json" target="_blank" rel="noopener">Agent card</a>
        <a href="/openapi.json" target="_blank" rel="noopener">OpenAPI 3.1</a>
        <a href="/health" target="_blank" rel="noopener">Health check</a>
        <a href="https://github.com/mathfha/tilik-xdr-guard" target="_blank" rel="noopener">GitHub</a>
      </div>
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

    function shortAddr(a) {
      if (!a || a.length < 18) return a || "-";
      return a.slice(0, 8) + "..." + a.slice(-6);
    }

    function tagClass(tag) {
      if (tag === "SAFE") return "safe";
      if (tag === "REVIEW") return "warn";
      return "danger";
    }

    /* Theme toggle with localStorage persistence (R-21, R-34) */
    const rootEl = document.documentElement;
    const themeBtn = document.getElementById("themeToggle");
    function applyTheme(theme) {
      const dark = theme === "dark";
      rootEl.setAttribute("data-theme", dark ? "dark" : "light");
      themeBtn.setAttribute("aria-pressed", dark ? "true" : "false");
      themeBtn.textContent = dark ? "Light mode" : "Dark mode";
    }
    try {
      const paramTheme = new URLSearchParams(window.location.search).get("theme");
      const saved = paramTheme || localStorage.getItem("tilik-theme");
      if (saved === "dark" || saved === "light") applyTheme(saved);
    } catch { /* storage unavailable */ }

    themeBtn.addEventListener("click", () => {
      const next = rootEl.getAttribute("data-theme") === "dark" ? "light" : "dark";
      applyTheme(next);
      try { localStorage.setItem("tilik-theme", next); } catch { /* ignore */ }
    });

    /* Close mobile menu when a link is chosen or Escape is pressed */
    const mobileNav = document.getElementById("mobileNav");
    mobileNav.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => { mobileNav.open = false; });
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && mobileNav.open) mobileNav.open = false;
    });

    const scenariosEl = document.getElementById("scenarios");
    const dossierBody = document.getElementById("dossierBody");
    const rerunBtn = document.getElementById("rerunBtn");
    const clearBtn = document.getElementById("clearBtn");
    const toggleJsonBtn = document.getElementById("toggleJsonBtn");
    const copyJsonBtn = document.getElementById("copyJsonBtn");
    const rawJsonBox = document.getElementById("rawJsonBox");
    const rawJsonPre = document.getElementById("rawJsonPre");
    const rawStatus = document.getElementById("rawStatus");

    function copyText(text, btn) {
      if (!text) return;
      const original = btn.textContent;
      const done = () => {
        btn.textContent = "Copied";
        setTimeout(() => { btn.textContent = original; }, 1400);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done).catch(done);
      } else {
        const ta = document.createElement("textarea");
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand("copy"); } catch { /* ignore */ }
        ta.remove();
        done();
      }
    }

    function setControlsEnabled(enabled) {
      rerunBtn.disabled = !currentPreset;
      toggleJsonBtn.disabled = !enabled;
      copyJsonBtn.disabled = !enabled;
    }

    function renderEmptyState() {
      currentPreset = null;
      lastReport = null;
      rawJsonPre.textContent = "";
      rawJsonBox.classList.add("hidden");
      toggleJsonBtn.setAttribute("aria-expanded", "false");
      toggleJsonBtn.textContent = "Show raw JSON";
      document.querySelectorAll(".scenario-btn").forEach((b) => b.setAttribute("aria-pressed", "false"));
      setControlsEnabled(false);
      dossierBody.innerHTML =
        '<div class="state-box">' +
          '<h3>No audit dossier loaded</h3>' +
          '<p>Choose one of the four live testnet scenarios on the left to run Soroban RPC simulation, Horizon counterparty checks, and policy validation.</p>' +
        '</div>';
    }

    function renderErrorState(presetId, message) {
      lastReport = null;
      rawJsonPre.textContent = "";
      rawJsonBox.classList.add("hidden");
      toggleJsonBtn.setAttribute("aria-expanded", "false");
      setControlsEnabled(false);
      rerunBtn.disabled = false;
      dossierBody.innerHTML =
        '<div class="state-box" role="alert">' +
          '<h3>Simulation request failed</h3>' +
          '<p>Could not complete the live check for <code>' + esc(presetId) + '</code>: ' + esc(String(message ?? "request failed").replace(/\\.+$/, "")) + '. Use "Re-run live check" below to try again.</p>' +
        '</div>';
    }

    function renderReport(data) {
      lastReport = data;
      rawJsonPre.textContent = JSON.stringify(data, null, 2);
      rawStatus.textContent = "HTTP 200";
      setControlsEnabled(true);

      const rec = data.recommendation || "review_required";
      const recText = rec === "safe_to_sign" ? "SAFE TO SIGN" : rec === "do_not_sign" ? "DO NOT SIGN" : "REVIEW REQUIRED";
      const sim = data.simulation || {};
      const ops = data.operations || [];
      const diffs = data.balanceChanges || [];
      const cps = data.counterparties || [];
      const alerts = [
        ...(data.policyViolations || []).map((v) => ({ ...v, group: "POLICY" })),
        ...(data.findings || []).map((f) => ({ ...f, group: "SECURITY" })),
      ];

      const diffsTable = diffs.length
        ? '<div class="table-wrap"><table class="ledger"><thead><tr><th>Account</th><th>Source</th><th class="num">Predicted change</th></tr></thead><tbody>' +
          diffs.map((d) =>
            '<tr>' +
              '<td><div class="addr-full">' + esc(shortAddr(d.address)) + '</div>' +
              (d.contractId ? '<div class="meta-sub">contract ' + esc(shortAddr(d.contractId)) + '</div>' : '') + '</td>' +
              '<td class="mono" style="font-size:0.8rem">' + esc(d.source) + '</td>' +
              '<td class="num mono ' + (d.direction === "out" ? "delta-out" : "delta-in") + '">' + esc(d.delta) + ' ' + esc(d.asset) + '</td>' +
            '</tr>'
          ).join("") +
          '</tbody></table></div>'
        : '<p class="section-note">No asset balance changes predicted (transaction reverted or carries no transfers).</p>';

      const opsList = ops.length
        ? '<ul class="register">' + ops.map((op) =>
            '<li><div class="reg-main"><div>' + esc(op.summary || op.type) + '</div>' +
            '<div class="reg-code">source ' + esc(shortAddr(op.source)) + '</div></div>' +
            '<span class="net-label">' + esc(op.type) + '</span></li>'
          ).join("") + '</ul>'
        : '<p class="section-note">No operations decoded.</p>';

      const alertsList = alerts.length
        ? '<ul class="register">' + alerts.map((a) => {
            const cls = a.severity === "low" ? "warn" : "danger";
            return '<li><div class="reg-main"><div>' + esc(a.message) + '</div>' +
              '<div class="reg-code">' + esc(a.group) + ' / ' + esc(a.code) + '</div></div>' +
              '<span class="status-tag ' + cls + '">' + esc(String(a.severity).toUpperCase()) + '</span></li>';
          }).join("") + '</ul>'
        : '<p class="section-note" style="color:var(--safe-ink);font-weight:500">Zero security findings and zero policy violations.</p>';

      const cpTable = cps.length
        ? '<div class="table-wrap"><table class="ledger"><thead><tr><th>Destination</th><th>Ledger readiness</th><th class="num">Status</th></tr></thead><tbody>' +
          cps.map((c) => {
            const active = c.status === "active";
            const unavailable = c.status === "unavailable";
            const detail = active
              ? 'XLM ' + esc(c.xlmBalance) + ', USDC trustline: ' + (c.hasUsdcTrustline ? 'yes' : 'missing') + ', signers: ' + esc(c.signersCount) + (c.flags && c.flags.authClawbackEnabled ? ', clawback enabled' : '')
              : unavailable
                ? 'Horizon lookup unavailable (' + esc(c.error || "timeout") + ')'
                : 'Account does not exist on ' + esc(data.targetNetwork) + ' (unfunded)';
            const badgeCls = active ? "safe" : unavailable ? "warn" : "danger";
            return '<tr>' +
              '<td class="addr-full">' + esc(c.address) + '</td>' +
              '<td>' + detail + '</td>' +
              '<td class="num"><span class="status-tag ' + badgeCls + '">' + esc(String(c.status || "unknown").toUpperCase()) + '</span></td>' +
            '</tr>';
          }).join("") +
          '</tbody></table></div>'
        : '<p class="section-note">No external Horizon destination checks required for this envelope.</p>';

      const revertHtml = sim.error
        ? '<div class="revert-alert" role="alert"><strong>Soroban VM revert:</strong> ' + esc(sim.error) + '</div>'
        : '';

      dossierBody.innerHTML =
        '<div class="verdict-header">' +
          '<div>' +
            '<span class="verdict-stamp ' + esc(rec) + '">' + recText + '</span>' +
            '<p class="verdict-explanation">' + esc(data.explanation) + '</p>' +
          '</div>' +
          '<div class="score-ledger">' +
            '<div class="score-label">RISK SCORE</div>' +
            '<div class="score-value">' + esc(data.riskScore ?? 0) + ' / 100</div>' +
            '<div class="score-level">' + esc(data.riskLevel || "unknown") + ' risk</div>' +
          '</div>' +
        '</div>' +

        '<div class="subhead"><h3>Predicted Asset Movements</h3><span>' + esc(sim.latestLedger ? "Soroban ledger #" + sim.latestLedger : data.envelopeType || "") + '</span></div>' +
        diffsTable +

        '<div class="subhead"><h3>Soroban Simulation Telemetry</h3><span>' + esc(sim.status || "skipped") + '</span></div>' +
        '<div class="sim-strip">' +
          '<div class="sim-cell"><div class="sim-k">VM status</div><div class="sim-v">' + esc(sim.status || "n/a") + '</div></div>' +
          '<div class="sim-cell"><div class="sim-k">Latest ledger</div><div class="sim-v">' + esc(sim.latestLedger ?? "-") + '</div></div>' +
          '<div class="sim-cell"><div class="sim-k">Resource fee</div><div class="sim-v">' + esc(sim.minResourceFeeXlm ? sim.minResourceFeeXlm + " XLM" : data.feeXlm + " XLM") + '</div></div>' +
          '<div class="sim-cell"><div class="sim-k">Contract events</div><div class="sim-v">' + esc(sim.eventsCount ?? 0) + '</div></div>' +
        '</div>' +
        revertHtml +

        '<div class="subhead"><h3>Findings and Policy Violations</h3><span>' + esc(alerts.length) + ' item(s)</span></div>' +
        alertsList +

        '<div class="subhead"><h3>Decoded Operations</h3><span>' + esc(ops.length) + ' op(s)</span></div>' +
        opsList +

        '<div class="subhead"><h3>Horizon Counterparty Readiness</h3><span>' + esc(data.targetNetwork || "") + '</span></div>' +
        cpTable;
    }

    async function runPreset(id) {
      currentPreset = id;
      document.querySelectorAll(".scenario-btn").forEach((b) => {
        b.setAttribute("aria-pressed", b.dataset.id === id ? "true" : "false");
      });
      setControlsEnabled(false);
      dossierBody.innerHTML =
        '<div class="state-box">' +
          '<h3>Running live simulation</h3>' +
          '<p>Executing Soroban RPC <code>simulateTransaction</code> and Horizon account checks for <code>' + esc(id) + '</code>...</p>' +
        '</div>';
      try {
        const res = await fetch("/demo/audit-xdr", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ preset: id }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || ("HTTP " + res.status));
        renderReport(data);
      } catch (err) {
        renderErrorState(id, err.message);
      }
    }

    PRESETS.forEach((p) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "scenario-btn";
      btn.dataset.id = p.id;
      btn.setAttribute("aria-pressed", "false");
      btn.innerHTML =
        '<div class="sc-top"><span class="sc-title">' + esc(p.title) + '</span>' +
        '<span class="status-tag ' + tagClass(p.tag) + '">' + esc(p.tag) + '</span></div>' +
        '<div class="sc-summary">' + esc(p.summary) + '</div>';
      btn.addEventListener("click", () => runPreset(p.id));
      scenariosEl.appendChild(btn);
    });

    clearBtn.addEventListener("click", renderEmptyState);
    rerunBtn.addEventListener("click", () => { if (currentPreset) runPreset(currentPreset); });
    toggleJsonBtn.addEventListener("click", () => {
      const willShow = rawJsonBox.classList.contains("hidden");
      rawJsonBox.classList.toggle("hidden", !willShow);
      toggleJsonBtn.setAttribute("aria-expanded", willShow ? "true" : "false");
      toggleJsonBtn.textContent = willShow ? "Hide raw JSON" : "Show raw JSON";
    });
    copyJsonBtn.addEventListener("click", () => copyText(rawJsonPre.textContent, copyJsonBtn));

    const probeBtn = document.getElementById("probeBtn");
    const probeOut = document.getElementById("probeOut");
    const probeState = document.getElementById("probeState");
    const copyProbeBtn = document.getElementById("copyProbeBtn");

    copyProbeBtn.addEventListener("click", () => copyText(probeOut.textContent, copyProbeBtn));
    probeBtn.addEventListener("click", async () => {
      probeBtn.disabled = true;
      copyProbeBtn.disabled = true;
      probeState.textContent = "Contacting " + PAID_ROUTE + "...";
      probeOut.textContent = "Sending unpaid POST " + PAID_ROUTE + " to retrieve live x402 quote...";
      try {
        const xdrVal = document.getElementById("customXdr").value.trim();
        const res = await fetch(PAID_ROUTE, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(xdrVal ? { xdr: xdrVal } : { note: "unpaid probe" }),
        });
        const hdr = res.headers.get("payment-required");
        const decoded = hdr ? JSON.parse(atob(hdr)) : null;
        probeState.textContent = "HTTP " + res.status + " Payment Required";
        probeOut.textContent =
          "HTTP " + res.status + " Payment Required (x402 v" + (decoded?.x402Version ?? "2") + ")\\n" +
          JSON.stringify(decoded?.accepts?.[0] ?? {}, null, 2);
        copyProbeBtn.disabled = false;
      } catch (err) {
        probeState.textContent = "Probe failed";
        probeOut.textContent = "Probe error: " + err.message + ". Verify the server is running and retry.";
      } finally {
        probeBtn.disabled = false;
      }
    });

    if (currentPreset) runPreset(currentPreset);
  </script>
</body>
</html>`;
}
