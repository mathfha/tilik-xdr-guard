// Tilik Pre-Sign Firewall Playground: Clean Gallery Light + Cobalt UI (matching user reference).
// Self-contained: zero build steps, zero extra npm dependencies. All dynamic data HTML-escaped.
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
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,400;0,9..40,500;0,9..40,600;0,9..40,700;1,9..40,400&family=IBM+Plex+Mono:wght@400;500;600&display=swap" rel="stylesheet" />
  <style>
    :root {
      --bg: #FFFFFF;
      --band: #F7F8FA;
      --card: #FFFFFF;
      --card-soft: #F3F5F9;
      --border: #E5E7EB;
      --border-strong: #8B93A1;
      --ink: #111827;
      --ink-muted: #525B6B;
      --cobalt: #2E4CE6;
      --cobalt-hover: #243ECC;
      --cobalt-text: #2E4CE6;
      --cobalt-soft: #EEF2FF;
      --safe-ink: #0E6B47;
      --safe-bg: #E7F8F0;
      --warn-ink: #8A4B00;
      --warn-bg: #FFF5E5;
      --danger-ink: #B91C2E;
      --danger-bg: #FEECEE;
      --shadow-card: 0 12px 32px rgba(17, 24, 39, 0.06);
      --shadow-sm: 0 4px 14px rgba(17, 24, 39, 0.04);
      --sans: "DM Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      --mono: "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    }

    [data-theme="dark"] {
      --bg: #0E1117;
      --band: #131820;
      --card: #161B24;
      --card-soft: #1D2430;
      --border: #262E3D;
      --border-strong: #6B7485;
      --ink: #F3F4F6;
      --ink-muted: #A3ACB9;
      --cobalt: #3B5BFF;
      --cobalt-hover: #4C6AFF;
      --cobalt-text: #7C9AFF;
      --cobalt-soft: #1C2540;
      --safe-ink: #6EE7B7;
      --safe-bg: #0F2920;
      --warn-ink: #FCD34D;
      --warn-bg: #2B200B;
      --danger-ink: #FDA4AF;
      --danger-bg: #2F151A;
      --shadow-card: 0 14px 36px rgba(0, 0, 0, 0.35);
      --shadow-sm: 0 4px 14px rgba(0, 0, 0, 0.25);
    }

    * { box-sizing: border-box; }
    html { scroll-behavior: smooth; font-size: 100%; }
    body {
      margin: 0;
      background: var(--bg);
      color: var(--ink);
      font-family: var(--sans);
      line-height: 1.55;
      -webkit-font-smoothing: antialiased;
      overflow-x: clip;
    }

    a[href], button, summary, label[for] { cursor: pointer; }
    button:disabled, input:disabled, textarea:disabled { cursor: not-allowed; opacity: 0.55; }
    :focus-visible { outline: 2px solid var(--cobalt); outline-offset: 2px; }
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after { transition: none !important; animation: none !important; scroll-behavior: auto !important; }
    }

    a { color: inherit; text-decoration: none; }
    code, pre, .mono { font-family: var(--mono); font-variant-numeric: tabular-nums; }

    .skip-link {
      position: absolute;
      left: -9999px;
      top: 0;
      background: var(--cobalt);
      color: #FFFFFF;
      padding: 12px 16px;
      font-weight: 600;
      z-index: 100;
    }
    .skip-link:focus { left: 16px; top: 12px; }

    .container {
      max-width: 1120px;
      margin: 0 auto;
      padding: 0 clamp(16px, 3vw, 28px);
    }

    /* Top Gallery Header (matches Unic. airy single-row nav) */
    .topbar {
      background: var(--bg);
      border-bottom: 1px solid var(--border);
    }
    .topbar-inner {
      max-width: 1120px;
      margin: 0 auto;
      padding: 14px clamp(16px, 3vw, 28px);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 12px;
      min-width: 0;
    }
    .wordmark {
      font-size: 1.35rem;
      font-weight: 700;
      letter-spacing: -0.03em;
      line-height: 1;
      white-space: nowrap;
    }
    .wordmark-dot { color: var(--cobalt-text); }
    .version-tag {
      font-family: var(--mono);
      font-size: 0.75rem;
      color: var(--ink-muted);
      white-space: nowrap;
    }
    .net-short { display: none; }

    .nav-links {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .nav-links a {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      padding: 0 12px;
      font-size: 0.9rem;
      font-weight: 500;
      color: var(--ink-muted);
      border-radius: 8px;
    }
    .nav-links a:hover { color: var(--ink); background: var(--card-soft); }

    .nav-right {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    /* Buttons matching Unic. rounded-rect Cobalt & crisp bordered Ghost */
    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      min-height: 44px;
      padding: 8px 18px;
      border-radius: 8px;
      font-family: var(--sans);
      font-size: 0.9rem;
      font-weight: 600;
      border: 1px solid var(--border-strong);
      background: var(--card);
      color: var(--ink);
      text-align: center;
      white-space: normal;
      max-width: 100%;
      transition: background 140ms ease, border-color 140ms ease;
    }
    .btn:hover { background: var(--card-soft); }
    .btn:active { border-color: var(--ink); }
    .btn-cobalt {
      background: var(--cobalt);
      color: #FFFFFF;
      border-color: var(--cobalt);
    }
    .btn-cobalt:hover { background: var(--cobalt-hover); border-color: var(--cobalt-hover); }
    .btn-soft {
      background: var(--card-soft);
      border-color: transparent;
      color: var(--ink);
    }
    .btn-soft:hover { background: var(--border); }

    .icon-btn {
      width: 44px;
      height: 44px;
      padding: 0;
      border-radius: 50%;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      background: var(--card);
      color: var(--ink);
      border: 1px solid var(--border);
    }
    .icon-btn:hover { background: var(--card-soft); border-color: var(--border-strong); }

    .mobile-nav { display: none; position: relative; }
    .mobile-nav summary {
      list-style: none;
      min-height: 44px;
      padding: 0 14px;
      border-radius: 8px;
      border: 1px solid var(--border-strong);
      background: var(--card);
      display: inline-flex;
      align-items: center;
      font-size: 0.88rem;
      font-weight: 600;
    }
    .mobile-nav summary::-webkit-details-marker { display: none; }
    .mobile-drawer {
      position: absolute;
      right: 0;
      top: calc(100% + 8px);
      min-width: 210px;
      background: var(--card);
      border: 1px solid var(--border-strong);
      border-radius: 12px;
      box-shadow: var(--shadow-card);
      padding: 8px;
      z-index: 40;
      display: grid;
      gap: 4px;
    }
    .mobile-drawer a {
      display: flex;
      align-items: center;
      min-height: 44px;
      padding: 0 12px;
      border-radius: 8px;
      font-size: 0.92rem;
      font-weight: 500;
    }
    .mobile-drawer a:hover { background: var(--card-soft); }

    /* Centered Hero (exact Unic. proportion and breathing room) */
    .hero {
      text-align: center;
      padding: clamp(44px, 6vw, 72px) 0 clamp(32px, 4.5vw, 48px);
    }
    .hero-kicker {
      font-size: 0.88rem;
      font-weight: 600;
      color: var(--cobalt-text);
      margin: 0 0 12px;
    }
    h1 {
      margin: 0 auto 22px;
      max-width: 22ch;
      font-size: clamp(2.1rem, 4.4vw, 3.2rem);
      font-weight: 700;
      line-height: 1.12;
      letter-spacing: -0.03em;
    }
    .hero-actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 12px;
    }

    /* Featured Hero Showcase Split (mirrors Unic. Galaxy on Earth artwork + bid panel) */
    .featured-split {
      display: grid;
      grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr);
      gap: clamp(24px, 4vw, 48px);
      align-items: center;
      padding-bottom: clamp(44px, 6vw, 72px);
    }
    .featured-split > * {
      min-width: 0;
      max-width: 100%;
    }

    /* Left Visual Verdict Canvas (mirrors the rounded hero showcase square) */
    .verdict-canvas {
      border-radius: 20px;
      padding: clamp(20px, 3vw, 32px);
      min-height: 420px;
      min-width: 0;
      max-width: 100%;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 20px;
      color: #FFFFFF;
      background: #141B2D;
      box-shadow: var(--shadow-card);
      overflow-wrap: anywhere;
    }
    .verdict-canvas.safe_to_sign { background: #0B2E22; }
    .verdict-canvas.review_required { background: #3A2408; }
    .verdict-canvas.do_not_sign { background: #3D1019; }
    .verdict-canvas.neutral { background: #161F33; }

    .canvas-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }
    .canvas-seal {
      font-family: var(--mono);
      font-size: 0.78rem;
      font-weight: 600;
      letter-spacing: 0.06em;
      padding: 5px 11px;
      border-radius: 6px;
      background: rgba(255, 255, 255, 0.14);
      color: #FFFFFF;
    }
    .canvas-ledger {
      font-family: var(--mono);
      font-size: 0.78rem;
      color: rgba(255, 255, 255, 0.82);
    }

    .canvas-center {
      display: grid;
      gap: 14px;
      min-width: 0;
    }
    .canvas-hero-num {
      font-family: var(--mono);
      font-size: clamp(1.45rem, 3.1vw, 2.35rem);
      font-weight: 600;
      line-height: 1.15;
      letter-spacing: -0.02em;
      overflow-wrap: anywhere;
      word-break: break-word;
    }
    .canvas-sub {
      margin: 0;
      font-size: 0.94rem;
      color: rgba(255, 255, 255, 0.88);
      max-width: 44ch;
      overflow-wrap: anywhere;
      word-break: break-word;
    }

    .flow-diagram {
      display: grid;
      gap: 8px;
      padding: 14px;
      border-radius: 12px;
      background: rgba(255, 255, 255, 0.09);
      font-family: var(--mono);
      font-size: 0.78rem;
      min-width: 0;
    }
    .flow-row {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 4px 10px;
      min-width: 0;
    }
    .flow-k { color: rgba(255, 255, 255, 0.76); }
    .flow-v { color: #FFFFFF; text-align: right; word-break: break-all; }

    .canvas-foot {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 10px;
      padding-top: 14px;
      border-top: 1px solid rgba(255, 255, 255, 0.16);
      font-family: var(--mono);
      font-size: 0.76rem;
      color: rgba(255, 255, 255, 0.86);
    }

    /* Right Bid-Style Inspection Panel (mirrors Unic. Creator + Starting Bid + Auction ends in + Place a bid) */
    .inspect-panel {
      display: grid;
      gap: 18px;
      min-width: 0;
      max-width: 100%;
    }
    .panel-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
    }
    .preset-meta {
      display: flex;
      align-items: center;
      gap: 12px;
      min-width: 0;
    }
    .status-avatar {
      width: 42px;
      height: 42px;
      border-radius: 50%;
      flex: none;
      display: grid;
      place-items: center;
      font-family: var(--mono);
      font-size: 0.72rem;
      font-weight: 700;
    }
    .status-avatar.safe { background: var(--safe-bg); color: var(--safe-ink); }
    .status-avatar.warn { background: var(--warn-bg); color: var(--warn-ink); }
    .status-avatar.danger { background: var(--danger-bg); color: var(--danger-ink); }
    .status-avatar.cobalt { background: var(--cobalt-soft); color: var(--cobalt-text); }

    .meta-kicker { font-size: 0.76rem; color: var(--ink-muted); }
    .meta-name { font-size: 0.92rem; font-weight: 600; }

    .cycle-btns {
      display: flex;
      gap: 8px;
    }

    .panel-title {
      margin: 0;
      font-size: clamp(1.45rem, 2.5vw, 1.85rem);
      font-weight: 700;
      letter-spacing: -0.025em;
      line-height: 1.2;
    }
    .panel-subtitle {
      margin: 4px 0 0;
      font-size: 0.88rem;
      color: var(--ink-muted);
    }

    .metric-card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 20px 22px;
      box-shadow: var(--shadow-card);
      display: grid;
      gap: 18px;
      min-width: 0;
      max-width: 100%;
    }
    .metric-top-label { font-size: 0.78rem; color: var(--ink-muted); margin-bottom: 4px; }
    .metric-price-row {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 12px;
      flex-wrap: wrap;
    }
    .metric-big {
      font-size: 1.9rem;
      font-weight: 700;
      letter-spacing: -0.025em;
      line-height: 1.1;
    }
    .metric-unit { font-size: 0.95rem; font-weight: 600; color: var(--ink-muted); margin-left: 4px; }
    .metric-aside { font-family: var(--mono); font-size: 0.85rem; color: var(--ink-muted); }

    .metric-counters {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 12px;
      padding-top: 16px;
      border-top: 1px solid var(--border);
    }
    .counter-val {
      font-family: var(--mono);
      font-size: clamp(0.95rem, 2.6vw, 1.12rem);
      font-weight: 700;
      line-height: 1.2;
      word-break: break-word;
    }
    .counter-lbl { font-size: 0.76rem; color: var(--ink-muted); margin-top: 2px; }

    .stack-actions {
      display: grid;
      gap: 10px;
    }
    .stack-actions .btn { width: 100%; border-radius: 10px; }
    .panel-footnote {
      margin: 0;
      text-align: center;
      font-size: 0.78rem;
      color: var(--ink-muted);
    }

    /* Section 2: Create & Sell style 3-col split with pastel icon tiles */
    .protocol-band {
      padding: clamp(44px, 6vw, 72px) 0;
      border-top: 1px solid var(--border);
    }
    .protocol-grid {
      display: grid;
      grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.5fr);
      gap: clamp(28px, 4vw, 56px);
      align-items: start;
    }
    .sec-kicker { font-size: 0.84rem; font-weight: 600; color: var(--cobalt-text); margin: 0 0 8px; }
    .sec-h2 {
      margin: 0 0 10px;
      font-size: clamp(1.5rem, 2.8vw, 2rem);
      font-weight: 700;
      letter-spacing: -0.025em;
      line-height: 1.18;
    }
    .sec-desc { margin: 0 0 20px; color: var(--ink-muted); font-size: 0.94rem; }

    .steps-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 24px 28px;
    }
    .step-item { display: grid; gap: 8px; align-content: start; }
    .tile-icon {
      width: 40px;
      height: 40px;
      border-radius: 10px;
      display: grid;
      place-items: center;
      font-family: var(--mono);
      font-size: 0.82rem;
      font-weight: 700;
    }
    .tile-blue { background: var(--cobalt-soft); color: var(--cobalt-text); }
    .tile-mint { background: var(--safe-bg); color: var(--safe-ink); }
    .tile-rose { background: var(--danger-bg); color: var(--danger-ink); }
    .tile-amber { background: var(--warn-bg); color: var(--warn-ink); }
    .step-item h3 { margin: 2px 0 0; font-size: 1rem; font-weight: 700; }
    .step-item p { margin: 0; font-size: 0.88rem; color: var(--ink-muted); }

    /* Section 3: Soft Gray Band (mirrors Unic. Best Sellers horizontal cards) */
    .gray-band {
      background: var(--band);
      padding: clamp(44px, 6vw, 68px) 0;
      border-top: 1px solid var(--border);
      border-bottom: 1px solid var(--border);
    }
    .band-head {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: flex-end;
      gap: 14px;
      margin-bottom: 24px;
    }
    .preset-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 14px;
    }
    .preset-card {
      width: 100%;
      min-height: 82px;
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 14px 16px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
      text-align: left;
      color: var(--ink);
      font-family: var(--sans);
      box-shadow: var(--shadow-sm);
      transition: border-color 140ms ease, transform 140ms ease;
    }
    .preset-card:hover { border-color: var(--border-strong); transform: translateY(-1px); }
    .preset-card[aria-pressed="true"] {
      border-color: var(--cobalt);
      box-shadow: 0 0 0 1px var(--cobalt), var(--shadow-card);
    }
    .preset-left { display: flex; align-items: center; gap: 14px; min-width: 0; }
    .preset-copy { min-width: 0; }
    .preset-title { font-weight: 700; font-size: 0.95rem; line-height: 1.3; }
    .preset-sub { font-size: 0.82rem; color: var(--ink-muted); margin-top: 3px; line-height: 1.4; }
    .preset-action {
      width: 34px;
      height: 34px;
      border-radius: 8px;
      flex: none;
      display: grid;
      place-items: center;
      font-family: var(--mono);
      font-size: 0.85rem;
      font-weight: 700;
      background: var(--card-soft);
      color: var(--ink-muted);
    }
    .preset-card[aria-pressed="true"] .preset-action {
      background: var(--cobalt);
      color: #FFFFFF;
    }

    /* Section 4: White Full Dossier & Live 402 Probe Band */
    .dossier-band {
      padding: clamp(44px, 6vw, 72px) 0;
    }
    .dossier-card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 18px;
      padding: clamp(18px, 3vw, 28px);
      box-shadow: var(--shadow-card);
    }

    .state-box {
      padding: 28px 20px;
      border-radius: 12px;
      background: var(--band);
      border: 1px dashed var(--border-strong);
      display: grid;
      gap: 8px;
      justify-items: start;
    }
    .state-box h3 { margin: 0; font-size: 1.1rem; }
    .state-box p { margin: 0; color: var(--ink-muted); font-size: 0.9rem; max-width: 60ch; }

    .detail-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 20px;
      margin-top: 18px;
    }
    .sub-panel {
      background: var(--band);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 16px 18px;
      min-width: 0;
    }
    .sub-panel h3 {
      margin: 0 0 12px;
      font-size: 0.92rem;
      font-weight: 700;
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 8px;
    }
    .sub-hint { font-family: var(--mono); font-size: 0.75rem; font-weight: 500; color: var(--ink-muted); }

    .table-wrap { width: 100%; overflow-x: auto; }
    table.clean-table { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
    table.clean-table th {
      text-align: left;
      font-size: 0.74rem;
      font-weight: 600;
      color: var(--ink-muted);
      padding: 0 8px 8px 0;
      border-bottom: 1px solid var(--border);
    }
    table.clean-table td {
      padding: 9px 8px 9px 0;
      border-bottom: 1px solid var(--border);
      vertical-align: top;
    }
    table.clean-table tr:last-child td { border-bottom: none; }
    table.clean-table .num { text-align: right; padding-right: 0; white-space: nowrap; }
    .delta-out { color: var(--danger-ink); font-weight: 600; }
    .delta-in { color: var(--safe-ink); font-weight: 600; }
    .addr-mono { font-family: var(--mono); font-size: 0.78rem; word-break: break-all; }

    .badge {
      display: inline-block;
      font-family: var(--mono);
      font-size: 0.72rem;
      font-weight: 600;
      padding: 3px 8px;
      border-radius: 6px;
      white-space: nowrap;
    }
    .badge.safe { background: var(--safe-bg); color: var(--safe-ink); }
    .badge.warn { background: var(--warn-bg); color: var(--warn-ink); }
    .badge.danger { background: var(--danger-bg); color: var(--danger-ink); }
    .badge.cobalt { background: var(--cobalt-soft); color: var(--cobalt-text); }

    .list-rows { margin: 0; padding: 0; list-style: none; }
    .list-rows li {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      padding: 10px 0;
      border-bottom: 1px solid var(--border);
      font-size: 0.88rem;
      min-width: 0;
    }
    .list-rows li > div {
      min-width: 0;
      flex: 1 1 auto;
      overflow-wrap: anywhere;
      word-break: break-word;
    }
    .list-rows li .badge { flex: none; }
    .list-rows li:first-child { padding-top: 0; }
    .list-rows li:last-child { border-bottom: none; padding-bottom: 0; }
    .row-sub { font-family: var(--mono); font-size: 0.75rem; color: var(--ink-muted); margin-top: 2px; overflow-wrap: anywhere; word-break: break-word; }

    .revert-banner {
      margin-top: 14px;
      padding: 12px 14px;
      border-radius: 10px;
      background: var(--danger-bg);
      color: var(--danger-ink);
      font-family: var(--mono);
      font-size: 0.8rem;
      word-break: break-word;
    }

    .toolbar {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      padding-bottom: 16px;
      border-bottom: 1px solid var(--border);
    }
    .toolbar-actions { display: flex; flex-wrap: wrap; gap: 8px; }

    .code-box {
      margin-top: 16px;
      border-radius: 12px;
      border: 1px solid var(--border);
      background: var(--band);
      overflow: hidden;
    }
    .code-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 8px 14px;
      border-bottom: 1px solid var(--border);
      font-family: var(--mono);
      font-size: 0.76rem;
      color: var(--ink-muted);
    }
    .code-pre {
      margin: 0;
      padding: 14px;
      font-family: var(--mono);
      font-size: 0.8rem;
      line-height: 1.55;
      overflow-x: auto;
      max-height: 400px;
      white-space: pre-wrap;
      word-break: break-word;
    }
    .hidden { display: none !important; }

    /* Probe Panel */
    .probe-card {
      margin-top: 32px;
      background: var(--band);
      border: 1px solid var(--border);
      border-radius: 18px;
      padding: clamp(20px, 3vw, 28px);
    }
    .probe-grid {
      margin-top: 16px;
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
      gap: 20px;
      align-items: start;
    }
    .field-label { display: block; font-size: 0.88rem; font-weight: 600; margin-bottom: 6px; }
    .field-help { margin: 0 0 10px; font-size: 0.84rem; color: var(--ink-muted); }
    .xdr-textarea {
      width: 100%;
      min-height: 96px;
      padding: 12px 14px;
      border-radius: 10px;
      border: 1px solid var(--border-strong);
      background: var(--card);
      color: var(--ink);
      font-family: var(--mono);
      font-size: 0.82rem;
      resize: vertical;
    }

    /* Footer */
    footer {
      border-top: 1px solid var(--border);
      padding: 28px 0 44px;
      background: var(--bg);
    }
    .footer-inner {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 16px;
      font-size: 0.85rem;
      color: var(--ink-muted);
    }
    .footer-meta { display: grid; gap: 4px; max-width: 60ch; }
    .footer-links { display: flex; flex-wrap: wrap; gap: 8px; }
    .footer-links a {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      padding: 0 12px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: var(--card);
      color: var(--ink);
      font-weight: 500;
    }
    .footer-links a:hover { background: var(--card-soft); border-color: var(--border-strong); }

    /* Tablet reflow */
    @media (max-width: 960px) {
      .featured-split, .protocol-grid, .detail-grid, .probe-grid { grid-template-columns: minmax(0, 1fr); }
      .verdict-canvas { min-height: 320px; }
    }

    /* Mobile reflow */
    @media (max-width: 720px) {
      .nav-links, .desktop-cta { display: none; }
      .mobile-nav { display: block; }
      .net-long { display: none; }
      .net-short { display: inline; }
      .preset-grid, .steps-grid { grid-template-columns: minmax(0, 1fr); }
      .metric-counters { grid-template-columns: repeat(3, minmax(0, 1fr)); }
      .hero-actions .btn { flex: 1 1 150px; }
    }
  </style>
