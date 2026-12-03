import { describe, expect, it } from "vitest";
import { ageDays, decide, estimateProceedsUsd, estimateSlippagePct, evaluate, evaluateSignals } from "@/lib/rules";
import type { Facts, Signal } from "@/lib/types";

const NOW = "2026-12-02T12:00:00Z";
const healthy: Facts = {
  bestPoolLiquidityUsd: 4_000_000,
  totalLiquidityUsd: 6_000_000,
  sampleSellUsd: 500,
  oldestPoolCreatedAt: "2023-11-20T20:10:04Z",
  mintAuthority: "no",
  freezeAuthority: "no",
  isHoneypot: "no",
  top10HolderPct: 45,
  topHolderPct: null,
  trades24h: { buys: 800, sells: 760, buyUsd: 110_000, sellUsd: 107_000, uniqueSellers: 140 },
  gtScore: 83.5,
  now: NOW,
};
const sig = (f: Facts, id: Signal["id"]) => evaluateSignals(f).find((s) => s.id === id)!;

describe("estimateSlippagePct", () => {
  it("is ~0 for tiny sells in deep pools", () => {
    expect(estimateSlippagePct(100, 10_000_000)).toBeLessThan(0.01);
  });
  it("matches the constant-product formula", () => {
    // selling $1,000 into a $20,000 pool (10k per side) => 1000/11000 = 9.09%
    expect(estimateSlippagePct(1000, 20_000)).toBeCloseTo(9.0909, 3);
  });
  it("returns 100% when there is no liquidity", () => {
    expect(estimateSlippagePct(500, 0)).toBe(100);
  });
  it("grows with sell size", () => {
    expect(estimateSlippagePct(5000, 50_000)).toBeGreaterThan(estimateSlippagePct(500, 50_000));
  });
});

describe("ageDays", () => {
  it("computes days between pool creation and now", () => {
    expect(ageDays("2026-11-30T12:00:00Z", NOW)).toBeCloseTo(2, 5);
  });
  it("returns null without a date", () => {
    expect(ageDays(null, NOW)).toBeNull();
  });
});

