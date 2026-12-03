"use client";
import { useCallback, useEffect, useState } from "react";
import { UI, SIGNAL_TITLE, LEVEL_LABEL, describe, usd, usdExact, fmtPct } from "@/lib/i18n";
import type { Lang, Signal, TokenReport } from "@/lib/types";
import { LANG_STORAGE_KEY, isLang, langFromNavigator } from "@/lib/lang";
import { AUTHOR_CREDIT, AUTHOR_URL } from "@/lib/brand";

type WalletResult = {
  holdings: { mint: string; symbol: string | null; name: string | null; amount: number; valueUsd: number | null; reserveUsd: number | null; quick: { level: "green" | "yellow" | "red"; slippagePct: number | null } | null; report: TokenReport | null; error?: string }[];
  listedVia: string;
  totalTokens: number;
};
type Candidate = { mint: string; name: string; symbol: string | null; poolName: string; liquidityUsd: number; listed: boolean };
type State =
  | { s: "idle" }
  | { s: "loading" }
  | { s: "error"; msg: string }
  | { s: "pick"; results: Candidate[] }
  | { s: "token"; report: TokenReport }
  | { s: "wallet"; data: WalletResult; address: string };

const SELL_SIZES = [100, 500, 1000, 5000];
const EXAMPLES = [
  { label: "WIF", q: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm" },
  { label: "bonk", q: "bonk" },
  { label: "JUP", q: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN" },
];

export default function Checker({ initialToken, initialWallet, acceptLang, keyless }: { initialToken?: string; initialWallet?: string; acceptLang?: Lang; keyless: boolean }) {
  const [lang, setLang] = useState<Lang>(acceptLang ?? "en");
  const [q, setQ] = useState(initialToken || initialWallet || "");
  const [st, setSt] = useState<State>(() => (initialToken || initialWallet ? { s: "loading" } : { s: "idle" }));
  const [sell, setSell] = useState(500);
  const [toast, setToast] = useState("");
  const [masked, setMasked] = useState(false);
  const t = UI[lang];
  const shown = masked && isSolanaAddress(q) ? short(q) : q;

  useEffect(() => {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    const next: Lang = isLang(saved) ? saved : langFromNavigator(navigator);
    setLang(next);
    document.documentElement.lang = next === "pt" ? "pt-BR" : "en";
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang === "pt" ? "pt-BR" : "en";
  }, [lang]);

  const setLangPersist = (next: Lang) => {
    setLang(next);
    localStorage.setItem(LANG_STORAGE_KEY, next);
  };

  const setUrl = (params: Record<string, string>) => {
    const u = new URL(window.location.href);
    u.search = new URLSearchParams(params).toString();
    window.history.replaceState(null, "", u.toString());
  };

  const loadToken = useCallback(async (mint: string, size = sell) => {
    setSt({ s: "loading" });
    let r: Response;
    try {
      r = await fetch(`/api/token?mint=${mint}&sell=${size}`);
    } catch {
      return setSt({ s: "error", msg: UI[lang].error });
    }
    if (!r.ok) return setSt({ s: "error", msg: r.status === 404 ? UI[lang].notFound : r.status === 429 || r.status === 504 ? UI[lang].slow : UI[lang].error });
    setSt({ s: "token", report: await r.json() });
    setQ(mint);
    setMasked(true);
    setUrl({ t: mint });
  }, [sell, lang]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadWallet = useCallback(async (address: string) => {
    setSt({ s: "loading" });
    let r: Response;
    try {
      r = await fetch(`/api/wallet?address=${address}`);
    } catch {
      return setSt({ s: "error", msg: UI[lang].error });
    }
    if (!r.ok) return setSt({ s: "error", msg: r.status === 429 || r.status === 504 || r.status === 502 ? UI[lang].slow : UI[lang].error });
    setSt({ s: "wallet", data: await r.json(), address });
    setQ(address);
    setMasked(true);
    setUrl({ w: address });
  }, [lang]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = useCallback(async (input: string) => {
    const v = input.trim();
    if (!v) return;
    setSt({ s: "loading" });
    try {
      const r = await fetch(`/api/check?q=${encodeURIComponent(v)}`);
      if (!r.ok) return setSt({ s: "error", msg: r.status === 400 ? UI[lang].badQuery : r.status === 404 ? UI[lang].notFound : r.status === 429 || r.status === 504 ? UI[lang].slow : UI[lang].error });
      const j = await r.json();
      if (j.kind === "evm") return setSt({ s: "error", msg: UI[lang].evm });
      if (j.kind === "mint") return loadToken(j.address);
      if (j.kind === "wallet") return loadWallet(j.address);
      if (j.kind === "other") return setSt({ s: "error", msg: UI[lang].other });
      if (!j.results?.length) return setSt({ s: "error", msg: UI[lang].notFound });
      if (j.results.length === 1 && j.results[0].listed) return loadToken(j.results[0].mint);
      setSt({ s: "pick", results: j.results });
    } catch {
      setSt({ s: "error", msg: UI[lang].error });
    }
  }, [lang, loadToken, loadWallet]);

  useEffect(() => {
    if (initialToken) loadToken(initialToken);
    else if (initialWallet) loadWallet(initialWallet);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const connect = async () => {
    const w = (window as any).phantom?.solana ?? (window as any).solana;
    if (!w?.connect) return setSt({ s: "error", msg: t.noWallet });
    try {
      const res = await w.connect();
      const addr = (res?.publicKey ?? w.publicKey)?.toString();
      if (addr) { setQ(addr); loadWallet(addr); }
    } catch {
      /* user closed the popup */
    }
  };

  const share = async (mint: string) => {
    const url = `${window.location.origin}/?t=${mint}`;
    try {
      if (navigator.share) await navigator.share({ title: t.title, url });
      else { await navigator.clipboard.writeText(url); setToast(t.copied); setTimeout(() => setToast(""), 2000); }
    } catch { /* cancelled */ }
  };

  return (
    <main className="wrap">
      <header className="top">
        <div className="brandblock">
          <div className="brand" aria-hidden="true"><span className="dot g" /><span className="dot y" /><span className="dot r" /><span className="brandname">{t.brand}</span></div>
          <a className="byline" href={AUTHOR_URL} target="_blank" rel="noreferrer">{t.by} {AUTHOR_CREDIT}</a>
        </div>
        <button className="lang" onClick={() => setLangPersist(lang === "pt" ? "en" : "pt")} aria-label={lang === "pt" ? `${t.lang} – mudar para inglês` : `${t.lang} – switch to Portuguese`}>{t.lang}</button>
      </header>
      <h1>{t.title}</h1>
      <p className="tag">{t.tagline}</p>

      <form className="search" onSubmit={(e) => { e.preventDefault(); run(q); }}>
        <input value={shown} onChange={(e) => { setMasked(false); setQ(e.target.value); }} placeholder={t.placeholder} spellCheck={false} autoCapitalize="off" autoCorrect="off" autoComplete="off" />
        <button type="submit" className="primary">{t.check}</button>
      </form>
      <div className="row">
        <button className="ghost" onClick={connect}>{t.connect}</button>
        <span className="muted small">{t.examples}</span>
        {EXAMPLES.map((e) => (
          <button key={e.label} className="chip" onClick={() => { setQ(e.q); run(e.q); }}>{e.label}</button>
        ))}
      </div>

      {st.s === "idle" && (
        <div className="card empty">
          <TrafficLight />
          <p>{t.emptyHint}</p>
        </div>
      )}
      {st.s === "loading" && (
        <div className="card empty" role="status" aria-live="polite">
          <TrafficLight pulse />
          <p>{t.loading}</p>
        </div>
      )}
      {st.s === "error" && (
        <div className="card err empty" role="alert">
          <TrafficLight active="red" />
          <p>{st.msg}</p>
          {q.trim() && <button className="ghost" onClick={() => run(q)}>{t.retry}</button>}
        </div>
      )}

      {st.s === "pick" && (
        <div className="card">
          <h2 className="eyebrow">{t.pick}</h2>
          <p className="small muted">{t.copycat}</p>
          <ul className="pick">
            {st.results.map((c) => (
              <li key={c.mint}>
                <button onClick={() => { setQ(c.mint); loadToken(c.mint); }}>
                  <span><b>{c.symbol ?? c.name}</b> <span className="muted small">{c.poolName}</span></span>
                  <span className="right">{usd(c.liquidityUsd, lang)} {t.liquidityShort}</span>
                  <code>{short(c.mint)}</code>
                  <span className={`badge ${c.listed ? "green" : "unknown"} right`}>{c.listed ? "✓ " + t.listed : t.unlisted}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {st.s === "token" && (
        <TokenView r={st.report} lang={lang} sell={sell} onSell={(n) => { setSell(n); loadToken(st.report.meta.mint, n); }} onShare={() => share(st.report.meta.mint)} />
      )}

      {st.s === "wallet" && <WalletView d={st.data} lang={lang} onCheck={(m) => { setQ(m); loadToken(m); }} />}

      <section className="card custody">
        <h2 className="eyebrow">🔑 {t.selfCustodyTitle}</h2>
        <p>{t.selfCustody}</p>
      </section>

      <footer className="foot">
        <p className="small">
          <a className="byline" href={AUTHOR_URL} target="_blank" rel="noreferrer">{t.by} {AUTHOR_CREDIT}</a>
        </p>
        <p className="small muted">{t.disclaimer}</p>
        <p className="small">
          <a href="https://www.coingecko.com/en/api?utm_source=exitlight&utm_medium=referral" target="_blank" rel="noreferrer">{t.attribution}</a>
          {keyless && <span className="muted"> · {t.modeKeyless}</span>}
        </p>
        <p className="small muted">{t.builtFrom}</p>
      </footer>
      {toast && <div className="toast">{toast}</div>}
    </main>
  );
}

function TokenView({ r, lang, sell, onSell, onShare }: { r: TokenReport; lang: Lang; sell: number; onSell: (n: number) => void; onShare: () => void }) {
  const t = UI[lang];
  const order = { red: 0, yellow: 1, green: 2, unknown: 3 } as const;
  const signals = [...r.signals].sort((a, b) => order[a.level] - order[b.level]);
  const slip = r.signals.find((s) => s.id === "slippage");
  const age = r.signals.find((s) => s.id === "age");
  const proceeds = slip?.extra?.proceedsUsd;
  const impact = typeof slip?.value === "number" ? slip.value : null;
  return (
    <>
      <section className={`card verdict v-${r.verdict.level}`}>
        <div className="tokrow">
          {r.meta.image && <img src={r.meta.image} alt="" width={44} height={44} className="logo" />}
          <div>
            <div className="sym">{r.meta.symbol} <span className="muted">{r.meta.name}</span></div>
            <code className="small muted">{short(r.meta.mint)}</code>
          </div>
        </div>
        <div className="hero">
          <TrafficLight active={r.verdict.level} />
          <div className="copy">
            <h2>{t.verdict[r.verdict.level]}</h2>
            {age?.level === "red" && <span className="newpill">{t.veryNew}</span>}
            <p>{t.verdictSub[r.verdict.level]}</p>
          </div>
        </div>
        {proceeds != null && impact != null && (
          <p className="proceeds">{t.youGet(usdExact(Number(proceeds), lang), fmtPct(impact, lang))}</p>
        )}
        <div className="row">
          <span className="small muted">{t.sampleSell}:</span>
          {SELL_SIZES.map((n) => (
            <button key={n} className={`chip ${n === sell ? "on" : ""}`} onClick={() => onSell(n)}>{usd(n, lang)}</button>
          ))}
        </div>
        <button className="ghost share" onClick={onShare}>↗ {t.share}</button>
      </section>
      <section className="card">
        <h2 className="eyebrow">{t.signals}</h2>
        <ul className="signals">
          {signals.map((s) => <SignalRow key={s.id} s={s} r={r} lang={lang} />)}
        </ul>
        <p className="small muted attr">
          <a href="https://www.coingecko.com/en/api?utm_source=exitlight&utm_medium=referral" target="_blank" rel="noreferrer">{t.attributionOnchain}</a>
        </p>
      </section>
    </>
  );
}

function SignalRow({ s, r, lang }: { s: Signal; r: TokenReport; lang: Lang }) {
  const t = UI[lang];
  const d = describe(s, lang);
  const src = r.sources[s.sourceKey];
  return (
    <li className={`sig l-${s.level}`}>
      <div className="sighead">
        <span className={`lamp sm ${s.level}`} />
        <span className="sigtitle">{SIGNAL_TITLE[s.id][lang]}</span>
        <span className="sigval">{d.value}</span>
      </div>
      <p>{d.text} <span className={`badge ${s.level}`}>{LEVEL_LABEL[s.level][lang]}</span></p>
      {src && (
        <p className="src small">
          {t.source}: <code>{src.endpoint}</code> · <a href={src.docs} target="_blank" rel="noreferrer">{t.docs}</a>
          {src.view && <> · <a href={src.view} target="_blank" rel="noreferrer">{s.sourceKey === "rpc" ? (lang === "pt" ? "ver no Solscan" : "see it on Solscan") : t.view}</a></>}
          {s.id === "slippage" && <> · <i>{t.estimate}</i></>}
        </p>
      )}
    </li>
  );
}

function WalletView({ d, lang, onCheck }: { d: WalletResult; lang: Lang; onCheck: (m: string) => void }) {
  const t = UI[lang];
  const via = d.listedVia === "solana-rpc" ? "Solana RPC + CoinGecko API" : "CoinGecko API";
  if (!d.holdings.length) return <div className="card">{t.noTokens}</div>;
  return (
    <section className="card">
      <h2 className="eyebrow">{t.wallet}</h2>
      <p className="small muted">{t.walletIntro(d.totalTokens, via)} {t.quickNote}</p>
      <ul className="holdings">
        {d.holdings.map((h) => {
          const lvl = h.report?.verdict.level ?? h.quick?.level;
          return (
            <li key={h.mint}>
              <span className={`lamp sm ${lvl ?? "unknown"}`} />
              <div className="hmain">
                <span><b>{h.report?.meta.symbol ?? h.symbol ?? short(h.mint)}</b> <span className="small muted">{usd(h.valueUsd, lang)}</span></span>
                {lvl ? <span className="small">{t.verdictShort[lvl]}{h.report && <span className="muted"> · {t.fullReport}</span>}</span> : <span className="small muted">{t.notAnalyzed}</span>}
                {h.quick?.slippagePct != null && <span className="small muted">{t.sellAll(fmtPct(h.quick.slippagePct, lang))}</span>}
              </div>
              <button className="chip" onClick={() => onCheck(h.mint)}>{t.checkThis}</button>
            </li>
          );
        })}
      </ul>
      <p className="small muted attr">
        <a href="https://www.coingecko.com/en/api?utm_source=exitlight&utm_medium=referral" target="_blank" rel="noreferrer">{t.attributionOnchain}</a>
      </p>
    </section>
  );
}

function TrafficLight({ active, pulse }: { active?: "green" | "yellow" | "red" | null; pulse?: boolean }) {
  const lamps: Array<"green" | "yellow" | "red"> = ["green", "yellow", "red"];
  return (
    <div className={`housing ${pulse ? "pulse" : ""}`} aria-hidden="true">
      {lamps.map((c) => (
        <span key={c} className={`lamp ${c} ${active === c ? "on" : ""}`} />
      ))}
    </div>
  );
}

const isSolanaAddress = (s: string) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s.trim());
const short = (a: string) => (a.length > 12 ? `${a.slice(0, 4)}…${a.slice(-4)}` : a);
