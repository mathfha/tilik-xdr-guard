// OpenAPI 3.1.0 discovery document for Tilik v2 so autonomous AI agents can discover schema & x402 pricing.
import { USDC_SAC } from "./audit-xdr.mjs";

export function buildOpenApiSpec({ network, payTo, price, route, lifetimeSeconds }) {
  return {
    openapi: "3.1.0",
    info: {
      title: "Tilik v2 — Live Soroban Simulator & Pre-Sign XDR Firewall for AI Agents on Stellar",
      version: "2.0.0",
      description:
        "Blowfish-style pre-sign firewall for Stellar AI agents. Simulates Soroban transactions live via Soroban RPC to predict balance diffs (labeled partial when an operation cannot be fully reflected) and reverts, inspects counterparties on Horizon, and enforces agent policies for $0.01 USDC per call over x402. The verdict is only valid for the targetNetwork it was computed on.",
    },
    paths: {
      "/": {
        get: {
          summary: "Interactive Web Playground (HTML) or agent discovery card (JSON)",
          responses: { "200": { description: "Interactive security playground for browsers; machine-readable x402 discovery card for JSON clients." } },
        },
      },
      "/agent.json": {
        get: {
          summary: "Machine-readable agent discovery card (free, always JSON)",
          responses: { "200": { description: "x402 endpoint metadata and pricing." } },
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
      "/demo/audit-xdr": {
        post: {
          summary: "Free playground demo presets only (never accepts arbitrary XDRs)",
          requestBody: {
            required: true,
            content: { "application/json": { schema: { type: "object", required: ["preset"], additionalProperties: false,
              properties: { preset: { type: "string", enum: ["safe-x402", "overdraft-revert", "fake-token-policy", "account-merge-trap"] } } } } },
          },
          responses: { "200": { description: "Preset audit report." }, "400": { description: "Unknown preset." }, "429": { description: "Rate limited." } },
        },
      },
      [route]: {
        post: {
          summary: "Simulate & security-audit a Stellar TransactionEnvelope XDR before signing ($0.01 USDC via x402)",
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
                  additionalProperties: false,
                  required: ["xdr"],
                  properties: {
                    xdr: { type: "string", description: "Base64-encoded Stellar TransactionEnvelope XDR (max 24,000 chars)." },
                    targetNetwork: {
                      type: "string",
                      enum: ["testnet", "pubnet", "mainnet", "stellar:testnet", "stellar:pubnet"],
                      description: "Optional Stellar network context for simulation, Horizon lookup, and official USDC SAC checks. The verdict is only valid for this network; a mismatch with the seller network is flagged.",
                    },
                    simulate: {
                      type: "boolean",
                      default: true,
                      description: "Run live Soroban RPC simulation and Horizon counterparty lookup (default true).",
                    },
                    requireLiveSimulation: {
                      type: "boolean",
                      default: false,
                      description: "If true, return HTTP 502 (without settling) when Soroban RPC is unreachable. Contradicts simulate:false (400). Without it, unavailable simulation still yields do_not_sign for Soroban envelopes.",
                    },
                    policy: {
                      type: "object",
                      additionalProperties: false,
                      description: "Optional deterministic agent guardrails evaluated against both static XDR and simulated runtime transfers.",
                      properties: {
                        expectedPayTo: { type: "string", description: "Required recipient address (G..., M... muxed, or C...). Unknown policy fields are rejected with 400." },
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
            "200": {
              description:
                "Full pre-sign audit report including predicted balanceChanges, live Soroban simulation telemetry, Horizon counterparties, findings, policyViolations, riskScore, recommendation, and plain-English explanation. Settled once.",
            },
            "400": { description: "Invalid XDR or invalid policy object. Payment is NOT settled (X402-11 compliant)." },
            "402": { description: "Payment Required (x402 v2 challenge in payment-required header)." },
            "413": { description: "Payload exceeds 32 KB limit. Payment is NOT settled." },
            "429": { description: "Rate limited or too many concurrent audits. Payment is NOT settled." },
            "502": { description: "Required live Soroban RPC unavailable. Payment is NOT settled." },
          },
        },
      },
    },
  };
}