describe("verdict", () => {
  it("healthy large token is green", () => {
    const { verdict } = evaluate(healthy);
    expect(verdict.level).toBe("green");
  });

  it("freeze authority alone makes it red", () => {
    const { verdict } = evaluate({ ...healthy, freezeAuthority: "yes" });
    expect(verdict.level).toBe("red");
    expect(verdict.reasons).toContain("freeze");
  });

  it("live mint authority is red", () => {
    expect(sig({ ...healthy, mintAuthority: "yes" }, "mint").level).toBe("red");
  });

  it("honeypot flag is red; unknown honeypot is not shown", () => {
    expect(evaluate({ ...healthy, isHoneypot: "yes" }).verdict.level).toBe("red");
    expect(evaluateSignals({ ...healthy, isHoneypot: null }).some((s) => s.id === "honeypot")).toBe(false);
  });

  it("no pool at all is red on liquidity and slippage", () => {
    const f = { ...healthy, bestPoolLiquidityUsd: null, totalLiquidityUsd: null };
    expect(sig(f, "liquidity").level).toBe("red");
    expect(sig(f, "slippage").level).toBe("red");
    expect(evaluate(f).verdict.level).toBe("red");
  });

  it("thin liquidity: yellow between $10k and $100k, red below $10k", () => {
    expect(sig({ ...healthy, bestPoolLiquidityUsd: 50_000 }, "liquidity").level).toBe("yellow");
    expect(sig({ ...healthy, bestPoolLiquidityUsd: 5_000 }, "liquidity").level).toBe("red");
  });

  it("slippage depends on the sell size", () => {
    const f = { ...healthy, bestPoolLiquidityUsd: 200_000 };
    expect(sig({ ...f, sampleSellUsd: 500 }, "slippage").level).toBe("green"); // ~0.5%
    expect(sig({ ...f, sampleSellUsd: 5_000 }, "slippage").level).toBe("yellow"); // ~4.8%
    expect(sig({ ...f, sampleSellUsd: 50_000 }, "slippage").level).toBe("red"); // ~33%
  });

  it("a single exit-critical yellow makes the verdict yellow", () => {
    const f = { ...healthy, bestPoolLiquidityUsd: 60_000, sampleSellUsd: 100 };
    expect(evaluate(f).verdict.level).toBe("yellow");
  });

  it("one or two non-critical yellows stay green, three make it yellow", () => {
    const young = { ...healthy, oldestPoolCreatedAt: "2026-11-20T12:00:00Z" }; // 12 days => yellow age
    expect(evaluate(young).verdict.level).toBe("green");
    expect(evaluate({ ...young, top10HolderPct: 70 }).verdict.level).toBe("green");
    expect(evaluate({ ...young, top10HolderPct: 70, gtScore: 50 }).verdict.level).toBe("yellow");
  });

  it("brand-new pool (< 3 days) is red", () => {
    expect(sig({ ...healthy, oldestPoolCreatedAt: "2026-12-01T12:00:00Z" }, "age").level).toBe("red");
  });

  it("many buys and zero sells looks like a trap", () => {
    const s = sig({ ...healthy, trades24h: { buys: 40, sells: 0, buyUsd: 9000, sellUsd: 0, uniqueSellers: 0 } }, "sells");
    expect(s.level).toBe("red");
    expect(s.extra?.reason).toBe("no_sells");
  });

  it("no trades in 24h is red", () => {
    expect(sig({ ...healthy, trades24h: { buys: 0, sells: 0, buyUsd: 0, sellUsd: 0, uniqueSellers: 0 } }, "sells").extra?.reason).toBe("no_trades");
  });

  it("heavy selling is yellow", () => {
    const s = sig({ ...healthy, trades24h: { buys: 10, sells: 90, buyUsd: 1000, sellUsd: 9000, uniqueSellers: 8 } }, "sells");
    expect(s.level).toBe("yellow");
    expect(s.value).toBe(90);
  });

  it("missing trades and holders are unknown, not penalised", () => {
    const f = { ...healthy, trades24h: null, top10HolderPct: null, gtScore: null };
    expect(sig(f, "sells").level).toBe("unknown");
    expect(sig(f, "holders").level).toBe("unknown");
    expect(evaluate(f).verdict.level).toBe("green");
  });

  it("holder concentration uses the worse of top-10 and top-1", () => {
    expect(sig({ ...healthy, bestPoolLiquidityUsd: 40_000, top10HolderPct: 40, topHolderPct: 60 }, "holders").level).toBe("red");
    // On a thin market, concentration stays red
    expect(sig({ ...healthy, bestPoolLiquidityUsd: 40_000, top10HolderPct: 85 }, "holders").level).toBe("red");
  });

  it("on a deep, easy-to-sell market, top-10 concentration is capped at yellow (pools, exchanges and locked wallets inflate it)", () => {
    const s = sig({ ...healthy, top10HolderPct: 90 }, "holders");
    expect(s.level).toBe("yellow");
    expect(s.extra?.capped).toBe(1);
    expect(evaluate({ ...healthy, top10HolderPct: 90 }).verdict.level).toBe("green");
  });

  it("GT score bands", () => {
    expect(sig({ ...healthy, gtScore: 75 }, "gtscore").level).toBe("green");
    expect(sig({ ...healthy, gtScore: 50 }, "gtscore").level).toBe("yellow");
    expect(sig({ ...healthy, bestPoolLiquidityUsd: 40_000, gtScore: 20 }, "gtscore").level).toBe("red");
    // deep market: a low GeckoTerminal score is a caution only
    expect(sig({ ...healthy, gtScore: 20 }, "gtscore").level).toBe("yellow");
  });

  it("decide is deterministic and lists red reasons", () => {
    const signals = evaluateSignals({ ...healthy, freezeAuthority: "yes", mintAuthority: "yes" });
    expect(decide(signals)).toEqual(decide(signals));
    expect(decide(signals).reasons.sort()).toEqual(["freeze", "mint"]);
  });
});

