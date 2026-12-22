// Tilik v2 seller routes: free workbench & discovery (/, /agent.json, /health, /openapi.json, /llms.txt)
// and paid pre-sign firewall (POST /audit-xdr).
//
// Invalid requests answer 400 AFTER the payment middleware verifies payment; @x402/express never
// settles answers >= 400 (Wasit X402-11).
import express from "express";
import { paymentMiddlewareFromConfig } from "@x402/express";
import { ExactStellarScheme } from "@x402/stellar/exact/server";
import {
  InvalidXdrError,
  SimulationUnavailableError,
  USDC_SAC,
  auditTransactionXdrLive,
} from "./audit-xdr.mjs";
import { buildOpenApiSpec } from "./openapi.mjs";
import { renderPlaygroundHtml } from "./playground.mjs";
import { DEMO_LIMITS, runSorobanDemo } from "./demo.mjs";
import { renderSorobanDemoHtml } from "./demo-page.mjs";

export const PRICE = "$0.01"; // keep low: mainnet runs spend real USDC
export const LIFETIME_SECONDS = 60; // maxTimeoutSeconds: X402-11 requires 30..300
export const ROUTE = "/audit-xdr";

// Simple in-process guards (no new dependencies): per-IP rate limits and
// a cap on concurrent live audits to protect upstream RPC/Horizon quota.
export function createRateLimiter({ limit, windowMs }) {
  const hits = new Map();
  return (req, res, next) => {
    const now = Date.now();
    const key = req.ip ?? req.socket?.remoteAddress ?? "unknown";
    const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
    if (recent.length >= limit) {
      res.set("Retry-After", String(Math.ceil(windowMs / 1000)));
      return res.status(429).json({ error: "rate limit exceeded; retry later" });
    }
    recent.push(now);
    hits.set(key, recent);
    if (hits.size > 10_000) hits.clear();
    return next();
  };
}

export function createConcurrencyGate(maxConcurrent) {
  let active = 0;
  return async (req, res, next) => {
    if (active >= maxConcurrent) {
      return res.status(429).json({ error: "too many concurrent audits; retry later" });
    }
    active += 1;
    try {
      await next();
    } finally {
      active -= 1;
    }
  };
}

const SECURITY_HEADERS = {
  "Content-Security-Policy":
    "default-src 'self'; script-src 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
    "font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "X-Frame-Options": "DENY",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
};

