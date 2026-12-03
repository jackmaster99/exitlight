// Deterministic rules engine. Pure functions only: same facts in, same verdict out.
// Thresholds are this app's own rules (not CoinGecko fields) and are documented in the README.
import type { Facts, Level, Signal, Verdict } from "./types";

export const THRESHOLDS = {
  liquidityUsd: { green: 100_000, yellow: 10_000 }, // best pool reserve
  slippagePct: { green: 2, yellow: 10 }, // estimated price impact for the sample sell
  ageDays: { green: 30, yellow: 3 }, // oldest pool
  top10Pct: { green: 50, yellow: 80 }, // share held by top 10 wallets (often includes pools/exchanges)
  topHolderPct: { green: 20, yellow: 50 },
  sellShareHeavy: 0.7, // sells > 70% of 24h volume = heavy selling
  honeypotMinBuys: 10, // many buys but zero sells in 24h = people may be unable to sell
  gtScore: { green: 70, yellow: 40 },
  volumeDropPct: { yellow: -70, red: -90 }, // 6h volume vs prior 18h baseline
  transferFeePct: { green: 1, yellow: 10 }, // Token-2022 fee taken on every transfer: < 1% ok, 1-10% caution, > 10% danger
} as const;

/**
 * Estimated price impact (%) of selling `sellUsd` worth of a token into a constant-product pool
 * whose total reserve is `reserveUsd` (half token, half quote). Concentrated-liquidity pools can
 * behave better or worse, so the UI always labels this an estimate.
 */
export function estimateSlippagePct(sellUsd: number, reserveUsd: number): number {
  if (!(reserveUsd > 0)) return 100;
  if (!(sellUsd > 0)) return 0;
  const side = reserveUsd / 2;
  return (sellUsd / (side + sellUsd)) * 100;
}

/** Estimated USD you'd receive after price impact, same constant-product model as `estimateSlippagePct`. */
export function estimateProceedsUsd(sellUsd: number, reserveUsd: number): number {
  if (!(sellUsd > 0) || !(reserveUsd > 0)) return 0;
  const side = reserveUsd / 2;
  return (sellUsd * side) / (side + sellUsd);
}

export function ageDays(createdAt: string | null, now: string): number | null {
  if (!createdAt) return null;
  const ms = Date.parse(now) - Date.parse(createdAt);
  return Number.isFinite(ms) ? Math.max(0, ms / 86_400_000) : null;
}

const higherIsBetter = (v: number, t: { green: number; yellow: number }): Level => (v >= t.green ? "green" : v >= t.yellow ? "yellow" : "red");
const lowerIsBetter = (v: number, t: { green: number; yellow: number }): Level => (v <= t.green ? "green" : v <= t.yellow ? "yellow" : "red");
const yesNo = (v: "yes" | "no" | null, yesLevel: Level): Level => (v === "yes" ? yesLevel : v === "no" ? "green" : "unknown");