import { quickExit } from "@/lib/rules";
describe("quickExit (wallet list)", () => {
  it("small holding in a deep market is green", () => {
    expect(quickExit(200, 5_000_000).level).toBe("green");
  });
  it("a large holding in a thin market is red even if the market is fine for small sellers", () => {
    const r = quickExit(388_000, 900_000);
    expect(r.level).toBe("red");
    expect(r.slippagePct!).toBeGreaterThan(40);
  });
  it("no reserve data is red with no slippage figure", () => {
    expect(quickExit(100, null)).toEqual({ level: "red", slippagePct: null });
  });
  it("medium market is yellow", () => {
    expect(quickExit(100, 50_000).level).toBe("yellow");
  });
});

describe("issuer-managed assets", () => {
  it("verified, CoinGecko-listed token with mint+freeze authority is a notice, not a red", () => {
    const f = { ...healthy, mintAuthority: "yes" as const, freezeAuthority: "yes" as const, verifiedListed: true };
    const { signals, verdict } = evaluate(f);
    expect(signals.find((s) => s.id === "freeze")!.level).toBe("yellow");
    expect(signals.find((s) => s.id === "freeze")!.extra?.issuer).toBe(1);
    expect(verdict.level).toBe("green");
  });
  it("unverified token with freeze authority stays red", () => {
    expect(evaluate({ ...healthy, freezeAuthority: "yes", verifiedListed: false }).verdict.level).toBe("red");
  });
});

describe("estimateProceedsUsd", () => {
  it("returns sale minus the constant-product impact", () => {
    // $1,000 into a $20,000 pool (10k per side) => 1000 * 10000/11000
    expect(estimateProceedsUsd(1000, 20_000)).toBeCloseTo(909.0909, 3);
    expect(estimateProceedsUsd(1000, 20_000) + 1000 * estimateSlippagePct(1000, 20_000) / 100).toBeCloseTo(1000, 6);
  });
  it("returns 0 when there is no liquidity or no sale", () => {
    expect(estimateProceedsUsd(500, 0)).toBe(0);
    expect(estimateProceedsUsd(0, 10_000)).toBe(0);
  });
});

describe("unavailable data is not treated as a red number", () => {
  it("a failed pools fetch leaves liquidity and slippage unknown, and does not turn a healthy token red", () => {
    const f = { ...healthy, bestPoolLiquidityUsd: null, totalLiquidityUsd: null, poolsAvailable: false };
    expect(sig(f, "liquidity").level).toBe("unknown");
    expect(sig(f, "slippage").level).toBe("unknown");
    expect(sig(f, "liquidity").extra?.reason).toBe("unavailable");
    expect(evaluate(f).verdict.level).toBe("green");
  });
  it("an empty pools response (we looked, there is no market) stays red", () => {
    const f = { ...healthy, bestPoolLiquidityUsd: null, totalLiquidityUsd: null, poolsAvailable: true };
    expect(sig(f, "liquidity").level).toBe("red");
    expect(evaluate(f).verdict.level).toBe("red");
  });
});

describe("sells include unique sellers", () => {
  it("passes the unique-seller count through on a normal tape", () => {
    const s = sig(healthy, "sells");
    expect(s.level).toBe("green");
    expect(s.extra?.uniqueSellers).toBe(140);
    expect(s.extra?.sells).toBe(760);
  });
});

describe("liquidity drop from volume trend", () => {
  it("is unknown when history is missing, and does not penalise the verdict", () => {
    expect(sig(healthy, "liqdrop").level).toBe("unknown");
    expect(evaluate(healthy).verdict.level).toBe("green");
  });
  it("is green when recent volume holds up", () => {
    expect(sig({ ...healthy, volumeChangePct: 10, volumeLast6hUsd: 12_000, volumePrev18hUsd: 30_000 }, "liqdrop").level).toBe("green");
  });
  it("on a thin market: yellow at a 70% drop and red at a 90% drop", () => {
    const thin = { ...healthy, bestPoolLiquidityUsd: 60_000, sampleSellUsd: 100 };
    expect(sig({ ...thin, volumeChangePct: -75 }, "liqdrop").level).toBe("yellow");
    expect(evaluate({ ...thin, volumeChangePct: -75 }).verdict.level).toBe("yellow");
    expect(sig({ ...thin, volumeChangePct: -92 }, "liqdrop").level).toBe("red");
    expect(evaluate({ ...thin, volumeChangePct: -92 }).verdict.level).toBe("red");
  });
  it("on a deep market a volume drop is information only and never turns a blue chip red", () => {
    const s = sig({ ...healthy, volumeChangePct: -95 }, "liqdrop");
    expect(s.level).toBe("yellow");
    expect(s.extra?.informational).toBe(1);
    expect(evaluate({ ...healthy, volumeChangePct: -95 }).verdict.level).toBe("green");
  });
});

