// Tilik v2 seller routes: free playground & discovery (/, /agent.json, /health, /openapi.json,
// preset-only /demo/audit-xdr) and paid live pre-sign firewall (POST /audit-xdr).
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
import { buildDemoPresetPayload } from "./demo-presets.mjs";
import { buildOpenApiSpec } from "./openapi.mjs";
import { renderPlaygroundHtml } from "./playground.mjs";

export const PRICE = "$0.01"; // keep low: mainnet runs spend real USDC
export const LIFETIME_SECONDS = 60; // maxTimeoutSeconds: X402-11 requires 30..300
export const ROUTE = "/audit-xdr";

// Simple in-process guards (no new dependencies): per-IP rate limits, a short
// demo-preset cache, and a cap on concurrent live audits so the free demo
// cannot be used to burn upstream RPC/Horizon quota.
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

export function createRoutes({ facilitatorClient, network, payTo, fetchImpl = globalThis.fetch, rpcUrl, horizonUrl }) {
  const router = express.Router();
  const demoLimiter = createRateLimiter({ limit: 30, windowMs: 60_000 });
  const paidLimiter = createRateLimiter({ limit: 120, windowMs: 60_000 });
  const auditGate = createConcurrencyGate(4);
  const demoCache = new Map(); // presetId -> { at, report }
  router.use((_req, res, next) => {
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) res.set(name, value);
    next();
  });
  const openApiSpec = buildOpenApiSpec({ network, payTo, price: PRICE, route: ROUTE, lifetimeSeconds: LIFETIME_SECONDS });
  const playgroundHtml = renderPlaygroundHtml({ network, payTo, price: PRICE, route: ROUTE });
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
    discovery: { openapi: "/openapi.json", agentCard: "/agent.json", health: "/health" },
  };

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

  // Free: Wasit waits for this address before a run (service.ready in wasit.config.json).
  router.get("/health", (_req, res) => res.json({ ok: true, network }));

  // Free: OpenAPI 3.1 discovery document with x-payment-info.
  router.get("/openapi.json", (_req, res) => res.json(openApiSpec));

  // Free sandbox ONLY for the 4 built-in preset IDs shown in the Web Playground (never accepts arbitrary XDRs).
  router.post("/demo/audit-xdr", demoLimiter, express.json({ limit: "4kb" }), async (req, res, next) => {
    try {
      const presetId = typeof req.body?.preset === "string" ? req.body.preset.trim() : "";
      const cached = demoCache.get(presetId);
      if (cached && Date.now() - cached.at < 10_000) {
        return res.json({ demoPreset: presetId, ...cached.report, network, cached: true });
      }
      const payload = await buildDemoPresetPayload(presetId, { fetchImpl });
      if (!payload) {
        return res.status(400).json({ error: "unknown demo preset (use POST /audit-xdr over x402 for custom XDRs)" });
      }
      let report;
      await auditGate(req, res, async () => {
        report = await auditTransactionXdrLive(payload, { defaultNetwork: "stellar:testnet", fetchImpl, rpcUrl, horizonUrl });
      });
      if (!report) return undefined; // gate already answered 429
      demoCache.set(presetId, { at: Date.now(), report });
      return res.json({ demoPreset: presetId, ...report, network });
    } catch (error) {
      return next(error);
    }
  });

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
  router.post(ROUTE, paidLimiter, express.json({ limit: "32kb" }), async (req, res, next) => {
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
