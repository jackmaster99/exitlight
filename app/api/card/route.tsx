// Shareable result card (PNG, 1200x630) used as the Open Graph image for /?t=<mint>.
import { ImageResponse } from "next/og";
import { analyzeToken } from "@/lib/analyze";
import { isSolanaAddress } from "@/lib/solana";
import { UI, SIGNAL_TITLE, describe } from "@/lib/i18n";
import type { Lang } from "@/lib/types";
import { isLang, langFromAccept } from "@/lib/lang";

export const dynamic = "force-dynamic";

const COLORS = { green: "#22c55e", yellow: "#facc15", red: "#ef4444", unknown: "#64748b" } as const;

export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  const mint = (p.get("t") || "").trim();
  const requested = p.get("lang");
  const lang: Lang = isLang(requested) ? requested : langFromAccept(req.headers.get("accept-language"));
  const t = UI[lang];
  if (!isSolanaAddress(mint)) return new Response("bad mint", { status: 400 });
  let r;
  try {
    r = await analyzeToken(mint);
  } catch {
    return new Response("unavailable", { status: 502 });
  }
  const color = COLORS[r.verdict.level];
  const top = r.signals.filter((s) => s.level !== "unknown").sort((a, b) => rank(a.level) - rank(b.level)).slice(0, 4);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#0b0f17", color: "#e5e7eb", padding: 56, fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", fontSize: 26, color: "#94a3b8", letterSpacing: "-0.02em" }}>{t.brand} · {t.title}</div>
        <div style={{ display: "flex", alignItems: "center", marginTop: 18 }}>
          <div style={{ width: 54, height: 54, borderRadius: 27, background: color, marginRight: 22, display: "flex" }} />
          <div style={{ display: "flex", fontSize: 58, fontWeight: 700 }}>{r.meta.symbol}</div>
          <div style={{ display: "flex", fontSize: 30, color: "#94a3b8", marginLeft: 18 }}>{r.meta.name.slice(0, 28)}</div>
        </div>
        <div style={{ display: "flex", fontSize: 50, fontWeight: 700, color, marginTop: 22 }}>{t.verdict[r.verdict.level]}</div>
        <div style={{ display: "flex", flexDirection: "column", marginTop: 26 }}>
          {top.map((s) => (
            <div key={s.id} style={{ display: "flex", fontSize: 28, marginTop: 8 }}>
              <div style={{ width: 16, height: 16, borderRadius: 8, background: COLORS[s.level], marginRight: 16, marginTop: 10, display: "flex" }} />
              <div style={{ display: "flex", color: "#cbd5e1" }}>{SIGNAL_TITLE[s.id][lang]}:</div>
              <div style={{ display: "flex", marginLeft: 10, fontWeight: 700 }}>{describe(s, lang).value.replace("≈", "~")}</div>
            </div>
          ))}
        </div>
        <div style={{ display: "flex", marginTop: "auto", justifyContent: "space-between", fontSize: 22, color: "#64748b" }}>
          <div style={{ display: "flex" }}>{t.attribution}</div>
          <div style={{ display: "flex" }}>{lang === "pt" ? "Não é recomendação de investimento" : "Not financial advice"}</div>
        </div>
      </div>
    ),
    { width: 1200, height: 630, headers: { "cache-control": "public, max-age=300" } },
  );
}
const rank = (l: string) => (l === "red" ? 0 : l === "yellow" ? 1 : 2);
