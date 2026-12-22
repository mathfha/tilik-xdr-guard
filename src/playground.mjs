// Tilik Pre-Sign Firewall Web UI: Clean Gallery Light + Cobalt interface.
// Self-contained: zero build steps, zero extra npm dependencies, zero canned demo presets.
function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function shortAddrServer(addr) {
  const s = String(addr ?? "");
  if (s.length < 18) return s || "-";
  return `${s.slice(0, 8)}...${s.slice(-6)}`;
}

const STELLAR_LOGO_PATH =
  "M12.003 1.716c-1.37 0-2.7.27-3.948.78A10.18 10.18 0 0 0 2.66 7.901a10.136 10.136 0 0 0-.797 3.954c0 .258.01.516.027.775a1.942 1.942 0 0 1-1.055 1.88L0 14.934v1.902l2.463-1.26.072-.032v.005l.77-.39.758-.385.066-.039 14.807-7.56 1.666-.847 3.392-1.732V2.694L17.792 5.86 3.744 13.025l-.104.055-.017-.115a8.286 8.286 0 0 1-.071-1.105c0-2.255.88-4.377 2.474-5.977a8.462 8.462 0 0 1 2.71-1.82 8.513 8.513 0 0 1 3.2-.654h.067a8.41 8.41 0 0 1 4.09 1.055l1.628-.83.126-.066a10.11 10.11 0 0 0-5.845-1.853zM24 7.143 5.047 16.808l-1.666.847L0 19.382v1.902l3.282-1.671 2.91-1.485 14.058-7.153.105-.055.016.115c.05.369.072.743.072 1.11 0 2.255-.88 4.383-2.475 5.978a8.461 8.461 0 0 1-2.71 1.82 8.305 8.305 0 0 1-3.2.654h-.06c-1.441 0-2.86-.369-4.102-1.061l-.066.033-1.683.857c.594.418 1.232.776 1.903 1.062a10.11 10.11 0 0 0 3.947.797 10.09 10.09 0 0 0 7.17-2.975 10.136 10.136 0 0 0 2.969-7.18c0-.259-.005-.523-.027-.781a1.942 1.942 0 0 1 1.055-1.88L24 9.044z";

function stellarMark(size = 16) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style="display:block;flex:none"><path d="${STELLAR_LOGO_PATH}"/></svg>`;
}

export function renderPlaygroundHtml({ payTo, asset = "", price, route, lifetimeSeconds = 60 }) {
  const safePayTo = escapeHtml(payTo);
  const safeShortPayTo = escapeHtml(shortAddrServer(payTo));
  const safeShortAsset = escapeHtml(shortAddrServer(asset));
  const safePrice = escapeHtml(price);
  const safeRoute = escapeHtml(route);
  const safeTtl = escapeHtml(String(lifetimeSeconds));

  const requestExample = JSON.stringify(
    {
      xdr: "<base64 Stellar TransactionEnvelope XDR>",
      simulate: true,
      policy: {
        expectedPayTo: payTo,
        maxAmountUsdc: 0.05,
        maxFeeXlm: 0.01,
        forbidOps: ["accountMerge", "setOptions"],
        requireMaxTimeSeconds: 300,
      },
    },
    null,
    2,
  );

  return `<!DOCTYPE html>