describe("creator / top-holder selling", () => {
  it("is unknown when we could not check, and does not penalise", () => {
    expect(sig(healthy, "insider").level).toBe("unknown");
  });
  it("is green when we checked and saw none", () => {
    expect(sig({ ...healthy, insiderSells: { creator: 0, topHolders: 0 } }, "insider").level).toBe("green");
  });
  it("is yellow if only the creator or only a large holder is selling", () => {
    expect(sig({ ...healthy, insiderSells: { creator: 2, topHolders: 0 } }, "insider").level).toBe("yellow");
    expect(evaluate({ ...healthy, insiderSells: { creator: 2, topHolders: 0 } }).verdict.level).toBe("yellow");
  });
  it("is red if both the creator and a large holder are selling", () => {
    expect(sig({ ...healthy, insiderSells: { creator: 1, topHolders: 3 } }, "insider").level).toBe("red");
    expect(evaluate({ ...healthy, insiderSells: { creator: 1, topHolders: 3 } }).verdict.level).toBe("red");
  });
});

describe("heavy selling on a deep market", () => {
  const heavy = { buys: 78, sells: 222, buyUsd: 1000, sellUsd: 9000, uniqueSellers: 12 };
  it("is information only when many wallets managed to sell", () => {
    const e = evaluate({ ...healthy, trades24h: heavy });
    expect(e.signals.find((x) => x.id === "sells")?.level).toBe("yellow");
    expect(e.verdict.level).toBe("green");
  });
  it("still makes the verdict yellow on a thin market", () => {
    const e = evaluate({ ...healthy, bestPoolLiquidityUsd: 40_000, trades24h: heavy });
    expect(e.verdict.level).not.toBe("green");
  });
});

describe("Token-2022 features (read from the Solana mint account)", () => {
  it("a 2.7% transfer fee makes an otherwise healthy token yellow", () => {
    const e = evaluate({ ...healthy, transferFeePct: 2.69, riskyExtensions: [] });
    expect(e.signals.find((x) => x.id === "transferfee")?.level).toBe("yellow");
    expect(e.verdict.level).toBe("yellow");
  });
  it("a fee above 10% is red; a tiny fee is only shown", () => {
    expect(evaluate({ ...healthy, transferFeePct: 25 }).verdict.level).toBe("red");
    expect(evaluate({ ...healthy, transferFeePct: 0.3 }).verdict.level).toBe("green");
  });
  it("no signal is added when there is no fee or extension", () => {
    const ids = evaluate({ ...healthy, transferFeePct: 0, riskyExtensions: [] }).signals.map((x) => x.id);
    expect(ids).not.toContain("transferfee");
    expect(ids).not.toContain("extensions");
  });
  it("a permanent delegate on an anonymous token is red, on a verified issuer asset only a notice", () => {
    expect(evaluate({ ...healthy, riskyExtensions: ["permanentDelegate"] }).verdict.level).toBe("red");
    const issuer = evaluate({ ...healthy, verifiedListed: true, riskyExtensions: ["permanentDelegate", "transferHook"] });
    expect(issuer.signals.find((x) => x.id === "extensions")?.extra?.issuer).toBe(1);
    expect(issuer.verdict.level).toBe("green");
  });
  it("a transfer hook alone is a caution", () => {
    expect(evaluate({ ...healthy, riskyExtensions: ["transferHook"] }).verdict.level).toBe("yellow");
  });
});
