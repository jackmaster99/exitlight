// Minimal Solana JSON-RPC helpers (no SDK needed).
import { getConfig } from "./config";
import { promises as fs } from "node:fs";
import path from "node:path";

export const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
export const TOKEN_2022_PROGRAM = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function isEvmAddress(s: string): boolean {
  return /^0x[0-9a-fA-F]{40}$/.test(s.trim());
}

export function isSolanaAddress(s: string): boolean {
  return BASE58.test(s.trim());
}

async function rpc<T = any>(method: string, params: unknown[]): Promise<T> {
  const cfg = getConfig();
  if (cfg.mode === "fixtures") {
    const name = `rpc_${method}_${String(params[0]).slice(0, 44)}${method === "getTokenAccountsByOwner" ? "_" + String((params[1] as any)?.programId).slice(0, 6) : ""}.json`;
    try {
      return JSON.parse(await fs.readFile(path.join(process.cwd(), "fixtures", name), "utf8")) as T;
    } catch {
      throw new Error(`No RPC fixture ${name}`);
    }
  }
  const res = await fetch(cfg.solanaRpcUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    cache: "no-store",
    signal: AbortSignal.timeout(7000),
  });
  if (!res.ok) throw new Error(`Solana RPC ${res.status}`);
  const j = await res.json();
  if (j.error) throw new Error(`Solana RPC: ${j.error.message}`);
  if (cfg.mode === "record") {
    await fs.mkdir(path.join(process.cwd(), "fixtures"), { recursive: true });
    await fs.writeFile(path.join(process.cwd(), "fixtures", `rpc_${method}_${String(params[0]).slice(0, 44)}${method === "getTokenAccountsByOwner" ? "_" + String((params[1] as any)?.programId).slice(0, 6) : ""}.json`), JSON.stringify(j.result));
  }
  return j.result as T;
}

/** "mint" = SPL token mint, "wallet" = anything else that can own tokens (system account or empty). */
export async function detectAddressKind(address: string): Promise<"mint" | "wallet" | "other"> {
  const r = await rpc<any>("getAccountInfo", [address, { encoding: "jsonParsed" }]);
  const v = r?.value;
  if (!v) return "wallet"; // never-funded addresses can still be looked up as wallets
  const parsedType = v.data?.parsed?.type;
  if ((v.owner === TOKEN_PROGRAM || v.owner === TOKEN_2022_PROGRAM) && parsedType === "mint") return "mint";
  if (v.owner === "11111111111111111111111111111111") return "wallet";
  return "other";
}

export interface WalletTokenAccount {
  mint: string;
  amount: number;
  decimals: number;
  program: "spl-token" | "spl-token-2022";
}

export async function listWalletTokens(owner: string): Promise<WalletTokenAccount[]> {
  const out: WalletTokenAccount[] = [];
  for (const programId of [TOKEN_PROGRAM, TOKEN_2022_PROGRAM]) {
    const r = await rpc<any>("getTokenAccountsByOwner", [owner, { programId }, { encoding: "jsonParsed" }]);
    for (const acc of r?.value ?? []) {
      const info = acc.account?.data?.parsed?.info;
      const amt = Number(info?.tokenAmount?.uiAmountString ?? 0);
      if (!info?.mint || !(amt > 0)) continue;
      out.push({ mint: info.mint, amount: amt, decimals: info.tokenAmount.decimals, program: programId === TOKEN_PROGRAM ? "spl-token" : "spl-token-2022" });
    }
  }
  // merge duplicate accounts of the same mint
  const merged = new Map<string, WalletTokenAccount>();
  for (const t of out) {
    const m = merged.get(t.mint);
    if (m) m.amount += t.amount;
    else merged.set(t.mint, { ...t });
  }
  return [...merged.values()];
}
