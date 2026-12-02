// Server-side CoinGecko onchain client (proxy). The API key stays in process.env and never reaches the browser.
import { promises as fs } from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { getConfig } from "./config";
import type { Source } from "./types";

const DOCS: Record<string, string> = {
  "token-info": "https://docs.coingecko.com/reference/token-info-contract-address",
  "token-data": "https://docs.coingecko.com/reference/token-data-contract-address",
  "token-pools": "https://docs.coingecko.com/reference/top-pools-contract-address",
  "pool-trades": "https://docs.coingecko.com/reference/pool-trades-contract-address",
  "top-holders": "https://docs.coingecko.com/reference/top-token-holders-token-address",
  "tokens-multi": "https://docs.coingecko.com/reference/tokens-data-contract-addresses",
  "search-pools": "https://docs.coingecko.com/reference/search-pools",
  "wallet-balances": "https://docs.coingecko.com/reference/wallet-token-balances",
  "pool-ohlcv": "https://docs.coingecko.com/reference/pool-ohlcv-contract-address",
};

export class CgError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

type Entry = { at: number; value: unknown };
const cache = new Map<string, Entry>();
const TTL_MS = 60_000;

// Small concurrency gate so wallet mode doesn't burst past rate limits.
let active = 0;
const queue: Array<() => void> = [];
async function gate<T>(fn: () => Promise<T>): Promise<T> {
  const max = getConfig().keyed ? 8 : 3;
  if (active >= max) await new Promise<void>((r) => queue.push(r));
  active++;
  try {
    return await fn();
  } finally {
    active--;
    queue.shift()?.();
  }
}

export function fixtureName(onchainPath: string, query: Record<string, string> = {}): string {
  const q = Object.keys(query).sort().map((k) => `${k}=${query[k]}`).join("&");
  const name = (onchainPath + (q ? "_" + q : "")).replace(/^\//, "").replace(/[^A-Za-z0-9._=-]+/g, "_");
  // Keep names under filesystem limits (multi-token paths can be very long).
  return (name.length > 180 ? name.slice(0, 60) + "_" + createHash("sha1").update(name).digest("hex").slice(0, 16) : name) + ".json";
}

export function buildUrl(onchainPath: string, query: Record<string, string> = {}, cfg = getConfig()): string {
  const u = new URL(cfg.baseUrl + cfg.onchainPrefix + onchainPath);
  for (const [k, v] of Object.entries(query)) u.searchParams.set(k, v);
  return u.toString();
}

/**
 * GET an onchain endpoint. `onchainPath` is written without the "/onchain" prefix,
 * e.g. "/networks/solana/tokens/{mint}/info". `docKey` picks the docs link shown in the UI.
 */
export async function cgGet<T = any>(onchainPath: string, docKey: keyof typeof DOCS | string, query: Record<string, string> = {}, opts: { timeoutMs?: number; retries?: number } = {}): Promise<{ json: T; source: Source }> {
  const cfg = getConfig();
  const endpoint = "/onchain" + onchainPath.replace(/(tokens|pools|wallets)\/(?!multi)[1-9A-HJ-NP-Za-km-z]{32,44}/g, "$1/{address}").replace(/multi\/[^/?]+/, "multi/{addresses}");
  const source: Source = { endpoint: "GET " + endpoint, docs: DOCS[docKey] || "https://docs.coingecko.com/reference/endpoint-overview", fetchedAt: new Date().toISOString() };
  const key = fixtureName(onchainPath, query);

  if (cfg.mode === "fixtures") {
    try {
      const raw = await fs.readFile(path.join(process.cwd(), "fixtures", key), "utf8");
      return { json: JSON.parse(raw) as T, source: { ...source, fetchedAt: "fixture" } };
    } catch {
      throw new CgError(404, `No fixture for ${key}`);
    }
  }

  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return { json: hit.value as T, source };

  const url = buildUrl(onchainPath, query, cfg);
  const headers: Record<string, string> = { accept: "application/json" };
  if (cfg.keyed) headers[cfg.keyHeader] = cfg.apiKey;

  const json = await gate(async () => {
    const timeoutMs = opts.timeoutMs ?? 10_000;
    const attempts = opts.retries ?? 3;
    let last: unknown;
    for (let attempt = 0; attempt < attempts; attempt++) {
      try {
        const res = await fetch(url, { headers, cache: "no-store", signal: AbortSignal.timeout(timeoutMs) });
        if (res.status === 429 || res.status >= 500) {
          last = new CgError(res.status, res.status === 429
            ? "CoinGecko API rate limit, try again in a minute"
            : `CoinGecko API ${res.status} on ${endpoint}`);
          await new Promise((r) => setTimeout(r, 500 * 2 ** attempt));
          continue;
        }
        if (!res.ok) throw new CgError(res.status, `CoinGecko API ${res.status} on ${endpoint}`);
        return res.json();
      } catch (e) {
        if (e instanceof CgError && e.status !== 429 && e.status < 500) throw e;
        last = e;
        if (attempt < attempts - 1) await new Promise((r) => setTimeout(r, 500 * 2 ** attempt));
      }
    }
    if (last instanceof CgError) throw last;
    throw new CgError(504, "CoinGecko API timed out or failed, try again in a minute");
  });
  cache.set(key, { at: Date.now(), value: json });
  if (cfg.mode === "record") {
    // Responses only (never headers or the key).
    await fs.mkdir(path.join(process.cwd(), "fixtures"), { recursive: true });
    await fs.writeFile(path.join(process.cwd(), "fixtures", key), JSON.stringify(json));
  }
  return { json: json as T, source };
}

export function gtTokenUrl(mint: string) {
  return `https://www.geckoterminal.com/solana/tokens/${mint}?utm_source=exitlight&utm_medium=referral`;
}
export function gtPoolUrl(pool: string) {
  return `https://www.geckoterminal.com/solana/pools/${pool}?utm_source=exitlight&utm_medium=referral`;
}
