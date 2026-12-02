import { NextResponse } from "next/server";
import { analyzeWallet } from "@/lib/wallet";
import { isSolanaAddress } from "@/lib/solana";
import { fail } from "@/lib/http";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request) {
  const address = (new URL(req.url).searchParams.get("address") || "").trim();
  if (!isSolanaAddress(address)) return NextResponse.json({ error: "bad_address" }, { status: 400 });
  try {
    return NextResponse.json(await analyzeWallet(address));
  } catch (e) {
    return fail(e);
  }
}
