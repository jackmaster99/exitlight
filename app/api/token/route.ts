import { NextResponse } from "next/server";
import { analyzeToken } from "@/lib/analyze";
import { isSolanaAddress } from "@/lib/solana";
import { fail } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  const mint = (p.get("mint") || "").trim();
  const sell = Number(p.get("sell") || "0");
  if (!isSolanaAddress(mint)) return NextResponse.json({ error: "bad_mint" }, { status: 400 });
  try {
    const report = await analyzeToken(mint, { sampleSellUsd: sell > 0 && sell <= 10_000_000 ? sell : undefined });
    return NextResponse.json(report);
  } catch (e) {
    return fail(e);
  }
}