export function evaluateSignals(f: Facts): Signal[] {
  const out: Signal[] = [];
  const poolsOk = f.poolsAvailable !== false;

  if (!poolsOk) {
    out.push({ id: "liquidity", sourceKey: "pools", value: null, extra: { reason: "unavailable" }, level: "unknown" });
    out.push({ id: "slippage", sourceKey: "pools", value: null, extra: { sellUsd: f.sampleSellUsd, reason: "unavailable" }, level: "unknown" });
  } else {
    out.push({
      id: "liquidity",
      sourceKey: "pools",
      value: f.bestPoolLiquidityUsd,
      extra: { total: f.totalLiquidityUsd },
      level: f.bestPoolLiquidityUsd == null ? "red" : higherIsBetter(f.bestPoolLiquidityUsd, THRESHOLDS.liquidityUsd),
    });

    const slip = f.bestPoolLiquidityUsd == null ? null : estimateSlippagePct(f.sampleSellUsd, f.bestPoolLiquidityUsd);
    const proceeds = f.bestPoolLiquidityUsd == null ? null : estimateProceedsUsd(f.sampleSellUsd, f.bestPoolLiquidityUsd);
    out.push({
      id: "slippage",
      sourceKey: "pools",
      value: slip == null ? null : round(slip, 2),
      extra: { sellUsd: f.sampleSellUsd, proceedsUsd: proceeds == null ? null : round(proceeds, 2) },
      level: slip == null ? "red" : lowerIsBetter(slip, THRESHOLDS.slippagePct),
    });
  }

  const age = ageDays(f.oldestPoolCreatedAt, f.now);
  // "Deep market" = the biggest pool is liquid and the sample sale barely moves the price.
  const deepMarket =
    poolsOk && f.bestPoolLiquidityUsd != null &&
    higherIsBetter(f.bestPoolLiquidityUsd, THRESHOLDS.liquidityUsd) === "green" &&
    lowerIsBetter(estimateSlippagePct(f.sampleSellUsd, f.bestPoolLiquidityUsd), THRESHOLDS.slippagePct) === "green";
  out.push({
    id: "age",
    sourceKey: "pools",
    value: age == null ? null : round(age, 1),
    extra: { createdAt: f.oldestPoolCreatedAt },
    level: age == null ? "unknown" : higherIsBetter(age, THRESHOLDS.ageDays),
  });

  // Issuer-managed assets (e.g. regulated stablecoins, wrapped assets) keep these authorities on purpose.
  // We still show it, as a notice, but it doesn't drive the verdict.
  const issuer = Boolean(f.verifiedListed);
  for (const id of ["mint", "freeze"] as const) {
    const v = id === "mint" ? f.mintAuthority : f.freezeAuthority;
    const sourceKey = f.authoritiesFromRpc ? "rpc" : "info";
    if (v === "yes" && issuer) out.push({ id, sourceKey, value: v, extra: { issuer: 1 }, level: "yellow" });
    else out.push({ id, sourceKey, value: v, level: yesNo(v, "red") });
  }
  if (f.isHoneypot !== null) out.push({ id: "honeypot", sourceKey: "info", value: f.isHoneypot, level: yesNo(f.isHoneypot, "red") });

  if (f.topHolderPct != null || f.top10HolderPct != null) {
    const levels: Level[] = [];
    if (f.top10HolderPct != null) levels.push(lowerIsBetter(f.top10HolderPct, THRESHOLDS.top10Pct));
    if (f.topHolderPct != null) levels.push(lowerIsBetter(f.topHolderPct, THRESHOLDS.topHolderPct));
    out.push({
      id: "holders",
      sourceKey: f.topHolderPct != null ? "holders" : "info",
      value: f.top10HolderPct == null ? null : round(f.top10HolderPct, 1),
      ...holdersLevel(worst(levels), deepMarket, f.topHolderPct),
    });
  } else {
    out.push({ id: "holders", sourceKey: "info", value: null, level: "unknown" });
  }

  if (f.trades24h) {
    const t = f.trades24h;
    const vol = t.buyUsd + t.sellUsd;
    const sellShare = vol > 0 ? t.sellUsd / vol : 0;
    let level: Level = "green";
    let reason = "ok";
    if (t.buys + t.sells === 0) {
      level = "red";
      reason = "no_trades";
    } else if (t.sells === 0 && t.buys >= THRESHOLDS.honeypotMinBuys) {
      level = "red";
      reason = "no_sells";
    } else if (sellShare > THRESHOLDS.sellShareHeavy) {
      level = "yellow";
      reason = "heavy_selling";
    }
    out.push({
      id: "sells",
      sourceKey: "trades",
      value: round(sellShare * 100, 1),
      // On a deep market, many different wallets selling at the same time proves the exit works; the heavy
      // sell share is shown as a caution only.
      extra: { buys: t.buys, sells: t.sells, uniqueSellers: t.uniqueSellers ?? 0, reason, ...(t.windowHours != null ? { windowH: t.windowHours } : {}), ...(reason === "heavy_selling" && deepMarket && (t.uniqueSellers ?? 0) >= 10 ? { informational: 1 } : {}) },
      level,
    });
  } else {
    out.push({ id: "sells", sourceKey: "trades", value: null, extra: { reason: "unavailable" }, level: "unknown" });
  }

  {
    // GeckoTerminal's score is a general-purpose rating. On a deep, easy-to-sell market a low score is a
    // caution, not a reason to say "hard to sell" (liquid-staking tokens and wrapped assets often score low).
    let gtLevel: Level = f.gtScore == null ? "unknown" : higherIsBetter(f.gtScore, THRESHOLDS.gtScore);
    const capped = gtLevel === "red" && deepMarket;
    if (capped) gtLevel = "yellow";
    out.push({ id: "gtscore", sourceKey: "info", value: f.gtScore == null ? null : round(f.gtScore, 0), extra: capped ? { capped: 1 } : undefined, level: gtLevel });
  }

  if (f.volumeChangePct == null) {
    out.push({ id: "liqdrop", sourceKey: "ohlcv", value: null, level: "unknown" });
  } else {
    const v = f.volumeChangePct;
    const level: Level = v <= THRESHOLDS.volumeDropPct.red ? "red" : v <= THRESHOLDS.volumeDropPct.yellow ? "yellow" : "green";
    // Trading volume falling does not stop you selling into a deep pool, so it is shown as information only there.
    const informational = deepMarket && level !== "green";
    out.push({
      id: "liqdrop",
      sourceKey: "ohlcv",
      value: round(v, 1),
      extra: { last6: f.volumeLast6hUsd ?? null, prev18: f.volumePrev18hUsd ?? null, ...(informational ? { informational: 1 } : {}) },
      level: informational ? "yellow" : level,
    });
  }

  if (f.insiderSells == null) {
    out.push({ id: "insider", sourceKey: "trades", value: null, level: "unknown" });
  } else {
    const { creator, topHolders } = f.insiderSells;
    const total = creator + topHolders;
    const level: Level = creator > 0 && topHolders > 0 ? "red" : total > 0 ? "yellow" : "green";
    out.push({ id: "insider", sourceKey: "trades", value: total, extra: { creator, topHolders, ...(f.trades24h?.windowHours != null ? { windowH: f.trades24h.windowHours } : {}) }, level });
  }

  // Token-2022 features that only show up on the Solana mint account itself. Only shown when present.
  if (f.transferFeePct != null && f.transferFeePct > 0) {
    const pct = f.transferFeePct;
    out.push({ id: "transferfee", sourceKey: "rpc", value: round(pct, 2), level: pct > THRESHOLDS.transferFeePct.yellow ? "red" : pct >= THRESHOLDS.transferFeePct.green ? "yellow" : "green" });
  }
  if (f.riskyExtensions && f.riskyExtensions.length) {
    const hard = f.riskyExtensions.some((e) => e === "permanentDelegate" || e === "pausable" || e === "nonTransferable");
    out.push({
      id: "extensions",
      sourceKey: "rpc",
      value: f.riskyExtensions.join(","),
      extra: issuer ? { issuer: 1 } : undefined,
      level: issuer ? "yellow" : hard ? "red" : "yellow",
    });
  }

  return out;
}