</head>
<body>
  <a class="skip-link" href="#workbench">Skip to audit workbench</a>

  <header class="topbar">
    <div class="topbar-inner">
      <div class="brand">
        <a class="wordmark" href="#workbench">Tilik<span class="wordmark-dot">.</span></a>
        <span class="version-tag"><span class="net-long">${safeNet} · ${safePrice}</span><span class="net-short">${shortNet}</span></span>
      </div>

      <nav class="nav-links" aria-label="Primary">
        <a href="#workbench">Workbench</a>
        <a href="#scenarios">Scenarios</a>
        <a href="#dossier">Dossier</a>
        <a href="#probe">402 Probe</a>
        <a href="/openapi.json" target="_blank" rel="noopener">OpenAPI</a>
      </nav>

      <div class="nav-right">
        <a class="btn btn-cobalt desktop-cta" href="#probe">Probe ${safeRoute}</a>

        <details class="mobile-nav" id="mobileNav">
          <summary aria-label="Open navigation menu">Menu</summary>
          <div class="mobile-drawer">
            <a href="#workbench">Workbench</a>
            <a href="#scenarios">Scenarios</a>
            <a href="#dossier">Full Dossier</a>
            <a href="#probe">402 Probe</a>
            <a href="/openapi.json" target="_blank" rel="noopener">OpenAPI spec</a>
            <a href="https://github.com/mathfha/tilik-xdr-guard" target="_blank" rel="noopener">GitHub repo</a>
          </div>
        </details>

        <button class="icon-btn" id="themeToggle" type="button" aria-pressed="false" aria-label="Switch to dark mode">
          <svg id="themeIcon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>
          </svg>
        </button>
      </div>
    </div>
  </header>

  <main id="workbench">
    <section class="container hero" aria-labelledby="page-title">
      <p class="hero-kicker">Stellar x402 Pre-Sign Firewall</p>
      <h1 id="page-title">Inspect, simulate, and guard every Stellar transaction</h1>
      <div class="hero-actions">
        <a class="btn btn-cobalt" href="#scenarios">Run live audit</a>
        <a class="btn" href="#probe">Request 402 quote</a>
      </div>
    </section>

    <section class="container featured-split" aria-label="Featured live transaction audit" aria-live="polite">
      <div class="verdict-canvas neutral" id="verdictCanvas">
        <div class="canvas-top">
          <span class="canvas-seal" id="canvasSeal">LOADING SIMULATION</span>
          <span class="canvas-ledger" id="canvasLedger">${safeNet}</span>
        </div>
        <div class="canvas-center">
          <div class="canvas-hero-num" id="canvasHeroNum">Contacting Soroban RPC...</div>
          <p class="canvas-sub" id="canvasSub">Simulating the initial testnet preset against Soroban RPC and Stellar Horizon.</p>
          <div class="flow-diagram" id="canvasFlow">
            <div class="flow-row"><span class="flow-k">Endpoint</span><span class="flow-v">POST ${safeRoute}</span></div>
            <div class="flow-row"><span class="flow-k">Settlement</span><span class="flow-v">${safePrice} USDC (x402 exact)</span></div>
            <div class="flow-row"><span class="flow-k">PayTo</span><span class="flow-v">${safePayTo}</span></div>
          </div>
        </div>
        <div class="canvas-foot" id="canvasFoot">
          <span>Soroban VM: pending</span>
          <span>Horizon: pending</span>
        </div>
      </div>

      <div class="inspect-panel">
        <div class="panel-top">
          <div class="preset-meta">
            <div class="status-avatar cobalt" id="panelAvatar">XDR</div>
            <div>
              <div class="meta-kicker">Active Testnet Preset</div>
              <div class="meta-name" id="panelPresetId">safe-x402</div>
            </div>
          </div>
          <div class="cycle-btns">
            <button class="icon-btn" id="prevBtn" type="button" aria-label="Previous scenario">&lt;</button>
            <button class="icon-btn" id="nextBtn" type="button" aria-label="Next scenario">&gt;</button>
          </div>
        </div>

        <div>
          <h2 class="panel-title" id="panelTitle">Valid $0.01 x402 USDC Payment</h2>
          <p class="panel-subtitle" id="panelSubtitle">Simulated live on ${safeNet} via Soroban RPC and Horizon</p>
        </div>

        <div class="metric-card">
          <div>
            <div class="metric-top-label">Pre-sign Risk Score</div>
            <div class="metric-price-row">
              <div><span class="metric-big" id="metricScore">--</span><span class="metric-unit">/ 100</span></div>
              <div class="metric-aside" id="metricRisk">${safePrice} USDC / call</div>
            </div>
          </div>

          <div class="metric-counters">
            <div>
              <div class="counter-val" id="metricLedger">--</div>
              <div class="counter-lbl">Ledger</div>
            </div>
            <div>
              <div class="counter-val" id="metricFee">--</div>
              <div class="counter-lbl">Fee (XLM)</div>
            </div>
            <div>
              <div class="counter-val" id="metricAlerts">--</div>
              <div class="counter-lbl">Alerts</div>
            </div>
          </div>
        </div>

        <div class="stack-actions">
          <button class="btn btn-cobalt" id="rerunBtn" type="button">Re-run live simulation</button>
          <a class="btn btn-soft" href="#dossier">Inspect full dossier and JSON</a>
        </div>
        <p class="panel-footnote">Invalid XDR or policy payloads return HTTP 400 and are never settled on-chain.</p>
      </div>
    </section>

    <section class="protocol-band" id="protocol" aria-labelledby="protocol-heading">
      <div class="container protocol-grid">
        <div>
          <p class="sec-kicker">x402 Payment Protocol</p>
          <h2 class="sec-h2" id="protocol-heading">Guard every agent signature automatically</h2>
          <p class="sec-desc">
            AI agents pay ${safePrice} USDC per check inside the HTTP cycle with no account signup and no API key.
          </p>
          <a class="btn" href="/openapi.json" target="_blank" rel="noopener">View OpenAPI spec</a>
        </div>

        <div class="steps-grid">
          <div class="step-item">
            <div class="tile-icon tile-blue">01</div>
            <h3>Submit unsigned XDR</h3>
            <p>Agent posts a base64 Stellar TransactionEnvelope and optional spending policy to <code>POST ${safeRoute}</code>.</p>
          </div>
          <div class="step-item">
            <div class="tile-icon tile-rose">402</div>
            <h3>Receive 402 quote</h3>
            <p>Tilik returns the x402 v2 challenge quoting ${safePrice} USDC on ${safeNet} and the pinned <code>payTo</code> recipient.</p>
          </div>
          <div class="step-item">
            <div class="tile-icon tile-mint">VM</div>
            <h3>Live Soroban and Horizon</h3>
            <p>Simulates contract calls on Soroban RPC for reverts and hidden drains, and checks recipients on Horizon.</p>
          </div>
          <div class="step-item">
            <div class="tile-icon tile-amber">OK</div>
            <h3>Settle only on HTTP 200</h3>
            <p>Valid audits settle once and return <code>safe_to_sign</code> or <code>do_not_sign</code>. Refused payloads are never charged.</p>
          </div>
        </div>
      </div>
    </section>

    <section class="gray-band" id="scenarios" aria-labelledby="scenarios-heading">
      <div class="container">
        <div class="band-head">
          <div>
            <h2 class="sec-h2" id="scenarios-heading" style="margin-bottom:4px">Live Testnet Scenarios</h2>
            <p class="sec-desc" style="margin:0">Pick any transaction preset to execute live Soroban RPC simulation and Horizon checks.</p>
          </div>
          <button class="btn" id="clearBtn" type="button">Clear dossier</button>
        </div>
        <div class="preset-grid" id="presetGrid" role="group" aria-label="Testnet audit presets"></div>
      </div>
    </section>

    <section class="dossier-band" id="dossier" aria-labelledby="dossier-heading">
      <div class="container">
        <div class="dossier-card">
          <div class="toolbar">
            <div>
              <h2 class="sec-h2" id="dossier-heading" style="margin-bottom:2px;font-size:1.35rem">Full Inspection Dossier</h2>
              <p class="sec-desc" style="margin:0;font-size:0.86rem" id="dossierSub">Detailed asset movements, operations, findings, and Horizon readiness.</p>
            </div>
            <div class="toolbar-actions">
              <button class="btn" id="toggleJsonBtn" type="button" aria-expanded="false" aria-controls="rawJsonBox">Show raw JSON</button>
              <button class="btn" id="copyJsonBtn" type="button">Copy JSON</button>
            </div>
          </div>

          <div id="dossierBody" style="margin-top:18px">
            <div class="state-box">
              <h3>Loading live audit dossier</h3>
              <p>Fetching Soroban RPC simulation and Horizon counterparty data for the active preset.</p>
            </div>
          </div>

          <div class="code-box hidden" id="rawJsonBox">
            <div class="code-bar">
              <span>Live JSON response</span>
              <span id="rawStatus">Ready</span>
            </div>
            <pre class="code-pre" id="rawJsonPre"></pre>
          </div>
        </div>

        <div class="probe-card" id="probe" aria-labelledby="probe-heading">
          <h2 class="sec-h2" id="probe-heading" style="margin-bottom:4px;font-size:1.35rem">Live HTTP 402 Challenge Probe</h2>
          <p class="sec-desc" style="margin:0;font-size:0.88rem">Custom XDR audits run through the paid x402 route. Send an unpaid probe to inspect the live <code>payment-required</code> header.</p>

          <div class="probe-grid">
            <div>
              <label class="field-label" for="customXdr">Stellar TransactionEnvelope XDR (base64, optional)</label>
              <p class="field-help">Leave blank to send a minimal probe, or paste any base64 Stellar XDR.</p>
              <textarea class="xdr-textarea" id="customXdr" placeholder="Paste base64 Stellar TransactionEnvelope XDR, or leave blank"></textarea>
              <div style="margin-top:12px">
                <button class="btn btn-cobalt" id="probeBtn" type="button">Request HTTP 402 quote</button>
              </div>
            </div>

            <div class="code-box" style="margin-top:0;background:var(--card)">
              <div class="code-bar">
                <span id="probeState">Waiting for probe</span>
                <button class="btn" id="copyProbeBtn" type="button" style="min-height:44px;padding:0 12px;font-size:0.8rem" disabled>Copy quote</button>
              </div>
              <pre class="code-pre" id="probeOut">Click "Request HTTP 402 quote" to call POST ${safeRoute} without a payment-signature header and decode the live x402 v2 quote.</pre>
            </div>
          </div>
        </div>
      </div>
    </section>
  </main>

  <footer>
    <div class="container footer-inner">
      <div class="footer-meta">
        <div><strong>Tilik.</strong> Pre-sign Stellar and Soroban transaction firewall over x402. Demo presets run live against Stellar testnet.</div>
        <div class="mono" style="font-size:0.76rem;word-break:break-all">payTo ${safePayTo} | ${safeNet} | ${safePrice} USDC</div>
      </div>
      <div class="footer-links">
        <a href="/agent.json" target="_blank" rel="noopener">Agent card</a>
        <a href="/openapi.json" target="_blank" rel="noopener">OpenAPI 3.1</a>
        <a href="/health" target="_blank" rel="noopener">Health</a>
        <a href="https://github.com/mathfha/tilik-xdr-guard" target="_blank" rel="noopener">GitHub</a>
      </div>
    </div>
  </footer>

  <script>
    const PRESETS = ${presetsJson};
    const PAID_ROUTE = ${JSON.stringify(route)};
    let currentIndex = 0;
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

    function tagTone(tag) {
      if (tag === "SAFE") return "safe";
      if (tag === "REVIEW") return "warn";
      return "danger";
    }

    function tagShort(tag) {
      if (tag === "SAFE") return "OK";
      if (tag === "REVERT") return "ERR";
      if (tag === "BLOCKED") return "TRAP";
      if (tag === "CRITICAL") return "CRIT";
      return String(tag || "XDR").slice(0, 4);
    }

    /* Theme toggle (crescent moon / sun, persisted in localStorage) */
    const rootEl = document.documentElement;
    const themeBtn = document.getElementById("themeToggle");
    const themeIcon = document.getElementById("themeIcon");
    function applyTheme(theme) {
      const dark = theme === "dark";
      rootEl.setAttribute("data-theme", dark ? "dark" : "light");
      themeBtn.setAttribute("aria-pressed", dark ? "true" : "false");
      themeBtn.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
      themeIcon.innerHTML = dark
        ? '<circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line>'
        : '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>';
    }
    try {
      const paramTheme = new URLSearchParams(window.location.search).get("theme");
      const saved = paramTheme || localStorage.getItem("tilik-theme");
      if (saved === "dark" || saved === "light") applyTheme(saved);
    } catch { /* ignore */ }

    themeBtn.addEventListener("click", () => {
      const next = rootEl.getAttribute("data-theme") === "dark" ? "light" : "dark";
      applyTheme(next);
      try { localStorage.setItem("tilik-theme", next); } catch { /* ignore */ }
    });

    /* Mobile nav close on link click or Escape */
    const mobileNav = document.getElementById("mobileNav");
    mobileNav.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => { mobileNav.open = false; });
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && mobileNav.open) mobileNav.open = false;
    });

    const presetGrid = document.getElementById("presetGrid");
    const verdictCanvas = document.getElementById("verdictCanvas");
    const canvasSeal = document.getElementById("canvasSeal");
    const canvasLedger = document.getElementById("canvasLedger");
    const canvasHeroNum = document.getElementById("canvasHeroNum");
    const canvasSub = document.getElementById("canvasSub");
    const canvasFlow = document.getElementById("canvasFlow");
    const canvasFoot = document.getElementById("canvasFoot");
    const panelAvatar = document.getElementById("panelAvatar");
    const panelPresetId = document.getElementById("panelPresetId");
    const panelTitle = document.getElementById("panelTitle");
    const panelSubtitle = document.getElementById("panelSubtitle");
    const metricScore = document.getElementById("metricScore");
    const metricRisk = document.getElementById("metricRisk");
    const metricLedger = document.getElementById("metricLedger");
    const metricFee = document.getElementById("metricFee");
    const metricAlerts = document.getElementById("metricAlerts");
    const dossierBody = document.getElementById("dossierBody");
    const dossierSub = document.getElementById("dossierSub");
    const rerunBtn = document.getElementById("rerunBtn");
    const clearBtn = document.getElementById("clearBtn");
    const prevBtn = document.getElementById("prevBtn");
    const nextBtn = document.getElementById("nextBtn");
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

    function updatePresetSelection(activeId) {
      document.querySelectorAll(".preset-card").forEach((card) => {
        const isOn = card.dataset.id === activeId;
        card.setAttribute("aria-pressed", isOn ? "true" : "false");
        const act = card.querySelector(".preset-action");
        if (act) act.textContent = isOn ? "OK" : "+";
      });
    }

    function setControlsEnabled(enabled) {
      rerunBtn.disabled = !currentPreset;
      toggleJsonBtn.disabled = !enabled;
      copyJsonBtn.disabled = !enabled;
    }

    function renderEmptyState() {
      currentPreset = null;
      lastReport = null;
      updatePresetSelection(null);
      rawJsonPre.textContent = "";
      rawJsonBox.classList.add("hidden");
      toggleJsonBtn.setAttribute("aria-expanded", "false");
      toggleJsonBtn.textContent = "Show raw JSON";
      setControlsEnabled(false);

      verdictCanvas.className = "verdict-canvas neutral";
      canvasSeal.textContent = "NO AUDIT LOADED";
      canvasLedger.textContent = "stellar:testnet";
      canvasHeroNum.textContent = "Select a scenario";
      canvasSub.textContent = "Pick one of the four live testnet presets below to run Soroban RPC simulation and Horizon checks.";
      canvasFlow.innerHTML = '<div class="flow-row"><span class="flow-k">Status</span><span class="flow-v">Idle</span></div>';
      canvasFoot.innerHTML = '<span>Ready to simulate</span><span>POST ' + esc(PAID_ROUTE) + '</span>';

      panelAvatar.className = "status-avatar cobalt";
      panelAvatar.textContent = "IDLE";
      panelPresetId.textContent = "none selected";
      panelTitle.textContent = "No transaction loaded";
      panelSubtitle.textContent = "Choose a scenario card below or click the arrows above";
      metricScore.textContent = "--";
      metricRisk.textContent = "Waiting";
      metricLedger.textContent = "--";
      metricFee.textContent = "--";
      metricAlerts.textContent = "--";
      dossierSub.textContent = "No active dossier.";
      dossierBody.innerHTML =
        '<div class="state-box"><h3>No audit dossier loaded</h3>' +
        '<p>Select one of the four live testnet presets in the Scenarios section above to inspect decoded operations, simulated balance movements, and Horizon readiness.</p></div>';
    }

    function renderErrorState(presetId, message) {
      lastReport = null;
      const cleanMsg = String(message || "request failed").replace(/\\.+$/, "");
      rawJsonPre.textContent = "";
      rawJsonBox.classList.add("hidden");
      toggleJsonBtn.setAttribute("aria-expanded", "false");
      setControlsEnabled(false);
      rerunBtn.disabled = false;

      verdictCanvas.className = "verdict-canvas do_not_sign";
      canvasSeal.textContent = "REQUEST FAILED";
      canvasHeroNum.textContent = "Simulation unreachable";
      canvasSub.textContent = cleanMsg + ". Click Re-run live simulation to retry.";
      dossierBody.innerHTML =
        '<div class="state-box" role="alert"><h3>Simulation request failed</h3>' +
        '<p>Could not complete the live check for <code>' + esc(presetId) + '</code>: ' + esc(cleanMsg) + '. Use "Re-run live simulation" above to try again.</p></div>';
    }

    function renderReport(data, presetId) {
      lastReport = data;
      rawJsonPre.textContent = JSON.stringify(data, null, 2);
      rawStatus.textContent = "HTTP 200";
      setControlsEnabled(true);

      const preset = PRESETS.find((p) => p.id === presetId) || PRESETS[0];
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

      /* Update Hero Visual Canvas */
      verdictCanvas.className = "verdict-canvas " + rec;
      canvasSeal.textContent = "VERDICT: " + recText;
      canvasLedger.textContent = sim.latestLedger ? "Ledger #" + sim.latestLedger : (data.envelopeType || "transaction");

      const nonFeeOut = diffs.filter((d) => d.direction === "out" && d.source !== "fee" && d.source !== "tx_fee");
      const firstOut = nonFeeOut.find((d) => d.asset !== "XLM") || nonFeeOut[0] || null;
      if (sim.status === "reverted") {
        canvasHeroNum.textContent = "VM REVERTED";
      } else if (firstOut) {
        canvasHeroNum.textContent = firstOut.delta + " " + firstOut.asset;
      } else if (alerts[0]) {
        canvasHeroNum.textContent = alerts[0].code;
      } else if (diffs[0]) {
        canvasHeroNum.textContent = diffs[0].delta + " " + diffs[0].asset;
      } else {
        canvasHeroNum.textContent = recText;
      }
      canvasSub.textContent = data.explanation || "";

      const flowRows = [];
      flowRows.push('<div class="flow-row"><span class="flow-k">Source</span><span class="flow-v">' + esc(shortAddr(data.source)) + '</span></div>');
      if (data.x402Payment) {
        flowRows.push('<div class="flow-row"><span class="flow-k">Token Contract</span><span class="flow-v">' + esc(shortAddr(data.x402Payment.contractId)) + (data.x402Payment.isOfficialUsdcSac ? " (Official USDC)" : " (Non-USDC)") + '</span></div>');
        flowRows.push('<div class="flow-row"><span class="flow-k">Recipient</span><span class="flow-v">' + esc(shortAddr(data.x402Payment.to)) + '</span></div>');
      } else if (ops[0]) {
        flowRows.push('<div class="flow-row"><span class="flow-k">Primary Op</span><span class="flow-v">' + esc(ops[0].type) + ' (' + ops.length + ' total)</span></div>');
      }
      if (alerts.length > 0) {
        flowRows.push('<div class="flow-row"><span class="flow-k">Top Blocker</span><span class="flow-v">' + esc(alerts[0].code) + '</span></div>');
      }
      canvasFlow.innerHTML = flowRows.join("");
      canvasFoot.innerHTML =
        '<span>Soroban VM: ' + esc(sim.status || "n/a") + '</span>' +
        '<span>Horizon checks: ' + cps.length + '</span>' +
        '<span>Alerts: ' + alerts.length + '</span>';

      /* Update Right Bid-Style Metric Panel */
      const tone = rec === "safe_to_sign" ? "safe" : rec === "review_required" ? "warn" : "danger";
      panelAvatar.className = "status-avatar " + tone;
      panelAvatar.textContent = rec === "safe_to_sign" ? "SAFE" : rec === "review_required" ? "WARN" : "STOP";
      panelPresetId.textContent = presetId || "custom";
      panelTitle.textContent = preset ? preset.title : "Transaction Audit";
      panelSubtitle.textContent = (data.targetNetwork || "stellar:testnet") + " · " + ops.length + " operation(s)";
      metricScore.textContent = String(data.riskScore ?? 0);
      metricRisk.textContent = (data.riskLevel || "unknown") + " risk";
      metricLedger.textContent = sim.latestLedger ? String(sim.latestLedger) : "static";
      metricFee.textContent = sim.minResourceFeeXlm ? Number(sim.minResourceFeeXlm).toFixed(4) : Number(data.feeXlm || 0).toFixed(4);
      metricAlerts.textContent = String(alerts.length);

      /* Update Full Dossier Section */
      dossierSub.textContent = preset ? preset.title + " (" + recText + ")" : recText;

      const diffsTable = diffs.length
        ? '<div class="table-wrap"><table class="clean-table"><thead><tr><th>Account</th><th>Source</th><th class="num">Change</th></tr></thead><tbody>' +
          diffs.map((d) =>
            '<tr><td class="addr-mono">' + esc(shortAddr(d.address)) + '</td>' +
            '<td class="mono" style="font-size:0.76rem;color:var(--ink-muted)">' + esc(d.source) + '</td>' +
            '<td class="num mono ' + (d.direction === "out" ? "delta-out" : "delta-in") + '">' + esc(d.delta) + ' ' + esc(d.asset) + '</td></tr>'
          ).join("") + '</tbody></table></div>'
        : '<p style="margin:0;color:var(--ink-muted);font-size:0.86rem">No asset movements predicted (reverted or no transfers).</p>';

      const alertsHtml = alerts.length
        ? '<ul class="list-rows">' + alerts.map((a) => {
            const cls = a.severity === "low" ? "warn" : "danger";
            return '<li><div><div>' + esc(a.message) + '</div><div class="row-sub">' + esc(a.group) + ' / ' + esc(a.code) + '</div></div>' +
              '<span class="badge ' + cls + '">' + esc(String(a.severity).toUpperCase()) + '</span></li>';
          }).join("") + '</ul>'
        : '<p style="margin:0;color:var(--safe-ink);font-size:0.88rem;font-weight:600">Zero security findings and zero policy violations.</p>';

      const opsHtml = ops.length
        ? '<ul class="list-rows">' + ops.map((op) =>
            '<li><div><div>' + esc(op.summary || op.type) + '</div><div class="row-sub">source ' + esc(shortAddr(op.source)) + '</div></div>' +
            '<span class="badge cobalt">' + esc(op.type) + '</span></li>'
          ).join("") + '</ul>'
        : '<p style="margin:0;color:var(--ink-muted);font-size:0.86rem">No operations decoded.</p>';

      const cpTable = cps.length
        ? '<div class="table-wrap"><table class="clean-table"><thead><tr><th>Destination</th><th>Readiness</th><th class="num">Status</th></tr></thead><tbody>' +
          cps.map((c) => {
            const active = c.status === "active";
            const unavailable = c.status === "unavailable";
            const detail = active
              ? 'XLM ' + esc(c.xlmBalance) + ', USDC trustline: ' + (c.hasUsdcTrustline ? 'yes' : 'missing') + ', signers: ' + esc(c.signersCount)
              : unavailable
                ? 'Horizon lookup unavailable (' + esc(c.error || "timeout") + ')'
                : 'Account does not exist on ' + esc(data.targetNetwork) + ' (unfunded)';
            const bCls = active ? "safe" : unavailable ? "warn" : "danger";
            return '<tr><td class="addr-mono">' + esc(shortAddr(c.address)) + '</td><td>' + detail + '</td>' +
              '<td class="num"><span class="badge ' + bCls + '">' + esc(String(c.status || "unknown").toUpperCase()) + '</span></td></tr>';
          }).join("") + '</tbody></table></div>'
        : '<p style="margin:0;color:var(--ink-muted);font-size:0.86rem">No external Horizon destination checks required.</p>';

      const revertHtml = sim.error
        ? '<div class="revert-banner" role="alert"><strong>Soroban VM revert:</strong> ' + esc(sim.error) + '</div>'
        : '';

      dossierBody.innerHTML =
        revertHtml +
        '<div class="detail-grid">' +
          '<div class="sub-panel"><h3>Predicted Asset Movements <span class="sub-hint">' + esc(sim.status || "skipped") + '</span></h3>' + diffsTable + '</div>' +
          '<div class="sub-panel"><h3>Findings and Policy Violations <span class="sub-hint">' + alerts.length + ' item(s)</span></h3>' + alertsHtml + '</div>' +
          '<div class="sub-panel"><h3>Decoded Operations <span class="sub-hint">' + esc(data.envelopeType || "") + '</span></h3>' + opsHtml + '</div>' +
          '<div class="sub-panel"><h3>Horizon Counterparty Readiness <span class="sub-hint">' + esc(data.targetNetwork || "") + '</span></h3>' + cpTable + '</div>' +
        '</div>';
    }

    async function runPreset(id) {
      const idx = PRESETS.findIndex((p) => p.id === id);
      if (idx >= 0) currentIndex = idx;
      currentPreset = id;
      updatePresetSelection(id);
      setControlsEnabled(false);

      const preset = PRESETS[currentIndex];
      panelPresetId.textContent = id;
      if (preset) panelTitle.textContent = preset.title;
      verdictCanvas.className = "verdict-canvas neutral";
      canvasSeal.textContent = "SIMULATING LIVE";
      canvasHeroNum.textContent = "Running check...";
      canvasSub.textContent = "Executing Soroban RPC simulateTransaction and Horizon account checks for " + id + "...";
      dossierBody.innerHTML =
        '<div class="state-box"><h3>Running live simulation</h3>' +
        '<p>Contacting Stellar testnet Soroban RPC and Horizon for <code>' + esc(id) + '</code>...</p></div>';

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
        renderErrorState(id, err.message);
      }
    }

    PRESETS.forEach((p, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "preset-card";
      btn.dataset.id = p.id;
      btn.setAttribute("aria-pressed", "false");
      btn.innerHTML =
        '<div class="preset-left">' +
          '<div class="status-avatar ' + tagTone(p.tag) + '">' + esc(tagShort(p.tag)) + '</div>' +
          '<div class="preset-copy">' +
            '<div class="preset-title">' + esc(p.title) + '</div>' +
            '<div class="preset-sub">' + esc(p.summary) + '</div>' +
          '</div>' +
        '</div>' +
        '<span class="preset-action" aria-hidden="true">+</span>';
      btn.addEventListener("click", () => {
        currentIndex = idx;
        runPreset(p.id);
      });
      presetGrid.appendChild(btn);
    });

    prevBtn.addEventListener("click", () => {
      currentIndex = (currentIndex - 1 + PRESETS.length) % PRESETS.length;
      runPreset(PRESETS[currentIndex].id);
    });
    nextBtn.addEventListener("click", () => {
      currentIndex = (currentIndex + 1) % PRESETS.length;
      runPreset(PRESETS[currentIndex].id);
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
