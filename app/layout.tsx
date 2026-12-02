import "./globals.css";
import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { Instrument_Sans, Instrument_Serif } from "next/font/google";
import { langFromAccept } from "@/lib/lang";
import { AUTHOR_CREDIT, AUTHOR_URL, SITE_URL } from "@/lib/brand";

const sans = Instrument_Sans({
  subsets: ["latin", "latin-ext"],
  variable: "--font-sans",
  display: "swap",
});
const serif = Instrument_Serif({
  subsets: ["latin", "latin-ext"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-serif",
  display: "swap",
});

const site = process.env.SITE_URL || SITE_URL;

export const metadata: Metadata = {
  metadataBase: new URL(site),
  title: "ExitLight — Know if you can sell before you buy",
  description:
    "ExitLight: know if you can sell a Solana token before you buy. Plain-language traffic light in EN/PT from CoinGecko onchain data. Data by CoinGecko API.",
  authors: [{ name: AUTHOR_CREDIT, url: AUTHOR_URL }],
  creator: AUTHOR_CREDIT,
  applicationName: "ExitLight",
  icons: { icon: "/favicon.svg", apple: "/apple-touch-icon.png" },
  openGraph: {
    title: "ExitLight — Know if you can sell before you buy",
    description: "Paste a Solana token and get a plain-language traffic light: can you actually sell it?",
    url: site,
    siteName: "ExitLight",
    type: "website",
    locale: "en_US",
  },
  twitter: {
    card: "summary_large_image",
    title: "ExitLight — Know if you can sell before you buy",
    description: "Paste a Solana token and get a plain-language traffic light: can you actually sell it?",
    creator: AUTHOR_CREDIT,
  },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#07080c" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = langFromAccept((await headers()).get("accept-language"));
  return (
    <html lang={lang === "pt" ? "pt-BR" : "en"} className={`${sans.variable} ${serif.variable}`}>
      <body>{children}</body>
    </html>
  );
}
