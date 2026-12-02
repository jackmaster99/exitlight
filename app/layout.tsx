import "./globals.css";
import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { langFromAccept } from "@/lib/lang";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.SITE_URL || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000")),
  title: "ExitLight — Know if you can sell before you buy",
  description: "ExitLight: know if you can sell a Solana token before you buy. Plain-language traffic light in EN/PT from CoinGecko onchain data. Data by CoinGecko API.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0b0f17" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = langFromAccept((await headers()).get("accept-language"));
  return (
    <html lang={lang === "pt" ? "pt-BR" : "en"}>
      <body>{children}</body>
    </html>
  );
}
