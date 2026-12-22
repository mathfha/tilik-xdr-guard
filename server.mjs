// A small x402 seller on Stellar: one paid route, POST /audit-xdr, at $0.01 a call (the route is in src/routes.mjs).
//
// The network is X402_NETWORK (stellar:testnet by default, or stellar:pubnet). The receiving address is read from
// wasit.config.json (pinned.payTo of the environment on that network), so the seller and Wasit always agree.
// The facilitator is OpenZeppelin's Built on Stellar facilitator when OZ_API_KEY is set; it pays the network fee,
// so this server holds no Stellar secret key. On testnet without a key, the public x402.org facilitator is used.
import { createSellerContext } from "./src/app.mjs";
import { LIFETIME_SECONDS, PRICE, ROUTE } from "./src/routes.mjs";
import { SettingsError, readListen } from "./src/settings.mjs";

function stop(message) {
  console.error(`seller: ${message}`);
  process.exit(2);
}

let ctx, listen;
try {
  ctx = createSellerContext(process.env, new URL("./wasit.config.json", import.meta.url));
  listen = readListen(process.env, ctx.network);
} catch (error) {
  if (error instanceof SettingsError) stop(error.message);
  if (error instanceof SyntaxError) stop("wasit.config.json is not valid JSON.");
  throw error;
}

const { app, facilitator, facilitatorClient, network, payTo, environmentName } = ctx;

// Before listening: the facilitator must answer with this key and list this network.
let supported;
try {
  supported = await facilitatorClient.getSupported();
} catch (error) {
  const reason = String(error?.message ?? error).slice(0, 200);
  stop(
    `the facilitator ${facilitator.url} did not answer /supported (${reason}). ` +
      "Is OZ_API_KEY the key for this network? A testnet key does not work on mainnet, and the reverse.",
  );
}
const kind = (supported.kinds ?? []).find((k) => k.network === network && k.scheme === "exact");
if (!kind) stop(`the facilitator ${facilitator.url} does not list ${network} with the exact scheme.`);
console.log(
  `seller: facilitator ${facilitator.name}, ${facilitator.url}: ${network} exact, x402 v${kind.x402Version}, ` +
    `fees sponsored: ${kind.extra?.areFeesSponsored === true ? "yes" : "no"}`,
);

if (listen.host === "0.0.0.0") {
  console.log("seller: HOST=0.0.0.0 exposes this server on all interfaces; put it behind TLS/a reverse proxy in production.");
}
const server = app.listen(listen.port, listen.host, () => {
  console.log(
    `seller ready on http://${listen.host}:${listen.port}${ROUTE} (POST, ${PRICE}, ${network}, ` +
      `lifetime ${LIFETIME_SECONDS} s); payTo ${payTo} (pinned in wasit.config.json: ${environmentName})`,
  );
});
server.headersTimeout = 15_000;
server.requestTimeout = 30_000;
server.timeout = 30_000;
