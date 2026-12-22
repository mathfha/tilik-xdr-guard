// Netlify Server entry point: bind 0.0.0.0 and trust 1 reverse-proxy hop unless explicitly set.
process.env.HOST ||= "0.0.0.0";
process.env.TRUST_PROXY ||= "1";
await import("../../server.mjs");
