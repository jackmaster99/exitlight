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
      trades24h: { buys: 12, sells: 0, buyUsd: 500, sellUsd: 0, uniqueSellers: 0 }, gtScore: 10, now: "2026-12-02T00:00:00Z",
    });
    for (const s of signals) for (const l of ["en", "pt"] as const) {
      const d = describeSignal(s, l);
      expect(d.text.length).toBeGreaterThan(5);
      expect(d.value.length).toBeGreaterThan(0);
    }
  });
});

import { langFromAccept, langFromNavigator, isLang } from "@/lib/lang";

describe("language detection", () => {
  it("treats pt and pt-* as Portuguese, including Brazil and Portugal", () => {
    expect(langFromAccept("pt-BR,pt;q=0.9,en;q=0.8")).toBe("pt");
    expect(langFromAccept("pt-PT")).toBe("pt");
    expect(langFromAccept("pt")).toBe("pt");
    expect(langFromNavigator({ language: "pt-BR", languages: ["pt-BR", "en"] })).toBe("pt");
  });
  it("is English for any other top preference, or when nothing is sent", () => {
    expect(langFromAccept(null)).toBe("en");
    expect(langFromAccept("")).toBe("en");
    expect(langFromAccept("en-US,en;q=0.9,pt-BR;q=0.8")).toBe("en");
    expect(langFromAccept("es-ES,en;q=0.8")).toBe("en");
    expect(langFromNavigator({ language: "en-US", languages: ["en-US"] })).toBe("en");
    expect(langFromNavigator({})).toBe("en");
  });
  it("respects quality values in Accept-Language", () => {
    expect(langFromAccept("en;q=0.7,pt-BR;q=0.9")).toBe("pt");
    expect(langFromAccept("pt;q=0.2,en;q=0.8")).toBe("en");
  });
  it("isLang only accepts en or pt", () => {
    expect(isLang("pt")).toBe(true);
    expect(isLang("en")).toBe(true);
    expect(isLang("es")).toBe(false);
  });
});

import { volumeTrendFromOhlcv } from "@/lib/analyze";

describe("volumeTrendFromOhlcv", () => {
  const hour = 3600;
  const nowIso = "2026-12-02T15:00:00Z";
  const now = Date.parse(nowIso) / 1000;
  /** 24 hourly candles ending at `now`, oldest first. */
  const candles = (vols: number[]) => vols.map((vol, i) => [now - (vols.length - 1 - i) * hour, 1, 1, 1, 1, vol]);

  it("returns null without enough history or baseline volume", () => {
    expect(volumeTrendFromOhlcv([], nowIso)).toBeNull();
    expect(volumeTrendFromOhlcv(candles(Array(24).fill(1)), nowIso)).toBeNull();
  });

  it("flags a sharp drop versus the previous 18 hours", () => {
    const vols = Array(18).fill(3000).concat(Array(6).fill(100));
    const t = volumeTrendFromOhlcv(candles(vols), nowIso)!;
    expect(t.prev18).toBe(18 * 3000);
    expect(t.last6).toBe(600);
    // baseline 6h = 18*3000/3 = 18000; change = (600-18000)/18000 = -96.67%
    expect(t.changePct).toBeCloseTo(-96.666, 2);
  });

  it("is positive when the last 6 hours picked up", () => {
    const vols = Array(18).fill(1000).concat(Array(6).fill(4000));
    const t = volumeTrendFromOhlcv(candles(vols), nowIso)!;
    expect(t.changePct).toBeCloseTo(300, 5);
  });
});

import { fmtPct, usdExact } from "@/lib/i18n";
describe("number formatting for the sell simulation", () => {
  it("shows cents for proceeds and a two-decimal impact for tiny values", () => {
    expect(usdExact(499.82, "en")).toBe("$499.82");
    expect(usdExact(4981.68, "pt")).toBe("US$ 4.981,68");
    expect(fmtPct(0.036, "en")).toBe("0.04%");
    expect(fmtPct(0.004, "pt")).toBe("< 0,01%");
    expect(fmtPct(12.34, "en")).toBe("12.3%");
  });
});
