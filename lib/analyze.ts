// Collects facts for one Solana token from CoinGecko onchain endpoints, then runs the rules engine.
import { cgGet, gtPoolUrl, gtTokenUrl } from "./cg";
import { getConfig } from "./config";
import { evaluate } from "./rules";
import { getMintInfo } from "./solana";
import type { Facts, InsiderSells, Source, TokenReport, Trades24h } from "./types";

const num = (v: unknown): number | null => {
  const n = typeof v === "string" ? parseFloat(v) : typeof v === "number" ? v : NaN;
  return Number.isFinite(n) ? n : null;
};
const yn = (v: unknown): "yes" | "no" | null => (v === "yes" || v === true ? "yes" : v === "no" || v === false ? "no" : null);

export const DEFAULT_SAMPLE_SELL_USD = 500;
const capped = (v: number | null, cap: number | null) => (v == null ? null : cap == null ? v : Math.min(v, cap));

const POOLISH = /pool|lp\b|liquidity|amm\b|dex\b|exchange|cex\b|binance|coinbase|okx|bybit|kraken|market\s*maker/i;

function isPoolish(address: string, label: unknown, poolAddress: string | null, mint: string): boolean {
  if (!address || address === mint || (poolAddress && address === poolAddress)) return true;
  return POOLISH.test(String(label ?? ""));
}

/** 6h volume vs the previous 18h, as a percent change against a 6h baseline (prev18 / 3). */
export function volumeTrendFromOhlcv(
  ohlcvList: unknown,
  nowIso: string,
): { changePct: number; last6: number; prev18: number } | null {
  if (!Array.isArray(ohlcvList)) return null;
  const rows: { ts: number; vol: number }[] = [];
  for (const row of ohlcvList) {
    if (!Array.isArray(row) || row.length < 6) continue;
    const rawTs = Number(row[0]);
    const vol = Number(row[5]);
    if (!Number.isFinite(rawTs) || !Number.isFinite(vol)) continue;
    rows.push({ ts: rawTs > 1e12 ? rawTs : rawTs * 1000, vol });
  }
  if (rows.length < 12) return null;
  const now = Date.parse(nowIso);
  if (!Number.isFinite(now)) return null;
  const h = 3_600_000;
  let last6 = 0;
  let prev18 = 0;
  for (const r of rows) {
    if (r.ts > now - 6 * h && r.ts <= now) last6 += r.vol;
    else if (r.ts > now - 24 * h && r.ts <= now - 6 * h) prev18 += r.vol;
  }
  if (prev18 < 1000) return null;
  const baseline6 = prev18 / 3;
  return { changePct: ((last6 - baseline6) / baseline6) * 100, last6, prev18 };
}

/**
 * Picks the pool people actually exit through. Reported reserves can be wildly inflated on copycat pools
 * (e.g. a junk token paired with SOL or USDC shows billions), so we don't trust the biggest reserve alone:
 * only pools with real trading (at least 25% of the busiest pool's 24h volume) compete, and the deepest of those wins.
 */
export function pickExitPool(poolList: any[]): any | null {
  const reserve = (p: any) => num(p?.attributes?.reserve_in_usd) ?? 0;
  const vol = (p: any) => num(p?.attributes?.volume_usd?.h24) ?? 0;
  if (!poolList.length) return null;
  // Order-book style pools (e.g. Manifest) report no reserve at all: their depth is unknown, so they can't be "the" exit pool.
  const known = poolList.filter((p) => reserve(p) > 0);
  const all = known.length ? known : poolList;
  const maxVol = Math.max(...all.map(vol));
  const pool = maxVol > 0 ? all.filter((p) => vol(p) >= maxVol * 0.25) : all;
  return pool.reduce((b, p) => (reserve(p) > reserve(b) ? p : b), pool[0]);
}

