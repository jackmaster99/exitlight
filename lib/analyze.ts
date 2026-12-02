// Collects facts for one Solana token from CoinGecko onchain endpoints, then runs the rules engine.
import { cgGet, gtPoolUrl, gtTokenUrl } from "./cg";
import { getConfig } from "./config";
import { evaluate } from "./rules";
import type { Facts, Source, TokenReport } from "./types";

const num = (v: unknown): number | null => {
  const n = typeof v === "string" ? parseFloat(v) : typeof v === "number" ? v : NaN;
  return Number.isFinite(n) ? n : null;
};
const yn = (v: unknown): "yes" | "no" | null => (v === "yes" || v === true ? "yes" : v === "no" || v === false ? "no" : null);

export const DEFAULT_SAMPLE_SELL_USD = 500;
const capped = (v: number | null, cap: number | null) => (v == null ? null : cap == null ? v : Math.min(v, cap));

export async function analyzeToken(mint: string, opts: { sampleSellUsd?: number; includeTrades?: boolean; now?: string } = {}): Promise<TokenReport> {
  const cfg = getConfig();
  const sources: TokenReport["sources"] = {};
  const N = "/networks/solana";

  const [info, pools, tokenData] = await Promise.all([
    cgGet(`${N}/tokens/${mint}/info`, "token-info"),
    cgGet(`${N}/tokens/${mint}/pools`, "token-pools", { page: "1" }).catch(() => null),
    cgGet(`${N}/tokens/${mint}`, "token-data").catch(() => null),
  ]);
  // CoinGecko's token-level reserve. A single pool's reserve_in_usd can be inflated by a
  // worthless quote token (copycat pools do this), so we never trust a pool above this cap.
  const tokenReserve = num(tokenData?.json?.data?.attributes?.total_reserve_in_usd);
  const a = info.json?.data?.attributes ?? {};
  sources.info = { ...info.source, view: gtTokenUrl(mint) };

  const poolList: any[] = pools?.json?.data ?? [];
  let best: any = null;
  let total = 0;
  let oldest: string | null = null;
  for (const p of poolList) {
    const r = num(p.attributes?.reserve_in_usd) ?? 0;
    total += r;
    if (!best || r > (num(best.attributes?.reserve_in_usd) ?? 0)) best = p;
    const c = p.attributes?.pool_created_at;
    if (c && (!oldest || Date.parse(c) < Date.parse(oldest))) oldest = c;
  }
  if (pools) sources.pools = { ...pools.source, view: best ? gtPoolUrl(best.attributes.address) : gtTokenUrl(mint) };

  // Recent trades on the best exit pool: count sells/buys of THIS token.
  let trades24h: Facts["trades24h"] = null;
  if (best && opts.includeTrades !== false) {
    const t = await cgGet(`${N}/pools/${best.attributes.address}/trades`, "pool-trades").catch(() => null);
    if (t) {
      sources.trades = { ...t.source, view: gtPoolUrl(best.attributes.address) };
      const cutoff = Date.parse(opts.now ?? new Date().toISOString()) - 86_400_000;
      const agg = { buys: 0, sells: 0, buyUsd: 0, sellUsd: 0 };
      for (const tr of t.json?.data ?? []) {
        const x = tr.attributes ?? {};
        if (Date.parse(x.block_timestamp) < cutoff) continue;
        const usd = num(x.volume_in_usd) ?? 0;
        if (x.from_token_address === mint) { agg.sells++; agg.sellUsd += usd; }
        else if (x.to_token_address === mint) { agg.buys++; agg.buyUsd += usd; }
      }
      trades24h = agg;
    }
  }

  // Largest single holder (Analyst plan endpoint). Skipped in keyless mode.
  let topHolderPct: number | null = null;
  if (cfg.keyed) {
    const h = await cgGet(`${N}/tokens/${mint}/top_holders`, "top-holders").catch(() => null);
    const list: any[] = h?.json?.data?.attributes?.holders ?? [];
    if (h && list.length) {
      sources.holders = { ...h.source, view: gtTokenUrl(mint) };
      topHolderPct = num(list[0]?.percentage);
    }
  }

  const top10 = num(a.holders?.distribution_percentage?.top_10);
  const facts: Facts = {
    bestPoolLiquidityUsd: best ? capped(num(best.attributes.reserve_in_usd), tokenReserve) : null,
    totalLiquidityUsd: tokenReserve ?? (poolList.length ? total : null),
    sampleSellUsd: opts.sampleSellUsd && opts.sampleSellUsd > 0 ? opts.sampleSellUsd : DEFAULT_SAMPLE_SELL_USD,
    oldestPoolCreatedAt: oldest,
    mintAuthority: yn(a.mint_authority),
    freezeAuthority: yn(a.freeze_authority),
    isHoneypot: yn(a.is_honeypot),
    top10HolderPct: top10,
    topHolderPct,
    trades24h,
    gtScore: num(a.gt_score),
    verifiedListed: a.gt_verified === true && Boolean(a.coingecko_coin_id),
    now: opts.now ?? new Date().toISOString(),
  };

  const { signals, verdict } = evaluate(facts);
  const dexId = best?.relationships?.dex?.data?.id ?? null;
  return {
    meta: {
      mint,
      name: a.name ?? "Unknown token",
      symbol: a.symbol ?? "?",
      image: a.image?.small || a.image_url || null,
      priceUsd: best ? num(best.attributes.token_price_usd ?? best.attributes.base_token_price_usd) : null,
      bestPool: best ? { address: best.attributes.address, name: best.attributes.name, dex: dexId } : null,
    },
    facts,
    signals,
    verdict,
    sources: sources as Record<string, Source>,
    keyed: cfg.keyed,
  };
}

/** Name/symbol search → candidate Solana tokens, ranked by pool liquidity. */
export async function searchTokens(query: string) {
  const r = await cgGet(`/search/pools`, "search-pools", { query, network: "solana" });
    const seen = new Map<string, { mint: string; name: string; poolName: string; liquidityUsd: number; createdAt: string | null }>();
  for (const p of r.json?.data ?? []) {
    const baseId: string = p.relationships?.base_token?.data?.id ?? "";
    const mint = baseId.replace(/^solana_/, "");
    if (!mint) continue;
    const liq = num(p.attributes?.reserve_in_usd) ?? 0;
    const prev = seen.get(mint);
    if (!prev || liq > prev.liquidityUsd) {
      seen.set(mint, { mint, name: String(p.attributes?.name ?? "").split(" / ")[0], poolName: p.attributes?.name, liquidityUsd: liq, createdAt: p.attributes?.pool_created_at ?? null });
    }
  }
  const list = [...seen.values()].sort((x, y) => y.liquidityUsd - x.liquidityUsd).slice(0, 10);
  // Enrich with token-level data: listed on CoinGecko (has a coin id) and the capped reserve.
  const multi = list.length ? await cgGet(`/networks/solana/tokens/multi/${list.map((c) => c.mint).join(",")}`, "tokens-multi").catch(() => null) : null;
  const enriched = list.map((c) => {
    const d = (multi?.json?.data ?? []).find((x: any) => x.attributes?.address === c.mint)?.attributes;
    const reserve = num(d?.total_reserve_in_usd);
    return { ...c, symbol: d?.symbol ?? null, listed: Boolean(d?.coingecko_coin_id), liquidityUsd: reserve != null ? Math.min(reserve, c.liquidityUsd) : c.liquidityUsd };
  });
  enriched.sort((x, y) => Number(y.listed) - Number(x.listed) || y.liquidityUsd - x.liquidityUsd);
  return { results: enriched.slice(0, 8), source: r.source };
}
