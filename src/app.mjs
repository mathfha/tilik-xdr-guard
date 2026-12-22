// Shared Express app factory for Tilik (used by both local/CI server.mjs and Vercel api/index.mjs).
import fs from "node:fs";
import express from "express";
import { HTTPFacilitatorClient } from "@x402/core/server";
import { createRoutes } from "./routes.mjs";
import { chooseFacilitator, payToFor, readNetwork, readTrustProxy } from "./settings.mjs";

export function createSellerContext(env = process.env, configUrl = new URL("../wasit.config.json", import.meta.url)) {
  const network = readNetwork(env);
  const facilitator = chooseFacilitator(network, env.OZ_API_KEY);
  // Removed from env so nothing this code starts inherits it.
  if (env === process.env) delete process.env.OZ_API_KEY;
  const config = JSON.parse(fs.readFileSync(configUrl, "utf8"));
  const { payTo, environment: environmentName } = payToFor(config, network);
  const trustProxy = readTrustProxy(env);

  const facilitatorClient = new HTTPFacilitatorClient({
    url: facilitator.url,
    ...(facilitator.apiKey === undefined
      ? {}
      : {
          createAuthHeaders: async () => {
            const header = { Authorization: `Bearer ${facilitator.apiKey}` };
            return { verify: header, settle: header, supported: header };
          },
        }),
  });

  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", trustProxy);
  app.use(createRoutes({ facilitatorClient, network, payTo }));

  return { app, facilitator, facilitatorClient, network, payTo, environmentName, trustProxy };
}
