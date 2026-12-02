import type { Metadata } from "next";
import { headers } from "next/headers";
import Checker from "@/components/Checker";
import { getConfig } from "@/lib/config";
import { langFromAccept } from "@/lib/lang";

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || "";

export async function generateMetadata({ searchParams }: { searchParams: SP }): Promise<Metadata> {
  const sp = await searchParams;
  const t = one(sp.t);
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(t)) return {};
  // Share links are language-neutral; the preview follows the crawler's Accept-Language (EN otherwise).
  const lang = langFromAccept((await headers()).get("accept-language"));
  const img = `/api/card?t=${t}&lang=${lang}`;
  return { openGraph: { images: [img] }, twitter: { card: "summary_large_image", images: [img] } };
}

export default async function Page({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const acceptLang = langFromAccept((await headers()).get("accept-language"));
  return <Checker initialToken={one(sp.t)} initialWallet={one(sp.w)} acceptLang={acceptLang} keyless={!getConfig().keyed} />;
}