<html lang="en" data-theme="light">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="color-scheme" content="light dark" />
  <title>Tilik: Pre-Sign Stellar Transaction Firewall</title>
  <link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='%232E4CE6'%3E%3Cpath d='${encodeURIComponent(STELLAR_LOGO_PATH)}'/%3E%3C/svg%3E" />
  <script>
    try {
      var t = new URLSearchParams(location.search).get("theme") || localStorage.getItem("tilik-theme");
      if (t === "dark" || t === "light") document.documentElement.setAttribute("data-theme", t);
    } catch (e) {}
  </script>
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

    /* Top Gallery Header */
    .topbar {
      background: var(--bg);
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
    .brand { display: flex; align-items: center; gap: 12px; min-width: 0; }
    .wordmark {
      display: inline-flex;
      align-items: center;
      min-width: 44px;
      min-height: 44px;
      font-size: 1.35rem;
      font-weight: 700;
      letter-spacing: -0.03em;
      line-height: 1;
      white-space: nowrap;
    }
    .wordmark-dot { color: var(--cobalt-text); }
    .stellar-lockup {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding-left: 14px;
      border-left: 1px solid var(--border);
      font-size: 0.94rem;
      font-weight: 600;
      color: var(--ink);
      white-space: nowrap;
    }

    .nav-links { display: flex; align-items: center; gap: 6px; }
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

    .nav-right { display: flex; align-items: center; gap: 8px; }

    /* Buttons */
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
      flex: none;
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
    .icon-btn:active { border-color: var(--ink); }

    .mobile-nav { display: none; position: relative; flex: none; }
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
      white-space: nowrap;
    }
    .mobile-nav summary::-webkit-details-marker { display: none; }
    .mobile-drawer {
      position: absolute;
      right: 0;
      top: calc(100% + 8px);
      min-width: 210px;
      max-width: calc(100vw - 32px);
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
    .mobile-drawer a:hover, .mobile-drawer a:active { background: var(--card-soft); }

    /* Centered Hero (keep .container horizontal padding via padding-block!) */
    .hero {
      text-align: center;
      padding-block: clamp(32px, 6vw, 72px) clamp(28px, 4.5vw, 48px);
    }
    .hero-kicker {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-wrap: wrap;
      gap: 8px;
      font-size: 0.94rem;
      font-weight: 600;
      color: var(--cobalt-text);
      margin: 0 0 12px;
    }
    h1 {
      margin: 0 auto 22px;
      max-width: 22ch;
      font-size: clamp(1.75rem, 4.6vw, 3.2rem);
      font-weight: 700;
      line-height: 1.12;
      letter-spacing: -0.03em;
      text-wrap: balance;
    }
    .hero-actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 12px;
    }

    /* Featured Endpoint Showcase Split */
    .featured-split {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: clamp(24px, 3.5vw, 40px);
      align-items: stretch;
      padding-bottom: clamp(44px, 6vw, 72px);
    }
    .featured-split > * { min-width: 0; max-width: 100%; }

    .verdict-canvas {
      border-radius: 20px;
      padding: clamp(24px, 3vw, 32px);
      height: 100%;
      min-height: 420px;
      min-width: 0;
      max-width: 100%;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 22px;
      color: #FFFFFF;
      background: #141B2D;
      box-shadow: var(--shadow-card);
      overflow-wrap: anywhere;
    }
    .verdict-canvas.verified { background: #0B2E22; }
    .verdict-canvas.error { background: #3D1019; }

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
      display: inline-flex;
      align-items: center;
      gap: 8px;
      font-family: var(--mono);
      font-size: 0.82rem;
      color: rgba(255, 255, 255, 0.9);
    }

    .canvas-center { display: grid; gap: 14px; min-width: 0; }
    .canvas-hero-num {
      font-family: var(--mono);
      font-size: clamp(1.45rem, 3.1vw, 2.3rem);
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

    /* Right Endpoint Panel */
    .inspect-panel {
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 18px;
      height: 100%;
      min-width: 0;
      max-width: 100%;
    }
    .inspect-head { display: grid; gap: 14px; }
    .inspect-foot { display: grid; gap: 10px; }
    .preset-meta { display: flex; align-items: center; gap: 12px; min-width: 0; }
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

    .panel-title {
      margin: 0;
      font-size: clamp(1.45rem, 2.5vw, 1.85rem);
      font-weight: 700;
      letter-spacing: -0.025em;
      line-height: 1.2;
    }
    .panel-subtitle { margin: 4px 0 0; font-size: 0.88rem; color: var(--ink-muted); }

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

    .stack-actions { display: grid; gap: 10px; }
    .stack-actions .btn { width: 100%; border-radius: 10px; }
    .panel-footnote {
      margin: 0;
      text-align: center;
      font-size: 0.78rem;
      color: var(--ink-muted);
    }

    /* Section 2: Protocol 3-col split with pastel tiles */
    .protocol-band {
      padding: clamp(44px, 6vw, 72px) 0;
    }
    .protocol-grid {
      display: grid;
      grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.5fr);
      gap: clamp(28px, 4vw, 56px);
      align-items: start;
    }
    .protocol-grid > *, .probe-grid > *, .api-grid > *, .steps-grid > *, .checks-grid > * { min-width: 0; }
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
      width: 44px;
      height: 44px;
      border-radius: 12px;
      display: grid;
      place-items: center;
    }
    .tile-icon svg, .status-avatar svg {
      width: 20px;
      height: 20px;
      display: block;
    }
    .tile-blue { background: var(--cobalt-soft); color: var(--cobalt-text); }
    .tile-mint { background: var(--safe-bg); color: var(--safe-ink); }
    .tile-rose { background: var(--danger-bg); color: var(--danger-ink); }
    .tile-amber { background: var(--warn-bg); color: var(--warn-ink); }
    .step-item h3 { margin: 2px 0 0; font-size: 1rem; font-weight: 700; }
    .step-item p { margin: 0; font-size: 0.88rem; color: var(--ink-muted); }

    /* Section 3: Soft Gray Band (Firewall Checks) */
    .gray-band {
      background: var(--band);
      padding: clamp(44px, 6vw, 68px) 0;
    }
    .band-head {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: flex-end;
      gap: 14px;
      margin-bottom: 24px;
    }
    .checks-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 14px;
    }
    .check-card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 16px 18px;
      display: flex;
      align-items: flex-start;
      gap: 14px;
      box-shadow: var(--shadow-sm);
      min-width: 0;
    }
    .check-copy { min-width: 0; }
    .check-title { font-weight: 700; font-size: 0.96rem; line-height: 1.3; margin: 0; }
    .check-sub { font-size: 0.85rem; color: var(--ink-muted); margin: 4px 0 0; line-height: 1.45; }

    /* Section 4: White 402 Probe & API Band */
    .probe-band { padding: clamp(44px, 6vw, 72px) 0; }
    .probe-card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 18px;
      padding: clamp(20px, 3vw, 28px);
      box-shadow: var(--shadow-card);
    }
    .probe-grid {
      margin-top: 18px;
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
      gap: 20px;
      align-items: start;
    }
    .field-label { display: block; font-size: 0.88rem; font-weight: 600; margin-bottom: 6px; }
    .field-help { margin: 0 0 10px; font-size: 0.84rem; color: var(--ink-muted); }
    .xdr-textarea {
      width: 100%;
      min-height: 112px;
      padding: 12px 14px;
      border-radius: 10px;
      border: 1px solid var(--border-strong);
      background: var(--band);
      color: var(--ink);
      font-family: var(--mono);
      font-size: 0.82rem;
      resize: vertical;
    }
    .btn-row { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 12px; }

    .code-box {
      border-radius: 12px;
      border: 1px solid var(--border);
      background: var(--band);
      overflow: hidden;
      min-width: 0;
    }
    .code-bar {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 8px 10px;
      padding: 8px 14px;
      border-bottom: 1px solid var(--border);
      font-family: var(--mono);
      font-size: 0.76rem;
      color: var(--ink-muted);
    }
    .code-bar > span { min-width: 0; overflow-wrap: anywhere; }
    .code-bar .btn { white-space: nowrap; flex: none; }
    .code-pre {
      margin: 0;
      padding: 14px;
      font-family: var(--mono);
      font-size: 0.8rem;
      line-height: 1.55;
      overflow-x: auto;
      max-height: 360px;
      white-space: pre-wrap;
      word-break: break-word;
    }

    .api-card {
      margin-top: 28px;
      background: var(--band);
      border: 1px solid var(--border);
      border-radius: 18px;
      padding: clamp(20px, 3vw, 28px);
    }
    .api-grid {
      margin-top: 16px;
      display: grid;
      grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr);
      gap: 20px;
      align-items: start;
    }
    .route-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; }
    .route-item {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 12px 14px;
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 8px 12px;
      min-width: 0;
    }
    .route-item > div { min-width: 0; flex: 1 1 140px; }
    .route-path { font-family: var(--mono); font-size: 0.84rem; font-weight: 600; word-break: break-all; }
    .route-desc { font-size: 0.82rem; color: var(--ink-muted); margin-top: 2px; }
    .badge {
      display: inline-block;
      font-family: var(--mono);
      font-size: 0.72rem;
      font-weight: 600;
      padding: 3px 8px;
      border-radius: 6px;
      white-space: nowrap;
      flex: none;
    }
    .badge.safe { background: var(--safe-bg); color: var(--safe-ink); }
    .badge.cobalt { background: var(--cobalt-soft); color: var(--cobalt-text); }

    /* Footer */
    footer {
      padding: 28px 0 calc(40px + env(safe-area-inset-bottom, 0px));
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
    .footer-meta { display: grid; gap: 4px; max-width: 60ch; min-width: 0; }
    .footer-brand {
      display: flex;
      align-items: flex-start;
      gap: 8px;
    }
    .footer-brand svg { margin-top: 2px; }
    .footer-links { display: flex; flex-wrap: wrap; gap: 8px; }
    .footer-links a {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-height: 44px;
      padding: 0 12px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: var(--card);
      color: var(--ink);
      font-weight: 500;
    }
    .footer-links a:hover, .footer-links a:active { background: var(--card-soft); border-color: var(--border-strong); }

    /* Tablet state (641px - 960px): collapse desktop nav cleanly and stack heavy 2-col splits while keeping 2-col card grids */
    @media (max-width: 960px) {
      .nav-links, .desktop-cta { display: none; }
      .mobile-nav { display: block; }
      .featured-split, .protocol-grid, .probe-grid, .api-grid { grid-template-columns: minmax(0, 1fr); }
      .verdict-canvas { min-height: 0; }
    }

    /* Phone state (<= 640px): distinct mobile scale, compact padding, single-column grids, full-width primary actions, 16px inputs */
    @media (max-width: 640px) {
      .topbar-inner { padding-block: 10px; gap: 10px; }
      .brand { gap: 10px; }
      .wordmark { font-size: 1.24rem; }
      .stellar-lockup { padding-left: 10px; gap: 6px; font-size: 0.88rem; }
      .stellar-lockup svg { width: 22px; height: 22px; }
      .hero { padding-block: 24px 24px; }
      .hero-kicker { font-size: 0.86rem; margin-bottom: 10px; }
      h1 { font-size: clamp(1.65rem, 7vw, 2.15rem); margin-bottom: 18px; }
      .hero-actions { flex-direction: column; align-items: stretch; gap: 10px; }
      .hero-actions .btn { width: 100%; }
      .featured-split { gap: 20px; padding-bottom: 36px; }
      .verdict-canvas { padding: 20px; border-radius: 16px; gap: 16px; }
      .flow-diagram { padding: 12px; font-size: 0.75rem; }
      .canvas-foot { gap: 6px 14px; font-size: 0.74rem; }
      .metric-card { padding: 16px; gap: 14px; border-radius: 14px; }
      .metric-big { font-size: 1.65rem; }
      .metric-counters { gap: 8px; padding-top: 12px; }
      .protocol-band, .gray-band, .probe-band { padding: 36px 0; }
      .protocol-grid { gap: 24px; }
      .protocol-grid > div:first-child .btn, .band-head .btn { width: 100%; }
      .checks-grid, .steps-grid { grid-template-columns: minmax(0, 1fr); gap: 16px; }
      .check-card { padding: 14px 16px; gap: 12px; }
      .probe-card, .api-card { padding: 16px; border-radius: 14px; }
      .api-card { margin-top: 20px; }
      .xdr-textarea { font-size: 1rem; min-height: 104px; }
      .btn-row { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; }
      .btn-row .btn { width: 100%; }
      .code-bar { padding: 8px 10px; font-size: 0.72rem; }
      .code-pre { font-size: 0.78rem; padding: 12px; }
      .footer-inner { align-items: flex-start; }
      .footer-links { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); width: 100%; gap: 8px; }
      .footer-links a { width: 100%; }
    }
  </style>