export function createRoutes({
  facilitatorClient,
  network,
  payTo,
  fetchImpl = globalThis.fetch,
  rpcUrl,
  horizonUrl,
  paidRateLimit = { limit: 120, windowMs: 60_000 },
}) {
  const router = express.Router();
  const paidLimiter = createRateLimiter(paidRateLimit);
  const auditGate = createConcurrencyGate(4);
  const demoLimiter = createRateLimiter({ limit: 8, windowMs: 60_000 });
  const demoGate = createConcurrencyGate(3);
  router.use((_req, res, next) => {
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) res.set(name, value);
    next();
  });
  const openApiSpec = buildOpenApiSpec({ network, payTo, price: PRICE, route: ROUTE, lifetimeSeconds: LIFETIME_SECONDS });
  const playgroundHtml = renderPlaygroundHtml({
    payTo,
    asset: USDC_SAC[network],
    price: PRICE,
    route: ROUTE,
    lifetimeSeconds: LIFETIME_SECONDS,
  });
  const agentCard = {
    name: "Tilik",
    version: "2.0.0",
    service: "tilik-xdr-guard",
    tagline: "Blowfish-style live Soroban simulator & pre-sign XDR firewall for AI agents on Stellar ($0.01 USDC via x402).",
    protocol: "x402",
    network,
    asset: USDC_SAC[network],
    payTo,
    price: PRICE,
    endpoint: `POST ${ROUTE}`,
    discovery: { openapi: "/openapi.json", agentCard: "/agent.json", llmsTxt: "/llms.txt", health: "/health" },
  };
  const llmsTxt = [
    "# Tilik v2 (tilik-xdr-guard)",
    "",
    "> Blowfish-style live Soroban VM simulator and pre-sign XDR firewall for AI agents on Stellar ($0.01 USDC over x402).",
    "",
    "## Paid Endpoint",
    `- POST ${ROUTE}: ${PRICE} USDC (${network}, exact scheme, x402 v2)`,
    `- Asset: ${USDC_SAC[network]}`,
    `- PayTo: ${payTo}`,
    `- Timeout: ${LIFETIME_SECONDS}s`,
    "",
    "## Free Discovery Endpoints",
    "- GET / (HTML playground for browsers, JSON agent card for API clients)",
    "- GET /agent.json (machine-readable agent card)",
    "- GET /openapi.json (OpenAPI 3.1.0 with x-payment-info)",
    "- GET /llms.txt (this summary)",
    "- GET /health (readiness check)",
    "",
    "## Request & Safety Rule",
    '- Body: {"xdr":"<base64 TransactionEnvelope>","targetNetwork":"testnet|pubnet","simulate":true,"policy":{...}}',
    "- Invalid XDRs or unknown fields return HTTP 400 and are never settled (Wasit X402-11).",
    '- Autonomous agents should sign only when recommendation === "safe_to_sign".',
    "",
  ].join("\n");

  // Content-negotiated root: browsers get the interactive playground; API clients & AI agents get JSON discovery.
  router.get("/", (req, res) => {
    const accept = String(req.headers.accept ?? "");
    if (accept.includes("text/html")) {
      return res.type("html").send(playgroundHtml);
    }
    return res.json(agentCard);
  });

  // Always-JSON agent discovery card
  router.get("/agent.json", (_req, res) => res.json(agentCard));

  // Free: plain-text service summary for LLM and coding agents.
  router.get("/llms.txt", (_req, res) => res.type("text/plain; charset=utf-8").send(llmsTxt));

  // Free: Wasit waits for this address before a run (service.ready in wasit.config.json).
  router.get("/health", (_req, res) => res.json({ ok: true, network }));

  // Free: OpenAPI 3.1 discovery document with x-payment-info.
  router.get("/openapi.json", (_req, res) => res.json(openApiSpec));

  router.get("/soroban-demo", (_req, res) => {
    res.type("html").send(renderSorobanDemoHtml());
  });

  // The free demo accepts a preset name only. The server builds and simulates the unsigned testnet envelope.
  router.post("/soroban-demo/run/:scenario", demoLimiter, async (req, res) => {
    res.set("Cache-Control", "no-store");
    const { scenario } = req.params;
    if (!Object.hasOwn(DEMO_LIMITS, scenario)) return res.status(404).json({ error: "Unknown demo preset." });
    try {
      await demoGate(req, res, async () => {
        const report = await runSorobanDemo({
          maxAmountUsdc: DEMO_LIMITS[scenario],
          fetchImpl,
          rpcUrl: network === "stellar:testnet" ? rpcUrl : undefined,
          horizonUrl: network === "stellar:testnet" ? horizonUrl : undefined,
        });
        res.json(report);
      });
    } catch {
      res.status(502).json({ error: "Stellar testnet could not simulate the example. Try again shortly." });
    }
  });

  // Rate-limit paid requests BEFORE x402 verification so invalid payment-signature spam
  // cannot flood the upstream facilitator /verify endpoint.
  router.post(ROUTE, paidLimiter);

  router.use(
    paymentMiddlewareFromConfig(
      {
        [`POST ${ROUTE}`]: {
          accepts: { scheme: "exact", price: PRICE, network, payTo, maxTimeoutSeconds: LIFETIME_SECONDS },
        },
      },
      facilitatorClient,
      [{ network, server: new ExactStellarScheme() }],
    ),
  );

  // Paid: decode, simulate on Soroban RPC, inspect counterparties on Horizon, and security-audit any Stellar XDR.
  router.post(ROUTE, express.json({ limit: "32kb" }), async (req, res, next) => {
    try {
      let report;
      await auditGate(req, res, async () => {
        report = await auditTransactionXdrLive(req.body, {
          defaultNetwork: network,
          fetchImpl,
          rpcUrl,
          horizonUrl,
        });
      });
      if (!report) return undefined; // gate already answered 429, payment not settled
      return res.json({ ...report, network });
    } catch (error) {
      if (error instanceof InvalidXdrError) {
        return res.status(400).json({ error: error.message });
      }
      if (error instanceof SimulationUnavailableError) {
        return res.status(502).json({ error: error.message });
      }
      return next(error);
    }
  });

  // Malformed JSON or oversized payload gets a short JSON error (no stack trace) and is never settled.
  router.use((error, _req, res, _next) => {
    const status = Number.isInteger(error?.status) && error.status >= 400 && error.status < 500 ? error.status : 500;
    res.status(status).json({ error: status === 500 ? "internal error" : "bad request" });
  });

  return router;
}
