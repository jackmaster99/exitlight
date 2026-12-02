import { ImageResponse } from "next/og";
import { AUTHOR_CREDIT } from "@/lib/brand";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Og() {
  const lamps = [
    { c: "#3ee08f", on: false },
    { c: "#f0c14b", on: true },
    { c: "#ff5c5c", on: false },
  ];
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          background: "linear-gradient(180deg, #12141c 0%, #07080c 60%)",
          color: "#f3efe6",
          padding: "64px 72px",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center" }}>
          {lamps.map((l, i) => (
            <div
              key={i}
              style={{
                width: l.on ? 28 : 18,
                height: l.on ? 28 : 18,
                borderRadius: 14,
                background: l.c,
                marginRight: 10,
                opacity: l.on ? 1 : 0.4,
                display: "flex",
              }}
            />
          ))}
          <div style={{ display: "flex", fontSize: 32, fontWeight: 700, letterSpacing: "-0.03em", marginLeft: 8 }}>ExitLight</div>
        </div>
        <div style={{ display: "flex", fontSize: 72, fontWeight: 600, letterSpacing: "-0.04em", marginTop: 36, lineHeight: 1.05, maxWidth: 980 }}>
          Know if you can sell before you buy.
        </div>
        <div style={{ display: "flex", fontSize: 28, color: "#b7b1a6", marginTop: 24 }}>
          A plain-language traffic light for Solana tokens. Data by CoinGecko API.
        </div>
        <div style={{ display: "flex", marginTop: "auto", fontSize: 22, color: "#9a9488" }}>
          by {AUTHOR_CREDIT} · exitlight.netlify.app
        </div>
      </div>
    ),
    { ...size },
  );
}
