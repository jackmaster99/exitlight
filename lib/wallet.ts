// Wallet mode: list holdings, then give each of the largest a verdict sized to the actual holding.
import { cgGet } from "./cg";
import { getConfig } from "./config";
import { analyzeToken } from "./analyze";
import { listWalletTokens } from "./solana";
import { quickExit } from "./rules";
import type { Source, TokenReport } from "./types";

export interface Holding {
  mint: string;
  symbol: string | null;
  name: string | null;
  amount: number;
  valueUsd: number | null;
  /** CoinGecko token-level onchain reserve (USD) */
  reserveUsd: number | null;
  quick: { level: "green" | "yellow" | "red"; slippagePct: number | null } | null;
  report: TokenReport | null;
  error?: string;
}

const WALLET_BUDGET_MS = 14_000;

const num = (v: unknown) => {
  const n = typeof v === "string" ? parseFloat(v) : typeof v === "number" ? v : NaN;
  return Number.isFinite(n) ? n : null;
};

export async function analyzeWallet(owner: string): Promise<{ holdings: Holding[]; listedVia: "coingecko-wallet-balances" | "solana-rpc"; balanceSource?: Source; totalTokens: number }> {
  const cfg = getConfig();
  let holdings: Holding[] = [];
  let listedVia: "coingecko-wallet-balances" | "solana-rpc" = "solana-rpc";
  let balanceSource: Source | undefined;

  if (cfg.keyed) {
    try {
      const r = await cgGet(`/wallets/${owner}/balances`, "wallet-balances", { networks: "solana", token_type: "non_native", per_page: "50" });
      balanceSource = r.source;
      listedVia = "coingecko-wallet-balances";
      holdings = (r.json?.data?.attributes?.balances ?? []).map((b: any) => ({
        mint: b.address, symbol: b.symbol ?? null, name: b.name ?? null,
        amount: num(b.balance) ?? 0, valueUsd: num(b.value_usd), reserveUsd: num(b.total_reserve_in_usd), quick: null, report: null,
      }));
    } catch {
      holdings = [];
    }
  }

  if (listedVia === "solana-rpc") {
    const accounts = await listWalletTokens(owner);
    holdings = accounts.map((t) => ({ mint: t.mint, symbol: null, name: null, amount: t.amount, valueUsd: null, reserveUsd: null, quick: null, report: null }));
    // Price them in batches with the multi-token endpoint (30 per call keyless, 50 on Analyst).
    const size = cfg.keyed ? 50 : 30;
    for (let i = 0; i < holdings.length; i += size) {
      const batch = holdings.slice(i, i + size);
      const r = await cgGet(`/networks/solana/tokens/multi/${batch.map((h) => h.mint).join(",")}`, "tokens-multi").catch(() => null);
      if (r) balanceSource ??= r.source;
      for (const d of r?.json?.data ?? []) {
        const at = d.attributes ?? {};
        const h = batch.find((x) => x.mint === at.address);
        if (!h) continue;
        h.symbol = at.symbol ?? null;
        h.name = at.name ?? null;
        const p = num(at.price_usd);
        h.valueUsd = p != null ? p * h.amount : null;
        h.reserveUsd = num(at.total_reserve_in_usd);
      }
    }
  }

  holdings.sort((a, b) => (b.valueUsd ?? -1) - (a.valueUsd ?? -1));
  for (const h of holdings) if (h.valueUsd != null) h.quick = quickExit(h.valueUsd, h.reserveUsd);
  const toAnalyze = holdings.filter((h) => h.valueUsd != null && h.valueUsd >= 1).slice(0, cfg.walletAnalyzeLimit);
  // Serverless functions have a hard time limit. Full reports that finish within the budget are included;
  // the rest keep their quick exit check (liquidity vs. position size), which never needs extra calls.
  let over = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const budget = new Promise<void>((resolve) => { timer = setTimeout(resolve, WALLET_BUDGET_MS); });
  const work = Promise.all(
    toAnalyze.map(async (h) => {
      try {
        const report = await analyzeToken(h.mint, { sampleSellUsd: Math.max(10, Math.round(h.valueUsd ?? 0)), light: true });
        if (!over) h.report = report;
      } catch (e: any) {
        if (!over) h.error = e?.message ?? "failed";
      }
    }),
  );
  await Promise.race([work, budget]);
  clearTimeout(timer);
  over = true;

  return { holdings: holdings.slice(0, 40), listedVia, balanceSource, totalTokens: holdings.length };
}
