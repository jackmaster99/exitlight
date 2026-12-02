// Records keyless (public GeckoTerminal + Solana RPC) responses into ./fixtures for offline dev/demo.
// Usage: start the app with DATA_MODE=record and NO COINGECKO_API_KEY, then run: node scripts/record-fixtures.mjs [baseUrl]
const base = process.argv[2] || "http://localhost:3200";
const tokens = [
  "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm", // WIF
  "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN", // JUP
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", // USDC (issuer-managed authorities)
  ...process.argv.slice(3),
];
for (const q of [...tokens, "bonk"]) {
  const r = await fetch(`${base}/api/check?q=${q}`);
  console.log("check", q, r.status);
}
for (const t of tokens) {
  const r = await fetch(`${base}/api/token?mint=${t}&sell=500`);
  console.log("token", t, r.status);
  await new Promise((r) => setTimeout(r, 2500)); // stay under public rate limits
}
