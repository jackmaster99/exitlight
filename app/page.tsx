import type { Metadata } from "next";
import Checker from "@/components/Checker";
import { getConfig } from "@/lib/config";

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || "";

export async function generateMetadata({ searchParams }: { searchParams: SP }): Promise<Metadata> {
  const sp = await searchParams;
  const t = one(sp.t);
  const lang = one(sp.lang) === "pt" ? "pt" : "en";
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(t)) return {};
  const img = `/api/card?t=${t}&lang=${lang}`;
  return { openGraph: { images: [img] }, twitter: { card: "summary_large_image", images: [img] } };
}

export default async function Page({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  return <Checker initialToken={one(sp.t)} initialWallet={one(sp.w)} initialLang={one(sp.lang)} keyless={!getConfig().keyed} />;
}
