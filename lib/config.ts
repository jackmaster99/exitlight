// Runtime configuration. Server-side only: never import from client components.
export type DataMode = "live" | "fixtures" | "record";

export interface CgConfig {
  apiKey: string;
  baseUrl: string;
  keyHeader: string;
  /** Path prefix for onchain endpoints: "/onchain" on api.coingecko.com / pro-api, "" on api.geckoterminal.com */
  onchainPrefix: string;
  keyed: boolean;
  mode: DataMode;
  solanaRpcUrl: string;
  walletAnalyzeLimit: number;
}

export function getConfig(env: Record<string, string | undefined> = process.env): CgConfig {
  const apiKey = (env.COINGECKO_API_KEY || "").trim();
  const keyed = apiKey.length > 0;
  const baseUrl = (env.COINGECKO_BASE_URL || (keyed ? "https://pro-api.coingecko.com/api/v3" : "https://api.geckoterminal.com/api/v2")).replace(/\/+$/, "");
  const onchainPrefix = /geckoterminal\.com/.test(baseUrl) ? "" : "/onchain";
  const mode: DataMode = env.DATA_MODE === "fixtures" ? "fixtures" : env.DATA_MODE === "record" ? "record" : "live";
  return {
    apiKey,
    baseUrl,
    keyHeader: env.COINGECKO_API_KEY_HEADER || "x-cg-pro-api-key",
    onchainPrefix,
    keyed,
    mode,
    solanaRpcUrl: env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com",
    walletAnalyzeLimit: Math.max(1, Math.min(20, Number(env.WALLET_ANALYZE_LIMIT) || (keyed ? 10 : 3))),
  };
}
