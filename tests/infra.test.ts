import { describe, expect, it } from "vitest";
import { getConfig } from "@/lib/config";
import { buildUrl, fixtureName } from "@/lib/cg";
import { isSolanaAddress } from "@/lib/solana";
import { describe as describeSignal } from "@/lib/i18n";
import { evaluateSignals } from "@/lib/rules";

describe("config", () => {
  it("keyless defaults to the public GeckoTerminal API without the /onchain prefix", () => {
    const c = getConfig({});
    expect(c.keyed).toBe(false);
    expect(buildUrl("/networks/solana/tokens/X/info", {}, c)).toBe("https://api.geckoterminal.com/api/v2/networks/solana/tokens/X/info");
  });
  it("with a key defaults to pro-api and the /onchain prefix", () => {
    const c = getConfig({ COINGECKO_API_KEY: "k" });
    expect(c.keyHeader).toBe("x-cg-pro-api-key");
    expect(buildUrl("/networks/solana/tokens/X/info", { a: "1" }, c)).toBe("https://pro-api.coingecko.com/api/v3/onchain/networks/solana/tokens/X/info?a=1");
  });
  it("base URL and header are configurable", () => {
    const c = getConfig({ COINGECKO_API_KEY: "k", COINGECKO_BASE_URL: "https://api.coingecko.com/api/v3/", COINGECKO_API_KEY_HEADER: "x-cg-demo-api-key" });
    expect(c.keyHeader).toBe("x-cg-demo-api-key");
    expect(buildUrl("/search/pools", {}, c)).toBe("https://api.coingecko.com/api/v3/onchain/search/pools");
  });
});

describe("helpers", () => {
  it("recognises Solana addresses", () => {
    expect(isSolanaAddress("EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm")).toBe(true);
    expect(isSolanaAddress("bonk")).toBe(false);
    expect(isSolanaAddress("0xabc0000000000000000000000000000000000000")).toBe(false);
  });
  it("fixture names are stable and filesystem-safe", () => {
    expect(fixtureName("/search/pools", { query: "bonk", network: "solana" })).toBe("search_pools_network=solana_query=bonk.json");
  });
  it("every signal has EN and PT text", () => {
    const signals = evaluateSignals({
      bestPoolLiquidityUsd: 20_000, totalLiquidityUsd: 20_000, sampleSellUsd: 500, oldestPoolCreatedAt: "2026-12-01T00:00:00Z",
      mintAuthority: "yes", freezeAuthority: "no", isHoneypot: "yes", top10HolderPct: 90, topHolderPct: 30,
      trades24h: { buys: 12, sells: 0, buyUsd: 500, sellUsd: 0 }, gtScore: 10, now: "2026-12-02T00:00:00Z",
    });
    for (const s of signals) for (const l of ["en", "pt"] as const) {
      const d = describeSignal(s, l);
      expect(d.text.length).toBeGreaterThan(5);
      expect(d.value.length).toBeGreaterThan(0);
    }
  });
});
