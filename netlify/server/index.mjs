// Netlify Server entry point: bind 0.0.0.0 unless HOST is explicitly set, then start the Tilik seller.
process.env.HOST ||= "0.0.0.0";
await import("../../server.mjs");
