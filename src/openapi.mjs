// OpenAPI 3.1.0 discovery document for Tilik so autonomous AI agents can discover endpoint schema & x402 pricing.
import { USDC_SAC } from "./audit-xdr.mjs";

export function buildOpenApiSpec({ network, payTo, price, route, lifetimeSeconds }) {
  return {
    openapi: "3.1.0",
    info: {
      title: "Tilik — Pre-Sign XDR Firewall for AI Agents on Stellar",
      version: "0.1.0",
      description:
        "Decode and security-audit Stellar TransactionEnvelope XDRs (classic, FeeBump, and Soroban/x402 USDC SAC transfers) before an AI agent signs them. Paid per call via x402 on Stellar.",
    },
    paths: {
      "/": {
        get: {
          summary: "Service discovery card (free)",
          responses: { "200": { description: "Machine-readable service overview and x402 pricing metadata." } },
        },
      },
      "/health": {
        get: {
          summary: "Health check (free)",
          responses: { "200": { description: "Returns service readiness and active Stellar network." } },
        },
      },
      "/openapi.json": {
        get: {
          summary: "OpenAPI 3.1 discovery document (free)",
          responses: { "200": { description: "OpenAPI specification including x-payment-info." } },
        },
      },
      [route]: {
        post: {
          summary: "Audit a Stellar TransactionEnvelope XDR before signing ($0.01 USDC via x402)",
          "x-payment-info": {
            protocol: "x402",
            scheme: "exact",
            network,
            price,
            asset: USDC_SAC[network],
            payTo,
            maxTimeoutSeconds: lifetimeSeconds,
          },
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["xdr"],
                  properties: {
                    xdr: { type: "string", description: "Base64-encoded Stellar TransactionEnvelope XDR (max 12,000 chars)." },
                    targetNetwork: {
                      type: "string",
                      enum: ["testnet", "pubnet", "stellar:testnet", "stellar:pubnet"],
                      description: "Optional Stellar network context for hash & official USDC SAC verification.",
                    },
                    policy: {
                      type: "object",
                      description: "Optional deterministic agent guardrails evaluated against the decoded XDR.",
                      properties: {
                        expectedPayTo: { type: "string", description: "Required recipient address (G... or C...)." },
                        maxAmountUsdc: { type: "number", minimum: 0, description: "Maximum allowed total USDC transfer." },
                        maxFeeXlm: { type: "number", minimum: 0, description: "Maximum allowed transaction fee in XLM." },
                        allowedDestinations: { type: "array", items: { type: "string" } },
                        allowedContracts: { type: "array", items: { type: "string" } },
                        forbidOps: { type: "array", items: { type: "string" } },
                        requireMaxTimeSeconds: { type: "integer", minimum: 1 },
                      },
                    },
                  },
                },
              },
            },
          },
          responses: {
            "200": { description: "Audit report with decoded operations, x402Payment inspection, findings, policyViolations, riskScore, recommendation, and plain-English explanation. Settled once." },
            "400": { description: "Invalid XDR or invalid policy object. Payment is NOT settled (X402-11 compliant)." },
            "402": { description: "Payment Required (x402 v2 challenge in payment-required header)." },
            "413": { description: "Payload exceeds 16 KB limit. Payment is NOT settled." },
          },
        },
      },
    },
  };
}
