// Single entry point: figure out what the user pasted (token mint, wallet, or a name to search).
import { NextResponse } from "next/server";
import { searchTokens } from "@/lib/analyze";
import { detectAddressKind, isEvmAddress, isSolanaAddress } from "@/lib/solana";
import { cgGet } from "@/lib/cg";
import { fail } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get("q") || "").trim();
  if (!q || q.length > 64) return NextResponse.json({ error: "bad_query" }, { status: 400 });
  try {
    if (isEvmAddress(q)) return NextResponse.json({ kind: "evm" });
    if (isSolanaAddress(q)) {
      let kind: "mint" | "wallet" | "other";
      try {
        kind = await detectAddressKind(q);
      } catch {
        // Public RPC busy or slow: ask CoinGecko whether this address is a known token instead.
        const known = await cgGet(`/networks/solana/tokens/${q}/info`, "token-info", {}, { timeoutMs: 6000, retries: 1 }).then(() => true).catch(() => false);
        kind = known ? "mint" : "wallet";
      }
      return NextResponse.json({ kind, address: q });
    }
    const { results, source } = await searchTokens(q);
    return NextResponse.json({ kind: "search", results, source });
  } catch (e) {
    return fail(e);
  }
}
