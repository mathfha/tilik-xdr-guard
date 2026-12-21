// Tilik seller routes: free discovery (/ , /health, /openapi.json) and paid pre-sign audit (POST /audit-xdr).
// Kept apart from server.mjs so offline tests run against a stand-in facilitator without network access.
//
// Invalid requests (missing/malformed XDR, invalid targetNetwork or policy) answer 400 AFTER the payment
// middleware verifies payment: @x402/express never settles answers >= 400 (Wasit X402-11).
import express from "express";
import { paymentMiddlewareFromConfig } from "@x402/express";
import { ExactStellarScheme } from "@x402/stellar/exact/server";
import { InvalidXdrError, USDC_SAC, auditTransactionXdr } from "./audit-xdr.mjs";
import { buildOpenApiSpec } from "./openapi.mjs";

export const PRICE = "$0.01"; // keep low: mainnet runs spend real USDC
export const LIFETIME_SECONDS = 60; // maxTimeoutSeconds: X402-11 requires 30..300
export const ROUTE = "/audit-xdr";

export function createRoutes({ facilitatorClient, network, payTo }) {
  const router = express.Router();
  const openApiSpec = buildOpenApiSpec({ network, payTo, price: PRICE, route: ROUTE, lifetimeSeconds: LIFETIME_SECONDS });

  // Free: machine-readable service card & OpenAPI discovery for autonomous AI agents.
  router.get("/", (_req, res) =>
    res.json({
      name: "Tilik",
      service: "tilik-xdr-guard",
      tagline: "The pre-sign firewall for AI agents on Stellar. $0.01 per check, paid over x402.",
      protocol: "x402",
      network,
      asset: USDC_SAC[network],
      payTo,
      price: PRICE,
      endpoint: `POST ${ROUTE}`,
      discovery: { openapi: "/openapi.json", health: "/health" },
    }),
  );

  // Free: Wasit waits for this address before a run (service.ready in wasit.config.json).
  router.get("/health", (_req, res) => res.json({ ok: true, network }));

  // Free: OpenAPI 3.1 discovery document with x-payment-info.
  router.get("/openapi.json", (_req, res) => res.json(openApiSpec));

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

  // Paid: decode and security-audit a Stellar TransactionEnvelope XDR before an AI agent signs it.
  router.post(ROUTE, express.json({ limit: "16kb" }), (req, res) => {
    try {
      const report = auditTransactionXdr(req.body, { defaultNetwork: network });
      return res.json({ ...report, network });
    } catch (error) {
      if (error instanceof InvalidXdrError) {
        return res.status(400).json({ error: error.message });
      }
      throw error;
    }
  });

  // Malformed JSON or oversized payload gets a short JSON error (no stack trace) and is never settled.
  router.use((error, _req, res, _next) => {
    const status = Number.isInteger(error?.status) && error.status >= 400 && error.status < 500 ? error.status : 500;
    res.status(status).json({ error: status === 500 ? "internal error" : "bad request" });
  });

  return router;
}