/** Signals that, on their own, block an easy exit. */
const EXIT_CRITICAL = new Set(["liquidity", "slippage", "freeze", "honeypot", "sells", "liqdrop", "insider", "transferfee", "extensions"]);

function holdersLevel(level: Level, deepMarket: boolean, top1: number | null): { level: Level; extra: Record<string, number | null> } {
  // Top-10 shares include liquidity-pool vaults, exchanges and locked team wallets, so on a deep market
  // concentration alone is a caution (yellow), not a block: the sample sale still clears with little price impact.
  const capped = level === "red" && deepMarket;
  return { level: capped ? "yellow" : level, extra: { top1: top1 == null ? null : round(top1, 1), ...(capped ? { capped: 1 } : {}) } };
}

export const MAX_SOFT_YELLOWS = 3;

export function decide(signals: Signal[]): Verdict {
  const counted = signals.filter((s) => !s.extra?.issuer && !s.extra?.informational);
  const reds = counted.filter((s) => s.level === "red").map((s) => s.id);
  const yellows = counted.filter((s) => s.level === "yellow").map((s) => s.id);
  if (reds.length) return { level: "red", reasons: reds };
  const criticalYellow = yellows.filter((id) => EXIT_CRITICAL.has(id));
  if (criticalYellow.length || yellows.length >= MAX_SOFT_YELLOWS) return { level: "yellow", reasons: yellows };
  return { level: "green", reasons: yellows };
}

export function evaluate(f: Facts) {
  const signals = evaluateSignals(f);
  return { signals, verdict: decide(signals) };
}

function worst(levels: Level[]): Level {
  for (const l of ["red", "yellow", "green"] as const) if (levels.includes(l)) return l;
  return "unknown";
}
function round(n: number, d: number) {
  const p = 10 ** d;
  return Math.round(n * p) / p;
}

/**
 * Quick exit check for wallet lists: uses only the token's total onchain reserve and the size
 * of the holding (no extra API calls). The full report adds authorities, holders and trades.
 */
export function quickExit(holdingUsd: number, tokenReserveUsd: number | null): { level: Exclude<Level, "unknown">; slippagePct: number | null } {
  if (tokenReserveUsd == null || !(tokenReserveUsd > 0)) return { level: "red", slippagePct: null };
  const slip = estimateSlippagePct(holdingUsd, tokenReserveUsd);
  const liq = higherIsBetter(tokenReserveUsd, THRESHOLDS.liquidityUsd);
  const sl = lowerIsBetter(slip, THRESHOLDS.slippagePct);
  const level = liq === "red" || sl === "red" ? "red" : liq === "yellow" || sl === "yellow" ? "yellow" : "green";
  return { level, slippagePct: round(slip, 2) };
}
