import type { Lang } from "./types";

export const LANG_STORAGE_KEY = "exitlight-lang";

export function isLang(s: string | null | undefined): s is Lang {
  return s === "en" || s === "pt";
}

/** PT only when the highest-priority tag is pt or pt-*. Everything else, including a missing header, is EN. */
export function langFromAccept(header: string | null | undefined): Lang {
  if (!header) return "en";
  const parts = header.split(",").map((s) => {
    const [tag, rest] = s.trim().split(";");
    const q = rest?.toLowerCase().includes("q=") ? parseFloat(rest.split("q=")[1]) : 1;
    return { tag: (tag || "").trim().toLowerCase(), q: Number.isFinite(q) ? q : 1 };
  }).filter((p) => p.tag && p.tag !== "*").sort((a, b) => b.q - a.q);
  const top = parts[0]?.tag ?? "";
  return top === "pt" || top.startsWith("pt-") ? "pt" : "en";
}

export function langFromNavigator(nav?: { language?: string; languages?: readonly string[] } | null): Lang {
  const list = nav?.languages?.length ? [...nav.languages] : nav?.language ? [nav.language] : [];
  const top = (list[0] || "").toLowerCase();
  return top === "pt" || top.startsWith("pt-") ? "pt" : "en";
}
