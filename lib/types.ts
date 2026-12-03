export type Level = "green" | "yellow" | "red" | "unknown";
export type Lang = "en" | "pt";

export interface Source {
  /** e.g. "GET /onchain/networks/solana/tokens/{address}/info" */
  endpoint: string;
  docs: string;
  /** Public page where a person can see the same number */
  view?: string;
  fetchedAt: string;
}

export interface Trades24h {
  buys: number;
  sells: number;
  buyUsd: number;
  sellUsd: number;
  uniqueSellers: number;
  /** Set when CoinGecko returned its maximum of 300 trades: the sample then covers only the most recent N hours, not a full 24h. */
  windowHours?: number;
}

export interface InsiderSells {
  creator: number;
  topHolders: number;
}

/** Raw facts pulled from CoinGecko onchain data. null = not available. */
export interface Facts {
  bestPoolLiquidityUsd: number | null;
  totalLiquidityUsd: number | null;
  sampleSellUsd: number;
  oldestPoolCreatedAt: string | null;
  mintAuthority: "yes" | "no" | null;
  freezeAuthority: "yes" | "no" | null;
  isHoneypot: "yes" | "no" | null;
  top10HolderPct: number | null;
  /** From the top_holders endpoint (Analyst plan). Largest single holder share. */
  topHolderPct: number | null;
  trades24h: Trades24h | null;
  gtScore: number | null;
  /** GeckoTerminal-verified AND listed on CoinGecko (has a coin id). Used to treat mint/freeze
   *  authority as issuer-managed (stablecoins, wrapped assets) instead of an anonymous creator. */
  verifiedListed?: boolean;
  /** false = pools endpoint failed (don't guess). true/undefined = we got a response (empty list = no pool). */
  poolsAvailable?: boolean;
  /** 6h pool volume vs the previous 18h, as a percent change (negative = drop). From OHLCV. */
  volumeChangePct?: number | null;
  volumeLast6hUsd?: number | null;
  volumePrev18hUsd?: number | null;
  /** Recent sells from the creator or a non-pool top holder. null = not checked. */
  insiderSells?: InsiderSells | null;
  /** true = mint/freeze authority came from the Solana mint account itself, not CoinGecko. */
  authoritiesFromRpc?: boolean;
  /** Token-2022 transfer fee charged on every transfer/sale, in percent. null = unknown (RPC unavailable), 0 = none. */
  transferFeePct?: number | null;
  /** Token-2022 extensions that can restrict transfers (permanent delegate, pausable, hook...). null = unknown. */
  riskyExtensions?: string[] | null;
  /** Reference "now" for age calculations (ISO). Injected for deterministic tests. */
  now: string;
}

export type SignalId =
  | "liquidity"
  | "slippage"
  | "age"
  | "mint"
  | "freeze"
  | "honeypot"
  | "holders"
  | "sells"
  | "gtscore"
  | "liqdrop"
  | "insider"
  | "transferfee"
  | "extensions";

export interface Signal {
  id: SignalId;
  level: Level;
  /** Machine values used by the UI to format text */
  value: number | string | null;
  extra?: Record<string, number | string | null>;
  sourceKey: "info" | "pools" | "trades" | "holders" | "balances" | "ohlcv" | "rpc";
}

export interface Verdict {
  level: Exclude<Level, "unknown">;
  reasons: SignalId[];
}

export interface TokenMeta {
  mint: string;
  name: string;
  symbol: string;
  image: string | null;
  priceUsd: number | null;
  bestPool: { address: string; name: string; dex: string | null } | null;
}

export interface TokenReport {
  meta: TokenMeta;
  facts: Facts;
  signals: Signal[];
  verdict: Verdict;
  sources: Partial<Record<Signal["sourceKey"], Source>>;
  keyed: boolean;
}
