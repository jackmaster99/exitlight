// Shareable result card (PNG, 1200x630) used as the Open Graph image for /?t=<mint>.
import { ImageResponse } from "next/og";
import { analyzeToken } from "@/lib/analyze";
import { isSolanaAddress } from "@/lib/solana";
import { UI, SIGNAL_TITLE, describe, usd, usdExact, fmtPct } from "@/lib/i18n";
import type { Lang } from "@/lib/types";
import { isLang, langFromAccept } from "@/lib/lang";
import { AUTHOR_CREDIT } from "@/lib/brand";

export const dynamic = "force-dynamic";

const COLORS = { green: "#3ee08f", yellow: "#f0c14b", red: "#ff5c5c", unknown: "#6b7280" } as const;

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
  const top = r.signals.filter((s) => s.level !== "unknown").sort((a, b) => rank(a.level) - rank(b.level)).slice(0, 3);
  const slip = r.signals.find((s) => s.id === "slippage");
  const proceeds = slip?.extra?.proceedsUsd;
  const impact = typeof slip?.value === "number" ? slip.value : null;
  const youGet = proceeds != null && impact != null ? t.youGet(usdExact(Number(proceeds), lang), fmtPct(impact, lang)) : null;
  const lamps: Array<"green" | "yellow" | "red"> = ["green", "yellow", "red"];
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          background: "linear-gradient(180deg, #12141c 0%, #07080c 55%)",
          color: "#f3efe6",
          padding: "48px 56px 40px",
          fontFamily: "sans-serif",
          borderTop: `10px solid ${color}`,
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center" }}>
            {lamps.map((l) => (
              <div
                key={l}
                style={{
                  width: l === r.verdict.level ? 22 : 14,
                  height: l === r.verdict.level ? 22 : 14,
                  borderRadius: 11,
                  background: COLORS[l],
                  marginRight: 8,
                  opacity: l === r.verdict.level ? 1 : 0.35,
                  display: "flex",
                }}
              />
            ))}
            <div style={{ display: "flex", fontSize: 28, fontWeight: 700, letterSpacing: "-0.03em", marginLeft: 8 }}>{t.brand}</div>
          </div>
          <div style={{ display: "flex", fontSize: 22, color: "#94a3b8" }}>{t.title}</div>
        </div>

        <div style={{ display: "flex", alignItems: "center", marginTop: 28 }}>
          <div style={{ width: 64, height: 64, borderRadius: 32, background: color, boxShadow: `0 0 28px ${color}`, marginRight: 22, display: "flex" }} />
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontSize: 56, fontWeight: 800, letterSpacing: "-0.03em", lineHeight: 1 }}>{r.meta.symbol}</div>
            <div style={{ display: "flex", fontSize: 24, color: "#94a3b8", marginTop: 6 }}>{r.meta.name.slice(0, 36)}</div>
          </div>
        </div>

        <div style={{ display: "flex", fontSize: 40, fontWeight: 700, color, marginTop: 22, letterSpacing: "-0.02em" }}>{t.verdict[r.verdict.level]}</div>
        {youGet && (
          <div style={{ display: "flex", fontSize: 28, fontWeight: 600, color: "#f3efe6", marginTop: 8 }}>{youGet.replace("≈", "~")}</div>
        )}

        <div style={{ display: "flex", marginTop: 22, gap: 18 }}>
          {top.map((s) => (
            <div
              key={s.id}
              style={{
                display: "flex",
                flexDirection: "column",
                flex: 1,
                background: "#121826",
                border: "1px solid #243049",
                borderRadius: 16,
                padding: "14px 16px",
              }}
            >
              <div style={{ display: "flex", alignItems: "center" }}>
                <div style={{ width: 12, height: 12, borderRadius: 6, background: COLORS[s.level], marginRight: 8, display: "flex" }} />
                <div style={{ display: "flex", fontSize: 18, color: "#94a3b8" }}>{SIGNAL_TITLE[s.id][lang]}</div>
              </div>
              <div style={{ display: "flex", fontSize: 26, fontWeight: 700, marginTop: 8 }}>{describe(s, lang).value.replace("≈", "~")}</div>
            </div>
          ))}
        </div>

        <div style={{ display: "flex", marginTop: "auto", justifyContent: "space-between", fontSize: 20, color: "#9a9488" }}>
          <div style={{ display: "flex" }}>{t.by} {AUTHOR_CREDIT} · {t.attribution}</div>
          <div style={{ display: "flex" }}>exitlight.netlify.app · {lang === "pt" ? "Não é recomendação de investimento" : "Not financial advice"}</div>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      headers: {
        // The card depends on ?t= and ?lang= (and Accept-Language when lang is absent): key the CDN cache on all three.
        "cache-control": "public, max-age=0, must-revalidate",
        "netlify-cdn-cache-control": "public, max-age=300, stale-while-revalidate=60",
        "netlify-vary": "query=t|lang, header=accept-language",
        vary: "accept-language",
      },
    },
  );
}
const rank = (l: string) => (l === "red" ? 0 : l === "yellow" ? 1 : 2);
