// End-to-end over recorded CoinGecko onchain responses (keyless fixtures, no network).
import { beforeAll, describe, expect, it } from "vitest";

beforeAll(() => {
  process.env.DATA_MODE = "fixtures";
  process.env.COINGECKO_API_KEY = "";
});
const NOW = "2026-12-02T15:30:00Z";

describe("analyzeToken on fixtures", () => {
  it("WIF (deep, old, no authorities) is green", async () => {
    const { analyzeToken } = await import("@/lib/analyze");
    const r = await analyzeToken("EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm", { sampleSellUsd: 500, now: NOW });
    expect(r.meta.symbol).toBe("$WIF");
    expect(r.verdict.level).toBe("green");
    expect(r.sources.info?.endpoint).toBe("GET /onchain/networks/solana/tokens/{address}/info");
  });
  it("a minutes-old micro-cap is red on liquidity, slippage and age", async () => {
    const { analyzeToken } = await import("@/lib/analyze");
    const r = await analyzeToken("FvY4rPBcYTF1Pee81obwxpyHNYSubUj8RR6TSggTpump", { sampleSellUsd: 500, now: NOW });
    expect(r.verdict.level).toBe("red");
    expect(r.verdict.reasons).toEqual(expect.arrayContaining(["liquidity", "slippage"]));
  });
  it("USDC authorities are treated as issuer-managed", async () => {
    const { analyzeToken } = await import("@/lib/analyze");
    const r = await analyzeToken("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", { sampleSellUsd: 500, now: NOW });
    expect(r.signals.find((s) => s.id === "freeze")?.extra?.issuer).toBe(1);
    expect(r.verdict.level).not.toBe("red");
  });
  it("name search ranks the CoinGecko-listed token above a copycat", async () => {
    const { searchTokens } = await import("@/lib/analyze");
    const { results } = await searchTokens("bonk");
    expect(results[0].listed).toBe(true);
    const copy = results.find((x) => !x.listed && x.name.toLowerCase() === "bonk");
    if (copy) expect(results.indexOf(copy)).toBeGreaterThan(0);
  });
});
