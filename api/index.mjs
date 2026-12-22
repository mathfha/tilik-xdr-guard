// Vercel serverless entry point for Tilik (serves GET /, /agent.json, /openapi.json, /health, and POST /audit-xdr).
import { createSellerContext } from "../src/app.mjs";

const { app } = createSellerContext(process.env);
export default app;
