// Single entry point: figure out what the user pasted (token mint, wallet, or a name to search).
import { NextResponse } from "next/server";
import { searchTokens } from "@/lib/analyze";
import { detectAddressKind, isSolanaAddress } from "@/lib/solana";
import { fail } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get("q") || "").trim();
  if (!q || q.length > 64) return NextResponse.json({ error: "bad_query" }, { status: 400 });
  try {
    if (isSolanaAddress(q)) {
      const kind = await detectAddressKind(q);
      return NextResponse.json({ kind, address: q });
    }
    const { results, source } = await searchTokens(q);
    return NextResponse.json({ kind: "search", results, source });
  } catch (e) {
    return fail(e);
  }
}