</head>
<body>
  <a class="skip-link" href="#overview">Skip to main content</a>

  <header class="topbar">
    <div class="topbar-inner">
      <div class="brand">
        <a class="wordmark" href="#overview">Tilik<span class="wordmark-dot">.</span></a>
        <span class="stellar-lockup" aria-label="Built on Stellar">${stellarMark(26)}<span>Stellar</span></span>
      </div>

      <nav class="nav-links" aria-label="Primary">
        <a href="#overview">Overview</a>
        <a href="#protocol">Protocol</a>
        <a href="#checks">Checks</a>
        <a href="/soroban-demo">Soroban demo</a>
        <a href="#api">API</a>
        <a href="/openapi.json" target="_blank" rel="noopener">OpenAPI</a>
      </nav>

      <div class="nav-right">
        <a class="btn btn-cobalt desktop-cta" href="#probe">Probe ${safeRoute}</a>

        <details class="mobile-nav" id="mobileNav">
          <summary aria-label="Open navigation menu">Menu</summary>
          <div class="mobile-drawer">
            <a href="#overview">Overview</a>
            <a href="#protocol">Protocol</a>
            <a href="#checks">Checks</a>
            <a href="/soroban-demo">Soroban demo</a>
            <a href="#probe">Probe ${safeRoute}</a>
            <a href="#api">API</a>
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

  <main id="overview">
    <section class="container hero" aria-labelledby="page-title">
      <p class="hero-kicker">${stellarMark(22)}<span>Stellar x402 Pre-Sign Firewall</span></p>
      <h1 id="page-title">Inspect, simulate, and guard every Stellar transaction</h1>
      <div class="hero-actions">
        <a class="btn btn-cobalt" href="/soroban-demo">Try live Soroban demo <span aria-hidden="true">→</span></a>
        <a class="btn" href="#probe">Request 402 quote</a>
        <a class="btn" href="/openapi.json" target="_blank" rel="noopener">View OpenAPI</a>
      </div>
    </section>

    <section class="container featured-split" aria-label="Paid firewall endpoint overview" aria-live="polite">
      <div class="verdict-canvas" id="heroCanvas">
        <div class="canvas-top">
          <span class="canvas-seal" id="heroSeal">X402 ENDPOINT READY</span>
          <span class="canvas-ledger" id="heroStatus">${stellarMark(24)}<span>POST ${safeRoute}</span></span>
        </div>
        <div class="canvas-center">
          <div class="canvas-hero-num" id="heroAmount">${safePrice} USDC</div>
          <p class="canvas-sub" id="heroSub">Submit any unsigned Stellar TransactionEnvelope XDR over x402 to receive Soroban simulation, balance diffs, Horizon counterparty checks, and a sign or block verdict.</p>
          <div class="flow-diagram" id="heroFlow">
            <div class="flow-row"><span class="flow-k">Endpoint</span><span class="flow-v">POST ${safeRoute}</span></div>
            <div class="flow-row"><span class="flow-k">USDC Asset</span><span class="flow-v">${safeShortAsset}</span></div>
            <div class="flow-row"><span class="flow-k">Recipient</span><span class="flow-v">${safeShortPayTo}</span></div>
            <div class="flow-row"><span class="flow-k">Challenge</span><span class="flow-v" id="heroChallenge">HTTP 402 (exact scheme)</span></div>
          </div>
        </div>
        <div class="canvas-foot" id="heroFoot">
          <span>Soroban RPC simulation</span>
          <span>Horizon checks</span>
          <span>Zero charge on 4xx</span>
        </div>
      </div>

      <div class="inspect-panel">
        <div class="inspect-head">
          <div class="preset-meta">
            <div class="status-avatar cobalt" id="heroAvatar">X402</div>
            <div>
              <div class="meta-kicker">Paid Firewall Route</div>
              <div class="meta-name mono">POST ${safeRoute}</div>
            </div>
          </div>

          <div>
            <h2 class="panel-title">Pre-Sign XDR Audit</h2>
            <p class="panel-subtitle">Pay per verification inside the HTTP request cycle with no signup and no API key.</p>
          </div>
        </div>

        <div class="metric-card">
          <div>
            <div class="metric-top-label">Per-Audit Settlement</div>
            <div class="metric-price-row">
              <div><span class="metric-big">${safePrice}</span><span class="metric-unit">USDC</span></div>
              <div class="metric-aside">x402 exact</div>
            </div>
          </div>

          <div class="metric-counters">
            <div>
              <div class="counter-val">${safeTtl}s</div>
              <div class="counter-lbl">Quote TTL</div>
            </div>
            <div>
              <div class="counter-val">32 KB</div>
              <div class="counter-lbl">Max Body</div>
            </div>
            <div>
              <div class="counter-val">0</div>
              <div class="counter-lbl">Fee on 4xx</div>
            </div>
          </div>
        </div>

        <div class="inspect-foot">
          <div class="stack-actions">
            <button class="btn btn-cobalt" id="heroProbeBtn" type="button">Request HTTP 402 quote</button>
            <a class="btn btn-soft" href="#probe">Test with custom XDR</a>
          </div>
          <p class="panel-footnote">Invalid XDR or policy payloads return HTTP 400 and are never settled on-chain.</p>
        </div>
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
            <div class="tile-icon tile-blue" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="12" y1="18" x2="12" y2="12"/><polyline points="9 15 12 12 15 15"/></svg>
            </div>
            <h3>1. Send unsigned XDR</h3>
            <p>Agent sends a Stellar transaction and optional spending rules to <code>POST ${safeRoute}</code>.</p>
          </div>
          <div class="step-item">
            <div class="tile-icon tile-rose" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/></svg>
            </div>
            <h3>2. Get 402 payment quote</h3>
            <p>Tilik replies with an x402 quote asking for ${safePrice} USDC to the pinned <code>payTo</code> wallet.</p>
          </div>
          <div class="step-item">
            <div class="tile-icon tile-mint" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>
            </div>
            <h3>3. Simulate and verify</h3>
            <p>Dry-runs smart contracts on Soroban RPC and inspects the destination wallet on Horizon.</p>
          </div>
          <div class="step-item">
            <div class="tile-icon tile-amber" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><polyline points="9 12 11 14 15 10"/></svg>
            </div>
            <h3>4. Pay only on valid audit</h3>
            <p>Settles once on HTTP 200 and returns <code>safe_to_sign</code> or <code>do_not_sign</code>. Invalid requests cost $0.</p>
          </div>
        </div>
      </div>
    </section>

    <section class="gray-band" id="checks" aria-labelledby="checks-heading">
      <div class="container">
        <div class="band-head">
          <div>
            <h2 class="sec-h2" id="checks-heading" style="margin-bottom:4px">What Tilik Checks</h2>
            <p class="sec-desc" style="margin:0">Every ${safePrice} audit runs four security checks before telling an AI agent to sign or block.</p>
          </div>
          <a class="btn" href="/agent.json" target="_blank" rel="noopener">Agent discovery JSON</a>
        </div>

        <div class="checks-grid">
          <div class="check-card">
            <div class="status-avatar safe" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><line x1="9" y1="1" x2="9" y2="4"/><line x1="15" y1="1" x2="15" y2="4"/><line x1="9" y1="20" x2="9" y2="23"/><line x1="15" y1="20" x2="15" y2="23"/><line x1="20" y1="9" x2="23" y2="9"/><line x1="20" y1="14" x2="23" y2="14"/><line x1="1" y1="9" x2="4" y2="9"/><line x1="1" y1="14" x2="4" y2="14"/></svg>
            </div>
            <div class="check-copy">
              <h3 class="check-title">Simulate Before Signing</h3>
              <p class="check-sub">Dry-runs smart contracts on Soroban to catch failed transactions and hidden fund drains before your key signs.</p>
            </div>
          </div>

          <div class="check-card">
            <div class="status-avatar cobalt" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>
            </div>
            <div class="check-copy">
              <h3 class="check-title">Exact Balance Preview</h3>
              <p class="check-sub">Shows how much USDC, XLM, and network fee will leave or enter each wallet if the transaction executes.</p>
            </div>
          </div>

          <div class="check-card">
            <div class="status-avatar warn" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><polyline points="17 11 19 13 23 9"/></svg>
            </div>
            <div class="check-copy">
              <h3 class="check-title">Recipient Wallet Check</h3>
              <p class="check-sub">Verifies on Stellar Horizon that the destination wallet is active, can receive USDC, and has no risky flags.</p>
            </div>
          </div>

          <div class="check-card">
            <div class="status-avatar danger" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
            </div>
            <div class="check-copy">
              <h3 class="check-title">Spending Limits and Rules</h3>
              <p class="check-sub">Blocks transactions that break your agent rules, such as wrong recipient, over-budget spend, or account takeover.</p>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="probe-band" id="probe" aria-labelledby="probe-heading">
      <div class="container">
        <div class="probe-card">
          <h2 class="sec-h2" id="probe-heading" style="margin-bottom:4px;font-size:1.35rem">HTTP 402 Challenge Probe</h2>
          <p class="sec-desc" style="margin:0;font-size:0.9rem">Send an unpaid request to <code>POST ${safeRoute}</code> to verify the <code>payment-required</code> header and x402 v2 settlement terms.</p>

          <div class="probe-grid">
            <div>
              <label class="field-label" for="customXdr">Stellar TransactionEnvelope XDR (base64, optional)</label>
              <p class="field-help">Leave blank for a minimal unpaid probe, or paste your base64 Stellar XDR.</p>
              <textarea class="xdr-textarea" id="customXdr" placeholder="Paste base64 Stellar TransactionEnvelope XDR, or leave blank"></textarea>
              <div class="btn-row">
                <button class="btn btn-cobalt" id="probeBtn" type="button">Request HTTP 402 quote</button>
                <button class="btn" id="clearProbeBtn" type="button" disabled>Clear quote</button>
              </div>
            </div>

            <div class="code-box">
              <div class="code-bar">
                <span id="probeState">Waiting for request</span>
                <button class="btn" id="copyProbeBtn" type="button" style="min-height:44px;padding:0 12px;font-size:0.8rem" disabled>Copy quote</button>
              </div>
              <pre class="code-pre" id="probeOut">Click "Request HTTP 402 quote" to call POST ${safeRoute} without a payment-signature header and inspect the decoded x402 v2 quote.</pre>
            </div>
          </div>
        </div>

        <div class="api-card" id="api" aria-labelledby="api-heading">
          <h2 class="sec-h2" id="api-heading" style="margin-bottom:4px;font-size:1.35rem">Agent Integration Reference</h2>
          <p class="sec-desc" style="margin:0;font-size:0.9rem">Machine-readable endpoints and request schema for autonomous x402 buyers.</p>

          <div class="api-grid">
            <div class="code-box" style="background:var(--card)">
              <div class="code-bar">
                <span>POST ${safeRoute} request body</span>
                <button class="btn" id="copySchemaBtn" type="button" style="min-height:44px;padding:0 12px;font-size:0.8rem">Copy schema</button>
              </div>
              <pre class="code-pre" id="schemaPre">${escapeHtml(requestExample)}</pre>
            </div>

            <ul class="route-list">
              <li class="route-item">
                <div>
                  <div class="route-path">POST ${safeRoute}</div>
                  <div class="route-desc">Pre-sign XDR audit, simulation, and policy verdict</div>
                </div>
                <span class="badge cobalt">${safePrice} USDC</span>
              </li>
              <li class="route-item">
                <div>
                  <div class="route-path">GET /agent.json</div>
                  <div class="route-desc">Agent discovery card with pinned asset and payTo</div>
                </div>
                <span class="badge safe">FREE</span>
              </li>
              <li class="route-item">
                <div>
                  <div class="route-path">GET /openapi.json</div>
                  <div class="route-desc">OpenAPI 3.1 schema with x-payment-info</div>
                </div>
                <span class="badge safe">FREE</span>
              </li>
              <li class="route-item">
                <div>
                  <div class="route-path">GET /llms.txt</div>
                  <div class="route-desc">Plain-text summary for LLM and coding agents</div>
                </div>
                <span class="badge safe">FREE</span>
              </li>
              <li class="route-item">
                <div>
                  <div class="route-path">GET /health</div>
                  <div class="route-desc">Service readiness probe</div>
                </div>
                <span class="badge safe">FREE</span>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </section>
  </main>

  <footer>
    <div class="container footer-inner">
      <div class="footer-meta">
        <div class="footer-brand">${stellarMark(22)}<span><strong>Tilik.</strong> Pre-sign Stellar and Soroban transaction firewall over x402.</span></div>
        <div class="mono" style="font-size:0.76rem;word-break:break-all">payTo ${safePayTo} | ${safePrice} USDC</div>
      </div>
      <div class="footer-links">
        <a href="/agent.json" target="_blank" rel="noopener">Agent card</a>
        <a href="/openapi.json" target="_blank" rel="noopener">OpenAPI 3.1</a>
        <a href="/llms.txt" target="_blank" rel="noopener">llms.txt</a>
        <a href="/health" target="_blank" rel="noopener">Health</a>
        <a href="https://github.com/mathfha/tilik-xdr-guard" target="_blank" rel="noopener">GitHub</a>
        <a href="https://youtu.be/FmPshlu34DY" target="_blank" rel="noopener">Demo video</a>
      </div>
    </div>
  </footer>

  <script>
    const PAID_ROUTE = ${JSON.stringify(route)};
    const DEFAULT_PROBE_MSG = 'Click "Request HTTP 402 quote" to call POST ' + PAID_ROUTE + ' without a payment-signature header and inspect the decoded x402 v2 quote.';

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

    const heroCanvas = document.getElementById("heroCanvas");
    const heroSeal = document.getElementById("heroSeal");
    const heroChallenge = document.getElementById("heroChallenge");
    const heroAvatar = document.getElementById("heroAvatar");
    const heroProbeBtn = document.getElementById("heroProbeBtn");
    const probeBtn = document.getElementById("probeBtn");
    const clearProbeBtn = document.getElementById("clearProbeBtn");
    const copyProbeBtn = document.getElementById("copyProbeBtn");
    const probeState = document.getElementById("probeState");
    const probeOut = document.getElementById("probeOut");
    const copySchemaBtn = document.getElementById("copySchemaBtn");
    const schemaPre = document.getElementById("schemaPre");

    copySchemaBtn.addEventListener("click", () => copyText(schemaPre.textContent, copySchemaBtn));
    copyProbeBtn.addEventListener("click", () => copyText(probeOut.textContent, copyProbeBtn));

    function resetProbe() {
      heroCanvas.className = "verdict-canvas";
      heroSeal.textContent = "X402 ENDPOINT READY";
      heroChallenge.textContent = "HTTP 402 (exact scheme)";
      heroAvatar.className = "status-avatar cobalt";
      heroAvatar.textContent = "X402";
      probeState.textContent = "Waiting for request";
      probeOut.textContent = DEFAULT_PROBE_MSG;
      copyProbeBtn.disabled = true;
      clearProbeBtn.disabled = true;
    }

    clearProbeBtn.addEventListener("click", resetProbe);

    async function runProbe(scrollToOutput) {
      heroProbeBtn.disabled = true;
      probeBtn.disabled = true;
      copyProbeBtn.disabled = true;
      clearProbeBtn.disabled = true;
      heroCanvas.className = "verdict-canvas";
      heroSeal.textContent = "REQUESTING QUOTE";
      probeState.textContent = "Contacting " + PAID_ROUTE + "...";
      probeOut.textContent = "Sending unpaid POST " + PAID_ROUTE + " to inspect the payment-required header...";
      if (scrollToOutput) {
        document.getElementById("probe").scrollIntoView({ behavior: "smooth" });
      }
      try {
        const xdrVal = document.getElementById("customXdr").value.trim();
        const res = await fetch(PAID_ROUTE, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(xdrVal ? { xdr: xdrVal } : { note: "unpaid probe" }),
        });
        const hdr = res.headers.get("payment-required");
        let decoded = null;
        if (hdr) {
          try { decoded = JSON.parse(atob(hdr)); } catch { decoded = null; }
        }
        if (res.status !== 402 || !decoded) {
          const bodyText = await res.text().catch(() => "");
          heroCanvas.className = "verdict-canvas error";
          heroSeal.textContent = "UNEXPECTED HTTP " + res.status;
          heroChallenge.textContent = "HTTP " + res.status + " (no valid x402 challenge)";
          heroAvatar.className = "status-avatar danger";
          heroAvatar.textContent = String(res.status);
          probeState.textContent = "HTTP " + res.status + " Error";
          probeOut.textContent =
            "Expected HTTP 402 with a valid payment-required header, received HTTP " + res.status +
            (bodyText ? "\\n" + bodyText : "");
          copyProbeBtn.disabled = false;
          clearProbeBtn.disabled = false;
          return;
        }
        const firstAccept = decoded.accepts?.[0] ?? {};
        heroCanvas.className = "verdict-canvas verified";
        heroSeal.textContent = "HTTP 402 VERIFIED";
        heroChallenge.textContent = "HTTP 402 (x402 v" + (decoded.x402Version ?? "2") + ")";
        heroAvatar.className = "status-avatar safe";
        heroAvatar.textContent = "402";
        probeState.textContent = "HTTP 402 Payment Required";
        probeOut.textContent =
          "HTTP 402 Payment Required (x402 v" + (decoded.x402Version ?? "2") + ")\\n" +
          JSON.stringify(firstAccept, null, 2);
        copyProbeBtn.disabled = false;
        clearProbeBtn.disabled = false;
      } catch (err) {
        heroCanvas.className = "verdict-canvas error";
        heroSeal.textContent = "REQUEST FAILED";
        heroAvatar.className = "status-avatar danger";
        heroAvatar.textContent = "ERR";
        probeState.textContent = "Probe failed";
        probeOut.textContent = "Probe error: " + err.message + ". Verify the server is running and retry.";
        clearProbeBtn.disabled = false;
      } finally {
        heroProbeBtn.disabled = false;
        probeBtn.disabled = false;
      }
    }

    heroProbeBtn.addEventListener("click", () => runProbe(true));
    probeBtn.addEventListener("click", () => runProbe(false));
  </script>
</body>
</html>`;
}