export async function analyzeToken(mint: string, opts: { sampleSellUsd?: number; includeTrades?: boolean; light?: boolean; now?: string } = {}): Promise<TokenReport> {
  const cfg = getConfig();
  const sources: TokenReport["sources"] = {};
  const N = "/networks/solana";
  const now = opts.now ?? new Date().toISOString();

  // Top holders only needs the mint, so it starts together with the first batch (saves a round trip).
  const holdersP = cfg.keyed ? cgGet(`${N}/tokens/${mint}/top_holders`, "top-holders", {}, { timeoutMs: 6000, retries: 2 }).catch(() => null) : Promise.resolve(null);
  const mintP = getMintInfo(mint);
  const [info, poolsRes, tokenData, mintInfo] = await Promise.all([
    cgGet(`${N}/tokens/${mint}/info`, "token-info"),
    cgGet(`${N}/tokens/${mint}/pools`, "token-pools", { page: "1" })
      .then((r) => ({ ok: true as const, r }))
      .catch(() => ({ ok: false as const, r: null })),
    cgGet(`${N}/tokens/${mint}`, "token-data").catch(() => null),
    mintP,
  ]);
  const poolsAvailable = poolsRes.ok;
  const pools = poolsRes.r;
  // CoinGecko's token-level reserve. A single pool's reserve_in_usd can be inflated by a
  // worthless quote token (copycat pools do this), so we never trust a pool above this cap.
  const tokenReserve = num(tokenData?.json?.data?.attributes?.total_reserve_in_usd);
  const a = info.json?.data?.attributes ?? {};
  sources.info = { ...info.source, view: gtTokenUrl(mint) };

  const poolList: any[] = pools?.json?.data ?? [];
  let total = 0;
  let oldest: string | null = null;
  for (const p of poolList) {
    total += num(p.attributes?.reserve_in_usd) ?? 0;
    const c = p.attributes?.pool_created_at;
    if (c && (!oldest || Date.parse(c) < Date.parse(oldest))) oldest = c;
  }
  const best = pickExitPool(poolList);
  if (pools) sources.pools = { ...pools.source, view: best ? gtPoolUrl(best.attributes.address) : gtTokenUrl(mint) };

  if (mintInfo) sources.rpc = { endpoint: "POST getAccountInfo (Solana JSON-RPC)", docs: "https://solana.com/docs/rpc/http/getaccountinfo", view: `https://solscan.io/token/${mint}`, fetchedAt: new Date().toISOString() };
  const poolAddress: string | null = best?.attributes?.address ?? null;
  const wantTrades = Boolean(best && opts.includeTrades !== false);
  const [tradesRes, ohlcvRes, holdersRes] = await Promise.all([
    wantTrades ? cgGet(`${N}/pools/${poolAddress}/trades`, "pool-trades", {}, { timeoutMs: 8000, retries: 2 }).catch(() => null) : Promise.resolve(null),
    // OHLCV can be slow on brand-new pools; it is optional, so cap the wait and show "No data" if it misses.
    poolAddress && !opts.light
      ? cgGet(`${N}/pools/${poolAddress}/ohlcv/hour`, "pool-ohlcv", { limit: "24", currency: "usd" }, { timeoutMs: 4500, retries: 1 }).catch(() => null)
      : Promise.resolve(null),
    holdersP,
  ]);

  let trades24h: Trades24h | null = null;
  const sellerAddrs: string[] = [];
  if (tradesRes) {
    sources.trades = { ...tradesRes.source, view: poolAddress ? gtPoolUrl(poolAddress) : gtTokenUrl(mint) };
    const cutoff = Date.parse(now) - 86_400_000;
    const unique = new Set<string>();
    const agg: Trades24h = { buys: 0, sells: 0, buyUsd: 0, sellUsd: 0, uniqueSellers: 0 };
    let oldestTs = Infinity;
    for (const tr of tradesRes.json?.data ?? []) {
      const x = tr.attributes ?? {};
      const ts = Date.parse(x.block_timestamp);
      if (ts < cutoff) continue;
      if (ts < oldestTs) oldestTs = ts;
      const usd = num(x.volume_in_usd) ?? 0;
      if (x.from_token_address === mint) {
        agg.sells++;
        agg.sellUsd += usd;
        const who = String(x.tx_from_address || "");
        if (who) {
          unique.add(who);
          sellerAddrs.push(who);
        }
      } else if (x.to_token_address === mint) {
        agg.buys++;
        agg.buyUsd += usd;
      }
    }
    agg.uniqueSellers = unique.size;
    // The trades endpoint returns at most 300 trades. When the sample is full, it spans less than 24h on busy tokens.
    if (agg.buys + agg.sells >= 300 && Number.isFinite(oldestTs)) agg.windowHours = Math.max(0.1, Math.round(((Date.parse(now) - oldestTs) / 3_600_000) * 10) / 10);
    trades24h = agg;
  }

  let topHolderPct: number | null = null;
  const watchHolders: string[] = [];
  const holderList: any[] = holdersRes?.json?.data?.attributes?.holders ?? holdersRes?.json?.data ?? [];
  if (holdersRes && Array.isArray(holderList) && holderList.length) {
    sources.holders = { ...holdersRes.source, view: gtTokenUrl(mint) };
    const first = holderList[0];
    topHolderPct = num(first?.percentage ?? first?.attributes?.percentage);
    for (const h of holderList.slice(0, 8)) {
      const addr = String(h?.address ?? h?.attributes?.address ?? "");
      const label = h?.label ?? h?.attributes?.label;
      if (addr && !isPoolish(addr, label, poolAddress, mint)) watchHolders.push(addr);
    }
  }

  let volumeChangePct: number | null = null;
  let volumeLast6hUsd: number | null = null;
  let volumePrev18hUsd: number | null = null;
  if (ohlcvRes) {
    sources.ohlcv = { ...ohlcvRes.source, view: poolAddress ? gtPoolUrl(poolAddress) : gtTokenUrl(mint) };
    const trend = volumeTrendFromOhlcv(ohlcvRes.json?.data?.attributes?.ohlcv_list, now);
    if (trend) {
      volumeChangePct = trend.changePct;
      volumeLast6hUsd = trend.last6;
      volumePrev18hUsd = trend.prev18;
    }
  }

  const creator = typeof a.developer_address === "string" && a.developer_address.length > 20 ? a.developer_address : null;
  let insiderSells: InsiderSells | null = null;
  if (trades24h && (creator || watchHolders.length)) {
    const creatorSet = new Set(creator ? [creator] : []);
    const holderSet = new Set(watchHolders.filter((w) => !creatorSet.has(w)));
    let c = 0;
    let t = 0;
    for (const who of sellerAddrs) {
      if (creatorSet.has(who)) c++;
      else if (holderSet.has(who)) t++;
    }
    insiderSells = { creator: c, topHolders: t };
  }

  const top10 = num(a.holders?.distribution_percentage?.top_10);
  const facts: Facts = {
    bestPoolLiquidityUsd: !poolsAvailable ? null : best ? capped(num(best.attributes.reserve_in_usd), tokenReserve) : null,
    totalLiquidityUsd: !poolsAvailable ? null : tokenReserve ?? (poolList.length ? total : null),
    sampleSellUsd: opts.sampleSellUsd && opts.sampleSellUsd > 0 ? opts.sampleSellUsd : DEFAULT_SAMPLE_SELL_USD,
    oldestPoolCreatedAt: oldest,
    // Solana itself is the source of truth for authorities; CoinGecko's field is only the fallback.
    mintAuthority: mintInfo ? (mintInfo.mintAuthority ? "yes" : "no") : yn(a.mint_authority),
    freezeAuthority: mintInfo ? (mintInfo.freezeAuthority ? "yes" : "no") : yn(a.freeze_authority),
    authoritiesFromRpc: Boolean(mintInfo),
    transferFeePct: mintInfo ? mintInfo.transferFeeBps / 100 : null,
    riskyExtensions: mintInfo ? mintInfo.risky : null,
    isHoneypot: yn(a.is_honeypot),
    top10HolderPct: top10,
    topHolderPct,
    trades24h,
    gtScore: num(a.gt_score),
    verifiedListed: a.gt_verified === true && Boolean(a.coingecko_coin_id),
    poolsAvailable,
    volumeChangePct,
    volumeLast6hUsd,
    volumePrev18hUsd,
    insiderSells,
    now,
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
// Well-known Solana tokens, so "usdc" or "sol" lands on the real one instead of the first lookalike pool.
// Mint addresses are public; every figure shown still comes from CoinGecko API.
export const POPULAR: Record<string, { mint: string; name: string }> = {
  sol: { mint: "So11111111111111111111111111111111111111112", name: "SOL" },
  usdc: { mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", name: "USDC" },
  usdt: { mint: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", name: "USDT" },
  jup: { mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN", name: "JUP" },
  bonk: { mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", name: "Bonk" },
  wif: { mint: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm", name: "$WIF" },
  jto: { mint: "jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL", name: "JTO" },
  pyth: { mint: "HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3", name: "PYTH" },
  ray: { mint: "4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R", name: "RAY" },
  msol: { mint: "mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So", name: "mSOL" },
  popcat: { mint: "7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr", name: "POPCAT" },
  trump: { mint: "6p6xgHyF7AeE6TZkSmFsko444wqoP15icUSqi2jfGiPN", name: "TRUMP" },
};

export async function searchTokens(query: string) {
  const r = await cgGet(`/search/pools`, "search-pools", { query, network: "solana" });
  const seen = new Map<string, { mint: string; name: string; poolName: string; liquidityUsd: number; createdAt: string | null }>();
  const pop = POPULAR[query.trim().toLowerCase().replace(/^\$/, "")];
  if (pop) seen.set(pop.mint, { mint: pop.mint, name: pop.name, poolName: pop.name, liquidityUsd: 1e15, createdAt: null });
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
    return { ...c, symbol: d?.symbol ?? null, listed: Boolean(d?.coingecko_coin_id) || (pop != null && c.mint === pop.mint), liquidityUsd: reserve != null ? Math.min(reserve, c.liquidityUsd) : c.liquidityUsd >= 1e15 ? 0 : c.liquidityUsd };
  });
  enriched.sort((x, y) => Number(y.listed) - Number(x.listed) || y.liquidityUsd - x.liquidityUsd);
  if (pop) enriched.sort((x, y) => Number(y.mint === pop.mint) - Number(x.mint === pop.mint));
  return { results: enriched.slice(0, 8), source: r.source };
}
