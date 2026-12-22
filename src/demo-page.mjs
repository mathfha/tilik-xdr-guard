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
      const theme = localStorage.getItem("tilik-theme");
      if (theme === "light" || theme === "dark") document.documentElement.style.colorScheme = theme;
    } catch {}
  </script>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500&display=swap">
  <style>
    :root {
      --bg: light-dark(#fff, #0e1117);
      --ink: light-dark(#111827, #f3f4f6);
      --muted: light-dark(#525b6b, #a3acb9);
      --surface: light-dark(#f7f8fa, #161b24);
      --line: light-dark(#dfe3ea, #30394b);
      --accent: light-dark(#2e4ce6, #a2b5ff);
      --green: light-dark(#0e6b47, #6ee7b7);
      --red: light-dark(#b91c2e, #fda4af);
      --mono: "IBM Plex Mono", ui-monospace, monospace;
    }
    *, *::before, *::after { box-sizing: border-box; }
    body { margin: 0; background: var(--bg); color: var(--ink); font: 1rem/1.55 "DM Sans", system-ui, sans-serif; }
    .wrap { width: min(100% - 2rem, 67rem); margin-inline: auto; }
    header { border-bottom: 1px solid var(--line); }
    nav, .evidence { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem 1.25rem; padding-block: .5rem; }
    a { color: var(--accent); text-underline-offset: .2em; }
    nav a, .evidence a, summary { display: inline-flex; align-items: center; min-height: 44px; }
    .wordmark { margin-right: auto; color: var(--ink); font-size: 1.3rem; font-weight: 700; text-decoration: none; }
    main { padding-block: clamp(2rem, 6vw, 5rem) 3rem; }
    .kicker { color: var(--accent); font: 500 .78rem/1.4 var(--mono); text-transform: uppercase; }
    h1 { margin: .35rem 0 1rem; font-size: clamp(2.2rem, 6vw, 4.4rem); line-height: 1; letter-spacing: -.06em; text-wrap: balance; }
    h2 { margin: 0 0 1rem; font-size: 1.25rem; line-height: 1.25; }
    p { margin: 0 0 1rem; }
    .intro { max-width: 56ch; color: var(--muted); }
    .workbench { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.45fr); gap: 1rem; margin-block: 1.75rem; }
    .panel { padding: clamp(1rem, 3vw, 1.65rem); border: 1px solid var(--line); border-radius: 1rem; min-width: 0; }
    .result { background: var(--surface); }
    fieldset { margin: 1rem 0; padding: 0; border: 0; min-width: 0; }
    legend { margin-bottom: .4rem; font-weight: 600; }
    label { min-height: 44px; display: flex; align-items: center; gap: .65rem; }
    input { accent-color: var(--accent); }
    button {
      border: 0; min-height: 44px; padding: .55rem 1.1rem; border-radius: .55rem;
      background: #2e4ce6; color: #fff; font: inherit; font-weight: 600; cursor: pointer;
    }
    button:disabled { opacity: .7; cursor: wait; }
    :focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
    .muted, #status { color: var(--muted); }
    #status { min-height: 1.6em; }
    #verdict { margin-bottom: .5rem; font: 600 1.1rem/1.4 var(--mono); overflow-wrap: anywhere; }
    #verdict[data-result="safe_to_sign"] { color: var(--green); }
    #verdict[data-result="do_not_sign"] { color: var(--red); }
    dl { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .5rem; margin: 1rem 0; }
    dt { color: var(--muted); font-size: .82rem; }
    dd { margin: 0; font-family: var(--mono); overflow-wrap: anywhere; }
    ul { padding-left: 1.2em; overflow-wrap: anywhere; }
    code, pre { font-family: var(--mono); }
    pre { white-space: pre-wrap; overflow-wrap: anywhere; font-size: .82rem; }
    li + li { margin-top: .35rem; }
    summary { cursor: pointer; color: var(--accent); }
    .evidence { border-top: 1px solid var(--line); }
    @media (max-width: 680px) { .workbench { grid-template-columns: minmax(0, 1fr); } }
    @media (prefers-reduced-motion: no-preference) {
      button { transition: scale 120ms ease; }
      button:active:not(:disabled) { scale: .96; }
    }
  </style>
</head>
<body>
  <header>
    <nav class="wrap" aria-label="Primary">
      <a class="wordmark" href="/">Tilik.</a>
      <a href="/">Back to workbench</a>
    </nav>
  </header>
  <main class="wrap">
    <p class="kicker">Stellar testnet · Live RPC</p>
    <h1>Simulate a Soroban transfer</h1>
    <p class="intro">Preview a 0.01 USDC transfer and see how Tilik’s spending policy changes the verdict. This demo is free and uses an unsigned testnet transaction.</p>

    <div class="workbench">
      <form class="panel" id="demo">
        <h2>Test transaction</h2>
        <p class="muted">The example calls <code>transfer</code> on the testnet USDC contract. Pick a spending limit for this audit.</p>
        <fieldset>
          <legend>Spending limit</legend>
          <label><input type="radio" name="scenario" value="standard" checked> 0.05 USDC</label>
          <label><input type="radio" name="scenario" value="restricted"> 0.005 USDC</label>
        </fieldset>
        <button type="submit">Run live simulation</button>
      </form>

      <section class="panel result" aria-labelledby="result-heading">
        <h2 id="result-heading">Audit result</h2>
        <p id="status" role="status">Run the demo to get a verdict from the latest ledger.</p>
        <div id="report" hidden>
          <p id="verdict"></p>
          <dl>
            <div><dt>Latest ledger</dt><dd id="ledger"></dd></div>
            <div><dt>Minimum resource fee</dt><dd id="fee"></dd></div>
          </dl>
          <h2>Predicted balance changes</h2>
          <ul id="changes"></ul>
          <p class="muted" id="balance-note" hidden>Some balance changes could not be predicted.</p>
          <div id="review" hidden>
            <h2>Findings</h2>
            <ul id="findings"></ul>
          </div>
          <details><summary>Inspect report JSON</summary><pre id="json"></pre></details>
        </div>
      </section>
    </div>

    <nav class="evidence" aria-label="Project evidence">
      <a href="https://github.com/wasit-labs/wasit/issues/107">Wasit report</a>
      <a href="https://github.com/mathfha/tilik-xdr-guard/actions/workflows/wasit.yml">CI runs</a>
      <a href="https://github.com/mathfha/tilik-xdr-guard/blob/main/docs/ux-session.md">UX notes</a>
      <a href="https://youtu.be/FmPshlu34DY">Demo video</a>
    </nav>
  </main>
  <script>
    const form = document.getElementById("demo");
    const button = form.querySelector("button");
    const status = document.getElementById("status");
    const report = document.getElementById("report");

    function showList(id, values) {
      const items = values.map((value) => {
        const item = document.createElement("li");
        item.textContent = value;
        return item;
      });
      document.getElementById(id).replaceChildren(...items);
    }

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const preset = new FormData(form).get("scenario");
      const fieldset = form.querySelector("fieldset");
      fieldset.disabled = true;
      button.disabled = true;
      report.hidden = true;
      status.textContent = "Calling Stellar testnet RPC…";
      try {
        const response = await fetch("/soroban-demo/run/" + encodeURIComponent(preset), { method: "POST" });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "The simulation request failed.");
        const verdict = document.getElementById("verdict");
        verdict.textContent = result.recommendation;
        verdict.dataset.result = result.recommendation;
        document.getElementById("ledger").textContent = result.simulation.latestLedger ?? "Unavailable";
        const fee = result.simulation.minResourceFeeXlm;
        document.getElementById("fee").textContent = fee == null ? "Unavailable" : fee + " XLM";
        const balances = result.balanceChanges.map(({ address, delta, asset, source }) =>
          delta + " " + asset + " · " + address.slice(0, 8) + "…" + address.slice(-5) + (source === "fee" ? " (envelope fee)" : ""));
        showList("changes", balances.length ? balances : ["No balance changes reported."]);
        document.getElementById("balance-note").hidden = !result.balanceChangesPartial;
        const findings = [...result.findings, ...result.policyViolations];
        showList("findings", findings.map(({ message }) => message));
        document.getElementById("review").hidden = findings.length === 0;
        document.getElementById("json").textContent = JSON.stringify(result, null, 2);
        report.hidden = false;
        status.textContent = result.simulation.status === "simulated" ? "Simulation completed on testnet." : "Testnet simulation reverted.";
      } catch (error) {
        status.textContent = error instanceof SyntaxError ? "The demo is temporarily unavailable. Try again." : error.message;
      } finally {
        fieldset.disabled = false;
        button.disabled = false;
      }
    });
  </script>
</body>
</html>`;
}
