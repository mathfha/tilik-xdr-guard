import { DEMO_LIMITS, DEMO_TRANSFER_USDC } from "./demo.mjs";

export function renderSorobanDemoHtml() {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light dark">
  <title>Live Soroban demo | Tilik</title>
  <script>
    try {
      const theme = new URLSearchParams(location.search).get("theme") || localStorage.getItem("tilik-theme");
      if (theme === "light" || theme === "dark") document.documentElement.style.colorScheme = theme;
    } catch {}
  </script>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500&display=swap">
  <style>
    :root {
      --bg: light-dark(#f7f8fa, #0e1117);
      --panel: light-dark(#fff, #161b24);
      --inset: light-dark(#f4f6fb, #1d2430);
      --ink: light-dark(#111827, #f3f4f6);
      --muted: light-dark(#525b6b, #a3acb9);
      --line: light-dark(#dfe3ea, #30394b);
      --accent: light-dark(#2e4ce6, #a2b5ff);
      --accent-surface: light-dark(#eef2ff, #1c2540);
      --green: light-dark(#0e6b47, #6ee7b7);
      --green-surface: light-dark(#e7f8f0, #0f2920);
      --red: light-dark(#a72335, #fda4af);
      --red-surface: light-dark(#fef0f1, #2f151a);
      --mono: "IBM Plex Mono", ui-monospace, monospace;
    }
    *, *::before, *::after { box-sizing: border-box; }
    body { margin: 0; background: var(--bg); color: var(--ink); font: 1rem/1.55 "DM Sans", system-ui, sans-serif; }
    .wrap { width: min(100% - 2rem, 68rem); margin-inline: auto; }
    header { background: var(--panel); border-bottom: 1px solid var(--line); }
    nav { display: flex; flex-wrap: wrap; align-items: center; gap: .25rem 1rem; padding-block: .55rem; }
    a { color: var(--accent); text-underline-offset: .2em; }
    nav a { display: inline-flex; align-items: center; min-height: 44px; }
    .wordmark { margin-right: auto; color: var(--ink); font-size: 1.35rem; font-weight: 700; text-decoration: none; }
    .wordmark span { color: var(--accent); }
    .back {
      gap: .55rem; padding-inline: .4rem .65rem; border-radius: .55rem;
      color: var(--muted); font-size: .9rem; font-weight: 600; text-decoration: none;
    }
    .back:hover { background: var(--inset); color: var(--ink); }
    .back-icon {
      display: grid; place-items: center; width: 2rem; height: 2rem;
      border-radius: .45rem; background: var(--accent-surface); color: var(--accent);
      font-size: 1.05rem; line-height: 1;
    }
    main { padding-block: clamp(1.8rem, 5vw, 3.7rem) 2rem; }
    .kicker { color: var(--accent); margin-bottom: .6rem; font: 500 .78rem/1.4 var(--mono); text-transform: uppercase; }
    h1 { margin: 0 0 .8rem; font-size: clamp(2rem, 5.4vw, 3.6rem); line-height: 1.05; letter-spacing: -.045em; text-wrap: balance; }
    h2, h3 { margin: 0; line-height: 1.3; }
    h2 { font-size: 1.25rem; letter-spacing: -.02em; }
    h3 { font-size: .97rem; }
    p { margin: 0; }
    .intro { max-width: 63ch; color: var(--muted); }
    .workbench { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem; margin-block: 1.6rem; }
    .panel {
      padding: clamp(1rem, 2.8vw, 1.6rem); border: 1px solid var(--line);
      border-radius: 1rem; min-width: 0; background: var(--panel);
    }
    #demo, .audit-panel { display: flex; flex-direction: column; }
    .action { margin-top: auto; padding-top: .9rem; }
    .transaction {
      margin-block: .9rem 1rem; padding: .85rem 1rem; border-radius: .65rem; background: var(--accent-surface);
    }
    .transaction-caption, .metric-label { color: var(--muted); font-size: .85rem; }
    .amount { font: 500 clamp(1.4rem, 3.2vw, 1.85rem)/1.35 var(--mono); letter-spacing: -.04em; }
    .amount small { color: var(--accent); font: 500 .88rem var(--mono); letter-spacing: normal; }
    fieldset { margin: 0; padding: 0; border: 0; min-width: 0; }
    legend { margin-bottom: .55rem; padding: 0; font-weight: 600; }
    .options { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .5rem; }
    .option {
      display: flex; align-items: flex-start; gap: .5rem; padding: .6rem;
      min-height: 44px; border: 1px solid var(--line); border-radius: .55rem; cursor: pointer;
    }
    .option:hover, .option:has(:checked) { border-color: var(--accent); background: var(--accent-surface); }
    .option input { flex: none; width: .95rem; height: .95rem; margin: .24em 0 0; accent-color: var(--accent); }
    .option small { display: block; color: var(--muted); font-size: .78rem; }
    button {
      width: 100%; min-height: 44px; padding: .55rem 1.1rem; border: 0; border-radius: .55rem;
      background: #2e4ce6; color: #fff; font: inherit; font-weight: 600; cursor: pointer;
    }
    button:hover:not(:disabled) { background: #243ecc; }
    button:disabled { opacity: .75; cursor: wait; }
    :focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
    .option:has(:focus-visible) { outline: 2px solid var(--accent); outline-offset: 2px; }
    .option input:focus-visible { outline-offset: 2px; }
    .muted, #status { color: var(--muted); }
    #status { margin-top: .3rem; font-size: .88rem; }
    #status[data-error] { color: var(--red); }
    .comparison, .findings { margin-top: 1rem; padding: .95rem 1rem; border-radius: .65rem; background: var(--inset); }
    .comparison-head { display: flex; flex-wrap: wrap; gap: .35rem .8rem; align-items: center; justify-content: space-between; margin-bottom: .7rem; }
    .preview-verdict { font-size: .84rem; font-weight: 600; color: var(--green); }
    .comparison[data-over] .preview-verdict { color: var(--red); }
    .bar-label { display: flex; flex-wrap: wrap; gap: .25rem 1rem; justify-content: space-between; font-size: .87rem; }
    .bar-label output, .bar-label strong { font: 500 .84rem/1.6 var(--mono); }
    .bar { height: .42rem; margin: .32rem 0 .65rem; border-radius: 1rem; background: var(--line); overflow: hidden; }
    .bar span { display: block; height: 100%; border-radius: inherit; background: var(--accent); }
    .comparison[data-over] .bar--transfer span { background: var(--red); }
    .audit-empty {
      flex: 1; display: grid; align-content: center; gap: .7rem; min-height: 12rem;
      margin-top: .9rem; padding: 1rem; border-radius: .65rem; border: 1px dashed var(--line);
      background: var(--inset); color: var(--muted); font-size: .9rem;
    }
    .audit-empty[hidden] { display: none; }
    .audit-empty p { max-width: 30ch; }
    .audit-empty h3 { color: var(--ink); }
    #verdict {
      margin-top: .9rem; padding: .6rem .75rem; border-radius: .55rem; background: var(--inset);
      font-weight: 700; overflow-wrap: anywhere;
    }
    #verdict[data-result="safe_to_sign"] { color: var(--green); background: var(--green-surface); }
    #verdict[data-result="do_not_sign"] { color: var(--red); background: var(--red-surface); }
    dl { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .5rem; margin: .75rem 0 1rem; }
    dl div { padding: .6rem .75rem; border-radius: .5rem; background: var(--inset); }
    dd { margin: 0; font: 500 .88rem/1.45 var(--mono); overflow-wrap: anywhere; }
    ul { padding-left: 1.1rem; margin: .45rem 0 0; overflow-wrap: anywhere; font-size: .88rem; }
    li + li { margin-top: .4rem; }
    #changes { padding: 0; list-style: none; }
    .balance-row { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: .15rem 1rem; padding: .42rem 0; border-bottom: 1px solid var(--line); }
    .balance-row + .balance-row { margin-top: 0; }
    .balance-row strong { font: 500 .86rem/1.5 var(--mono); }
    .balance-row span { color: var(--muted); }
    #balance-note { margin-top: .5rem; font-size: .88rem; }
    pre { padding: .75rem; margin-top: 0; border-radius: .55rem; background: var(--inset); max-height: 16rem; overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere; font: .8rem/1.55 var(--mono); }
    details { margin-top: .65rem; }
    summary { cursor: pointer; color: var(--accent); padding: .65rem 0; min-height: 44px; }
    .evidence { border-top: 1px solid var(--line); font-size: .9rem; }
    .evidence a { color: var(--muted); }
    .evidence a:hover { color: var(--accent); }
    @media (max-width: 720px) {
      .workbench { grid-template-columns: minmax(0, 1fr); }
      .audit-empty { min-height: 8rem; }
    }
    @media (max-width: 360px) { .options { grid-template-columns: minmax(0, 1fr); } }
    @media (prefers-reduced-motion: no-preference) {
      button { transition: scale 120ms ease; }
      button:active:not(:disabled) { scale: .96; }
    }
  </style>
</head>
<body>
  <header>
    <nav class="wrap" aria-label="Primary">
      <a class="wordmark" href="/">Tilik<span>.</span></a>
      <a class="back" href="/" aria-label="Back to workbench"><span class="back-icon" aria-hidden="true">←</span> Workbench</a>
    </nav>
  </header>
  <main class="wrap">
    <p class="kicker">Stellar testnet · Live RPC</p>
    <h1>Simulate a Soroban transfer</h1>
    <p class="intro">Choose a spending limit and see how Tilik evaluates an unsigned transfer. Free to run, and no wallet required.</p>

    <div class="workbench">
      <form class="panel" id="demo">
        <h2>Test transaction</h2>
        <div class="transaction">
          <p class="transaction-caption">USDC contract transfer</p>
          <p class="amount">${DEMO_TRANSFER_USDC} <small>USDC</small></p>
        </div>
        <fieldset>
          <legend>Spending limit</legend>
          <div class="options">
            <label class="option">
              <input type="radio" name="scenario" value="standard" checked>
              <span>${DEMO_LIMITS.standard} USDC <small>Standard</small></span>
            </label>
            <label class="option">
              <input type="radio" name="scenario" value="restricted">
              <span>${DEMO_LIMITS.restricted} USDC <small>Restricted</small></span>
            </label>
          </div>
        </fieldset>
        <div class="comparison" id="preview">
          <div class="comparison-head">
            <h3>Spending preview</h3>
            <span class="preview-verdict" id="preview-verdict">Within limit</span>
          </div>
          <div class="bar-label"><span>Transfer</span><strong>${DEMO_TRANSFER_USDC} USDC</strong></div>
          <div class="bar bar--transfer" aria-hidden="true"><span style="width:${DEMO_TRANSFER_USDC / DEMO_LIMITS.standard * 100}%"></span></div>
          <div class="bar-label"><span>Selected limit</span><output id="selected-limit">${DEMO_LIMITS.standard} USDC</output></div>
          <div class="bar" aria-hidden="true"><span id="limit-bar" style="width:100%"></span></div>
        </div>
        <div class="action"><button type="submit">Run live simulation</button></div>
      </form>

      <section class="panel audit-panel" aria-labelledby="result-heading">
        <h2 id="result-heading">Audit result</h2>
        <p id="status" role="status"></p>
        <div class="audit-empty" id="audit-empty">
          <h3>Ready to simulate</h3>
          <p>The live report will show the ledger, estimated resource fee, and predicted balance changes.</p>
        </div>
        <div id="report" hidden>
          <p id="verdict"></p>
          <dl>
            <div><dt class="metric-label">Latest ledger</dt><dd id="ledger"></dd></div>
            <div><dt class="metric-label">Min. resource fee</dt><dd id="fee"></dd></div>
          </dl>
          <h3>Predicted balance changes</h3>
          <ul id="changes"></ul>
          <p class="muted" id="balance-note" hidden>Some balance changes could not be predicted.</p>
          <div class="findings" id="review" hidden>
            <h3>Findings</h3>
            <ul id="findings"></ul>
          </div>
          <details><summary>Inspect report JSON</summary><pre id="json" tabindex="0" aria-label="Audit report JSON"></pre></details>
        </div>
      </section>
    </div>

    <nav class="evidence" aria-label="Project evidence">
      <a href="https://github.com/wasit-labs/wasit/issues/107">Wasit report</a>
      <a href="https://github.com/mathfha/tilik-xdr-guard/actions/runs/51073451621">Vercel payment test</a>
      <a href="https://github.com/mathfha/tilik-xdr-guard/blob/main/docs/ux-session.md">UX notes</a>
      <a href="https://youtu.be/FmPshlu34DY">Demo video</a>
    </nav>
  </main>
  <script>
    const limits = ${JSON.stringify(DEMO_LIMITS)};
    const transferAmount = ${DEMO_TRANSFER_USDC};
    const form = document.getElementById("demo");
    const fieldset = form.querySelector("fieldset");
    const button = form.querySelector("button");
    const status = document.getElementById("status");
    const preview = document.getElementById("preview");
    const empty = document.getElementById("audit-empty");
    const report = document.getElementById("report");

    function showPreview() {
      const limit = limits[new FormData(form).get("scenario")];
      const over = transferAmount > limit;
      preview.toggleAttribute("data-over", over);
      document.getElementById("preview-verdict").textContent = over ? "Above limit" : "Within limit";
      document.getElementById("selected-limit").textContent = limit + " USDC";
      document.getElementById("limit-bar").style.width = (limit / limits.standard * 100) + "%";
    }

    form.addEventListener("change", () => {
      report.hidden = true;
      empty.hidden = false;
      status.removeAttribute("data-error");
      status.textContent = "";
      showPreview();
    });
    showPreview();

    function showBalances(changes) {
      const list = document.getElementById("changes");
      if (!changes.length) {
        const empty = document.createElement("li");
        empty.textContent = "No balance changes reported.";
        list.replaceChildren(empty);
        return;
      }
      const rows = changes.map(({ address, delta, asset, source }) => {
        const item = document.createElement("li");
        item.className = "balance-row";
        const amount = document.createElement("strong");
        amount.textContent = delta + " " + asset;
        const account = document.createElement("span");
        account.textContent = address.slice(0, 8) + "…" + address.slice(-5) + (source === "fee" ? " · envelope fee" : "");
        item.append(amount, account);
        return item;
      });
      list.replaceChildren(...rows);
    }

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (button.disabled) return;
      const preset = new FormData(form).get("scenario");
      fieldset.disabled = true;
      button.disabled = true;
      button.textContent = "Running simulation…";
      report.hidden = true;
      empty.hidden = false;
      status.removeAttribute("data-error");
      status.textContent = "Calling Stellar testnet RPC…";
      try {
        const response = await fetch("/soroban-demo/run/" + encodeURIComponent(preset), {
          method: "POST",
          signal: AbortSignal.timeout(20000),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "The simulation request failed.");
        const verdict = document.getElementById("verdict");
        const verdictLabels = { safe_to_sign: "Safe to sign", do_not_sign: "Do not sign", review_required: "Review required" };
        verdict.textContent = verdictLabels[result.recommendation] ?? result.recommendation;
        verdict.dataset.result = result.recommendation;
        document.getElementById("ledger").textContent = result.simulation.latestLedger ?? "Unavailable";
        const fee = result.simulation.minResourceFeeXlm;
        document.getElementById("fee").textContent = fee == null ? "Unavailable" : fee + " XLM";
        showBalances(result.balanceChanges);
        document.getElementById("balance-note").hidden = !result.balanceChangesPartial;
        const findings = [...result.findings, ...result.policyViolations].map(({ message }) => {
          const item = document.createElement("li");
          item.textContent = message;
          return item;
        });
        document.getElementById("findings").replaceChildren(...findings);
        document.getElementById("review").hidden = !findings.length;
        document.getElementById("json").textContent = JSON.stringify(result, null, 2);
        empty.hidden = true;
        report.hidden = false;
        status.textContent = result.simulation.status === "reverted" ? "Simulation reverted on Stellar testnet." : "Simulation completed on Stellar testnet.";
      } catch (error) {
        status.setAttribute("data-error", "");
        status.textContent = error instanceof SyntaxError || error.name === "TimeoutError"
          ? "The demo is temporarily unavailable. Try again."
          : error.message;
      } finally {
        fieldset.disabled = false;
        button.disabled = false;
        button.textContent = "Run live simulation";
      }
    });
  </script>
</body>
</html>`;
}
