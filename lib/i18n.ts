// Plain-language copy in English and Brazilian Portuguese. Shared by client and server.
import type { Lang, Level, Signal, SignalId } from "./types";

export const fmtPct = (n: number, lang: Lang) => {
  const loc = lang === "pt" ? "pt-BR" : "en-US";
  if (n > 0 && n < 0.01) return lang === "pt" ? "< 0,01%" : "< 0.01%";
  const digits = n < 1 ? 2 : 1;
  return new Intl.NumberFormat(loc, { maximumFractionDigits: digits }).format(n) + "%";
};
/** Exact dollars with cents (for "what you'd get back"). */
export const usdExact = (n: number | null | undefined, lang: Lang) => {
  if (n == null || !Number.isFinite(n)) return "—";
  return (lang === "pt" ? "US$ " : "$") + new Intl.NumberFormat(lang === "pt" ? "pt-BR" : "en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
};
export const usd = (n: number | null | undefined, lang: Lang) => {
  if (n == null || !Number.isFinite(n)) return "—";
  const loc = lang === "pt" ? "pt-BR" : "en-US";
  const abs = Math.abs(n);
  const opts: Intl.NumberFormatOptions = abs >= 1e6 ? { notation: "compact", maximumFractionDigits: 2 } : { maximumFractionDigits: abs < 1 ? 6 : abs < 100 ? 2 : 0 };
  return (lang === "pt" ? "US$ " : "$") + new Intl.NumberFormat(loc, opts).format(n);
};
const pct = (n: number | string | null | undefined, lang: Lang) =>
  n == null ? "—" : new Intl.NumberFormat(lang === "pt" ? "pt-BR" : "en-US", { maximumFractionDigits: 1 }).format(Number(n)) + "%";
const days = (n: number, lang: Lang) => {
  if (n < 1) { const h = Math.max(1, Math.round(n * 24)); return lang === "pt" ? `${h} h` : `${h} h`; }
  if (n < 60) { const d = Math.round(n); return lang === "pt" ? `${d} dia${d === 1 ? "" : "s"}` : `${d} day${d === 1 ? "" : "s"}`; }
  const m = Math.round(n / 30.4);
  if (m < 24) return lang === "pt" ? `${m} meses` : `${m} months`;
  const y = Math.round((n / 365) * 10) / 10;
  return lang === "pt" ? `${String(y).replace(".", ",")} anos` : `${y} years`;
};

export const UI = {
  en: {
    brand: "ExitLight",
    title: "Can I actually sell this?",
    tagline: "Know if you can sell before you buy.",
    placeholder: "Token address, token name, or wallet address",
    check: "Check",
    connect: "Use my wallet",
    connecting: "Connecting…",
    noWallet: "No Solana wallet found in this browser. Paste your wallet address instead.",
    examples: "Try:",
    loading: "Reading onchain data…",
    pick: "Several tokens match. Which one?",
    copycat: "Copycat tokens often reuse a famous name. Prefer the one listed on CoinGecko and double-check the address.",
    listed: "listed on CoinGecko",
    unlisted: "not listed",
    liquidityShort: "liquidity",
    verdictShort: { green: "Can sell", yellow: "Sell with care", red: "Hard to sell" } as Record<Exclude<Level, "unknown">, string>,
    verdict: { green: "Yes, you can likely sell it — for now.", yellow: "Maybe. Sell with care.", red: "Hard to sell." } as Record<Exclude<Level, "unknown">, string>,
    verdictSub: {
      green: "No red flags in the signals we check. Markets change fast, so check again before a big sale.",
      yellow: "Some signals deserve attention. Read them before you put more money in.",
      red: "At least one signal says getting your money back out could be difficult or costly.",
    } as Record<Exclude<Level, "unknown">, string>,
    why: "Why",
    signals: "What we checked",
    source: "Source",
    docs: "endpoint docs",
    view: "see it on GeckoTerminal",
    sampleSell: "Sell size to test",
    youGet: (got: string, impact: string) => `You'd get ~${got} back (${impact} price impact).`,
    veryNew: "Very new token",
    estimate: "estimate",
    wallet: "Your wallet",
    walletIntro: (n: number, via: string) => `${n} token${n === 1 ? "" : "s"} found (listed via ${via}). Each holding is tested with a sale of its full current value.`,
    notAnalyzed: "not checked",
    sellAll: (p: string) => `Selling all of it: ≈ ${p} price impact`,
    quickNote: "Quick check uses market depth vs. your holding size. Tap Check for the full report.",
    fullReport: "full report",
    checkThis: "Check",
    noTokens: "No tokens with a balance in this wallet.",
    share: "Share result",
    copied: "Link copied!",
    selfCustodyTitle: "Keep your keys",
    selfCustody: "What you hold is only truly yours in a wallet where you alone control the keys. Write your recovery phrase on paper, keep it offline, and never type it into a website or share it with anyone. No real support team will ever ask for it.",
    disclaimer: "Educational tool, not financial advice. Verdicts come from this app's own rules applied to public onchain data, which can lag or change in minutes. Slippage is an estimate.",
    attribution: "Data by CoinGecko API",
    attributionOnchain: "On-chain data powered by CoinGecko API (GeckoTerminal)",
    builtFrom: "Built for the Long Tail hackathon, Dec 2026.",
    by: "by",
    emptyHint: "Paste a token mint, a name, or a wallet. We'll tell you — in plain language — whether you can actually sell it.",
    retry: "Try again",
    evm: "That looks like an Ethereum-style address. ExitLight only checks Solana tokens and wallets — paste a Solana address or a token name.",
    badQuery: "Paste a Solana token address, a token name, or a wallet address (up to 64 characters).",
    slow: "The data provider is slow right now. Try again in a few seconds.",
    error: "Something went wrong reading the data. Try again in a minute.",
    notFound: "We couldn't find that on Solana. Check the address or try the token name.",
    other: "That address is a Solana program or account type we can't check. Paste a token mint or a wallet address.",
    modeKeyless: "keyless demo mode (public GeckoTerminal API)",
    lang: "PT",
  },
  pt: {
    brand: "ExitLight",
    title: "Dá pra vender?",
    tagline: "Saiba se dá pra vender antes de comprar.",
    placeholder: "Endereço do token, nome do token ou endereço da carteira",
    check: "Verificar",
    connect: "Usar minha carteira",
    connecting: "Conectando…",
    noWallet: "Nenhuma carteira Solana encontrada neste navegador. Cole o endereço da sua carteira.",
    examples: "Teste:",
    loading: "Lendo os dados on-chain…",
    pick: "Vários tokens com esse nome. Qual deles?",
    copycat: "Tokens falsos costumam copiar nomes famosos. Prefira o que está listado na CoinGecko e confira o endereço.",
    listed: "listado na CoinGecko",
    unlisted: "não listado",
    liquidityShort: "liquidez",
    verdictShort: { green: "Dá pra vender", yellow: "Venda com cuidado", red: "Difícil vender" } as Record<Exclude<Level, "unknown">, string>,
    verdict: { green: "Sim, dá pra vender — por enquanto.", yellow: "Talvez. Venda com cuidado.", red: "Difícil vender." } as Record<Exclude<Level, "unknown">, string>,
    verdictSub: {
      green: "Nenhum sinal vermelho no que a gente checa. O mercado muda rápido, então confira de novo antes de uma venda grande.",
      yellow: "Alguns sinais merecem atenção. Leia antes de colocar mais dinheiro.",
      red: "Pelo menos um sinal mostra que tirar seu dinheiro daí pode ser difícil ou caro.",
    } as Record<Exclude<Level, "unknown">, string>,
    why: "Por quê",
    signals: "O que a gente checou",
    source: "Fonte",
    docs: "documentação do endpoint",
    view: "ver no GeckoTerminal",
    sampleSell: "Valor de venda para testar",
    youGet: (got: string, impact: string) => `Você receberia cerca de ${got} (${impact} de impacto no preço).`,
    veryNew: "Token muito novo",
    estimate: "estimativa",
    wallet: "Sua carteira",
    walletIntro: (n: number, via: string) => `${n} token${n === 1 ? "" : "s"} encontrado${n === 1 ? "" : "s"} (lista via ${via}). Cada posição é testada com a venda do valor total que você tem hoje.`,
    notAnalyzed: "não checado",
    sellAll: (p: string) => `Vendendo tudo: ≈ ${p} de impacto no preço`,
    quickNote: "A checagem rápida compara a liquidez do mercado com o tamanho da sua posição. Toque em Checar para o relatório completo.",
    fullReport: "relatório completo",
    checkThis: "Checar",
    noTokens: "Nenhum token com saldo nesta carteira.",
    share: "Compartilhar resultado",
    copied: "Link copiado!",
    selfCustodyTitle: "Guarde suas chaves",
    selfCustody: "O que você tem só é seu de verdade numa carteira em que só você controla as chaves. Anote a frase de recuperação no papel, guarde offline e nunca digite em site nenhum nem passe pra ninguém. Nenhum suporte de verdade vai pedir essa frase.",
    disclaimer: "Ferramenta educativa, não é recomendação de investimento. O veredito vem das regras deste app aplicadas a dados on-chain públicos, que podem atrasar ou mudar em minutos. A derrapagem é uma estimativa.",
    attribution: "Data by CoinGecko API",
    attributionOnchain: "Dados on-chain fornecidos pela CoinGecko API (GeckoTerminal)",
    builtFrom: "Feito para o hackathon Long Tail, dez/2026.",
    by: "por",
    emptyHint: "Cole o endereço de um token, um nome ou uma carteira. A gente responde, em linguagem simples, se dá pra vender.",
    retry: "Tentar de novo",
    evm: "Isso parece um endereço do tipo Ethereum. O ExitLight só checa tokens e carteiras da Solana: cole um endereço da Solana ou o nome do token.",
    badQuery: "Cole o endereço de um token da Solana, o nome de um token ou o endereço de uma carteira (até 64 caracteres).",
    slow: "O provedor de dados está lento agora. Tente de novo em alguns segundos.",
    error: "Algo deu errado ao ler os dados. Tente de novo em um minuto.",
    notFound: "Não encontramos isso na Solana. Confira o endereço ou tente o nome do token.",
    other: "Esse endereço é um programa ou tipo de conta da Solana que não dá pra checar. Cole o endereço de um token ou de uma carteira.",
    modeKeyless: "modo demonstração sem chave (API pública do GeckoTerminal)",
    lang: "EN",
  },
};

export const SIGNAL_TITLE: Record<SignalId, Record<Lang, string>> = {
  liquidity: { en: "Money in the market", pt: "Dinheiro no mercado" },
  slippage: { en: "You'd get back", pt: "Você recebe" },
  age: { en: "How old the market is", pt: "Idade do mercado" },
  mint: { en: "Can the creator print more?", pt: "O criador pode emitir mais?" },
  freeze: { en: "Can the creator freeze your tokens?", pt: "O criador pode congelar seus tokens?" },
  honeypot: { en: "Honeypot check", pt: "Checagem de armadilha (honeypot)" },
  holders: { en: "Who holds it", pt: "Quem tem o token" },
  sells: { en: "Did others manage to sell?", pt: "Os outros conseguiram vender?" },
  gtscore: { en: "GeckoTerminal score", pt: "Nota GeckoTerminal" },
  liqdrop: { en: "Is trading drying up?", pt: "A negociação está secando?" },
  insider: { en: "Is the creator or a big holder selling?", pt: "O criador ou um grande dono está vendendo?" },
  transferfee: { en: "Is there a fee on every sale?", pt: "Tem taxa em toda venda?" },
  extensions: { en: "Hidden token powers", pt: "Poderes escondidos no token" },
};

/** Headline value + one plain sentence for a signal. */
export function describe(s: Signal, lang: Lang): { value: string; text: string } {
  const pt = lang === "pt";
  const L = s.level;
  switch (s.id) {
    case "liquidity": {
      const v = s.value as number | null;
      if (v == null && s.extra?.reason === "unavailable") return { value: "—", text: pt ? "Não deu pra carregar os pools agora. Não inventamos um número." : "We couldn't load pool data just now. We aren't guessing a number." };
      if (v == null) return { value: "—", text: pt ? "Não achamos nenhum pool de negociação. Sem pool, não tem pra quem vender." : "We found no trading pool. With no pool, there is nobody to sell to." };
      const val = usd(v, lang);
      return { value: val, text:
        L === "green" ? (pt ? `O maior pool tem ${val} em liquidez. Dá pra vender valores normais sem mexer muito no preço.` : `The biggest pool holds ${val}. Normal-size sales won't move the price much.`)
        : L === "yellow" ? (pt ? `O maior pool tem só ${val}. Vendas maiores podem derrubar o preço.` : `The biggest pool holds only ${val}. Larger sales can push the price down.`)
        : (pt ? `O maior pool tem só ${val}. É muito pouco dinheiro pra absorver vendas.` : `The biggest pool holds only ${val}. That's very little money to absorb sales.`) };
    }
    case "slippage": {
      const v = s.value as number | null;
      const sell = usd(Number(s.extra?.sellUsd ?? 0), lang);
      if (v == null && s.extra?.reason === "unavailable") return { value: "—", text: pt ? "Não deu pra estimar o que você receberia: os dados do pool não chegaram." : "We couldn't estimate what you'd get back: pool data didn't arrive." };
      if (v == null) return { value: "—", text: pt ? "Sem pool, não dá pra estimar." : "No pool, so no estimate." };
      const p = fmtPct(v, lang);
      const got = s.extra?.proceedsUsd != null ? usdExact(Number(s.extra.proceedsUsd), lang) : null;
      return { value: got ? `~${got}` : `≈ ${p}`, text:
        L === "green" ? (pt ? `Vendendo ${sell}, você receberia cerca de ${got ?? "—"} (${p} de impacto no preço).` : `Selling ${sell}, you'd get ~${got ?? "—"} back (${p} price impact).`)
        : L === "yellow" ? (pt ? `Vendendo ${sell}, você receberia cerca de ${got ?? "—"} (${p} de impacto no preço).` : `Selling ${sell}, you'd get ~${got ?? "—"} back (${p} price impact).`)
        : (pt ? `Vendendo ${sell}, você receberia só cerca de ${got ?? "—"} (${p} de impacto no preço). Caro demais.` : `Selling ${sell}, you'd get only ~${got ?? "—"} back (${p} price impact). That's very expensive.`) };
    }
    case "age": {
      const v = s.value as number | null;
      if (v == null) return { value: "—", text: pt ? "Não sabemos quando o primeiro pool foi criado." : "We don't know when the first pool was created." };
      const d = days(v, lang);
      return { value: d, text:
        L === "green" ? (pt ? `O primeiro pool existe há ${d}. Já passou pela fase mais arriscada.` : `The first pool is ${d} old. It's past the riskiest early phase.`)
        : L === "yellow" ? (pt ? `O primeiro pool tem só ${d}. Tokens novos costumam ter liquidez instável.` : `The first pool is only ${d} old. New tokens often have unstable liquidity.`)
        : (pt ? `O primeiro pool tem só ${d}. Muitos tokens somem nos primeiros dias.` : `The first pool is only ${d} old. Many tokens vanish in their first days.`) };
    }
    case "mint":
      if (s.extra?.issuer) return { value: pt ? "Sim (emissor)" : "Yes (issuer)", text: pt ? "Um emissor identificado controla a emissão, o que é normal em stablecoins e ativos embrulhados. Não pesa no veredito, mas saiba que a oferta não é fixa." : "A known issuer controls supply, which is normal for stablecoins and wrapped assets. It doesn't count against the verdict, but supply isn't fixed." };
      return s.value === "yes" ? { value: pt ? "Sim" : "Yes", text: pt ? "O criador ainda pode criar mais tokens do nada, e isso dilui o que você tem." : "The creator can still create new tokens out of thin air, diluting what you hold." }
        : s.value === "no" ? { value: pt ? "Não" : "No", text: pt ? "Ninguém pode emitir mais tokens. A quantidade total está travada." : "Nobody can create more tokens. The supply is locked." }
        : { value: "—", text: pt ? "Informação indisponível." : "Not available." };
    case "freeze":
      if (s.extra?.issuer) return { value: pt ? "Sim (emissor)" : "Yes (issuer)", text: pt ? "O emissor pode congelar contas, por exemplo por ordem judicial. É comum em stablecoins reguladas e não pesa no veredito." : "The issuer can freeze accounts, for example on legal orders. This is common for regulated stablecoins and doesn't count against the verdict." };
      return s.value === "yes" ? { value: pt ? "Sim" : "Yes", text: pt ? "O criador pode congelar sua conta do token, e aí você não consegue vender." : "The creator can freeze your token account, and then you can't sell." }
        : s.value === "no" ? { value: pt ? "Não" : "No", text: pt ? "Ninguém pode congelar seus tokens." : "Nobody can freeze your tokens." }
        : { value: "—", text: pt ? "Informação indisponível." : "Not available." };
    case "honeypot":
      return s.value === "yes" ? { value: pt ? "Alerta" : "Flagged", text: pt ? "Este token foi marcado como honeypot: dá pra comprar, mas talvez não dê pra vender." : "This token is flagged as a honeypot: you can buy, but may not be able to sell." }
        : { value: pt ? "Ok" : "OK", text: pt ? "Não foi marcado como honeypot." : "Not flagged as a honeypot." };
    case "holders": {
      const v = s.value as number | null;
      const top1 = s.extra?.top1 as number | null | undefined;
      if (v == null && top1 == null) return { value: "—", text: pt ? "Distribuição de donos indisponível." : "Holder distribution not available." };
      const p = pct(v, lang);
      const t1 = top1 != null ? (pt ? ` A maior carteira tem ${pct(top1, lang)} (pode ser o próprio pool).` : ` The largest wallet holds ${pct(top1, lang)} (it may be the pool itself).`) : "";
      return { value: v != null ? (pt ? `Top 10: ${p}` : `Top 10: ${p}`) : `Top 1: ${pct(top1!, lang)}`, text:
        (L === "green" ? (pt ? `As 10 maiores carteiras têm ${p}. A posse está bem espalhada.` : `The top 10 wallets hold ${p}. Ownership is fairly spread out.`)
        : L === "yellow" ? (pt ? `As 10 maiores carteiras têm ${p}. Se poucas pessoas venderem juntas, o preço pode cair forte.` : `The top 10 wallets hold ${p}. If a few of them sell together, the price can drop hard.`)
        : (pt ? `As 10 maiores carteiras têm ${p}. Pouca gente controla quase tudo.` : `The top 10 wallets hold ${p}. A handful of wallets control almost everything.`)) + t1 };
    }
    case "sells": {
      const reason = s.extra?.reason;
      const b = s.extra?.buys ?? 0, se = s.extra?.sells ?? 0, u = Number(s.extra?.uniqueSellers ?? 0);
      if (reason === "unavailable") return { value: "—", text: pt ? "Negociações recentes indisponíveis. Não inventamos um número." : "Recent trades not available. We aren't guessing a number." };
      if (reason === "no_trades") return { value: pt ? "Parado" : "Dead", text: pt ? "Nenhuma negociação nas últimas 24h. Ninguém está comprando nem vendendo." : "No trades in the last 24h. Nobody is buying or selling." };
      if (reason === "no_sells") return { value: pt ? "0 vendas" : "0 sells", text: pt ? `${b} compras e nenhuma venda nas negociações recentes. Isso pode significar que ninguém consegue vender.` : `${b} buys and zero sells in recent trades. That can mean nobody is able to sell.` };
      const share = pct(s.value as number, lang);
      const wh = s.extra?.windowH != null ? Number(s.extra.windowH) : null;
      const whTxt = wh == null ? null : wh < 1 ? (pt ? `${Math.max(1, Math.round(wh * 60))} minutos` : `${Math.max(1, Math.round(wh * 60))} minutes`) : (pt ? `${String(wh).replace(".", ",")} horas` : `${wh} hours`);
      const span = whTxt == null ? (pt ? "nas últimas 24h" : "in the last 24 hours") : (pt ? `nas últimas 300 negociações (cerca de ${whTxt})` : `in the latest 300 trades (about ${whTxt})`);
      const who = u > 0 ? (pt ? ` ${se} vendas de ${u} carteira${u === 1 ? "" : "s"} diferente${u === 1 ? "" : "s"} ${span}.` : ` ${se} successful sell${se === 1 ? "" : "s"} from ${u} unique wallet${u === 1 ? "" : "s"} ${span}.`) : "";
      return { value: pt ? `${se} vendas / ${b} compras` : `${se} sells / ${b} buys`, text:
        L === "yellow" ? (pt ? `${share} do volume recente é venda. Muita gente saindo, o preço pode estar caindo.` : `${share} of recent volume is selling. Lots of people are exiting; the price may be falling.`) + who
        : (pt ? `Sim: pessoas estão conseguindo vender (${share} do volume recente é venda).` : `Yes: people are managing to sell (${share} of recent volume is sells).`) + who };
    }
    case "gtscore": {
      const v = s.value as number | null;
      if (v == null) return { value: "—", text: pt ? "Nota indisponível." : "Score not available." };
      return { value: `${v}/100`, text: pt ? "Nota geral do GeckoTerminal sobre pool, transações, criação, informações e donos." : "GeckoTerminal's overall score for pool, transactions, creation, info and holders." };
    }
    case "liqdrop": {
      const v = s.value as number | null;
      if (v == null) return { value: "—", text: pt ? "Não deu pra ver se o movimento do pool caiu: o histórico não chegou. Não inventamos um número." : "We couldn't tell if pool activity dropped: the history didn't arrive. We aren't guessing a number." };
      const p = fmtPct(Math.abs(v), lang);
      const signed = v > 0 ? (pt ? `+${p}` : `+${p}`) : `−${p}`;
      return { value: signed, text:
        L === "red" ? (pt ? `O volume do pool nas últimas 6h caiu ${p} em relação às 18h anteriores. O mercado pode estar secando.` : `Pool volume in the last 6 hours is down ${p} versus the previous 18 hours. The market may be drying up.`)
        : L === "yellow" ? (pt ? `O volume do pool nas últimas 6h caiu ${p} em relação às 18h anteriores.` : `Pool volume in the last 6 hours is down ${p} versus the previous 18 hours.`)
        : (pt ? `O volume do pool nas últimas 6h está estável ou maior (variação ${signed} em relação às 18h anteriores).` : `Pool volume in the last 6 hours is steady or higher (change ${signed} vs. the previous 18 hours).`) };
    }
    case "transferfee": {
      const v = Number(s.value ?? 0);
      const p = fmtPct(v, lang);
      return { value: p, text:
        L === "green" ? (pt ? `Este token cobra ${p} em cada transferência ou venda. É pouco, mas você recebe menos que o estimado.` : `This token takes ${p} of every transfer or sale. It's small, but you get a bit less than estimated.`)
        : L === "yellow" ? (pt ? `Este token cobra ${p} em cada transferência ou venda, direto no próprio token. Você recebe menos do que a estimativa de preço mostra.` : `This token takes ${p} of every transfer or sale, built into the token itself. You'll receive less than the price estimate shows.`)
        : (pt ? `Este token cobra ${p} em cada transferência ou venda. É uma taxa enorme: boa parte do que você vender fica pelo caminho.` : `This token takes ${p} of every transfer or sale. That's a huge fee: a big part of what you sell is lost on the way.`) };
    }
    case "extensions": {
      const list = String(s.value ?? "").split(",").filter(Boolean);
      const names: Record<string, [string, string]> = {
        permanentDelegate: ["someone can take or burn tokens from any wallet", "alguém pode tirar ou queimar tokens de qualquer carteira"],
        pausable: ["all transfers can be paused", "todas as transferências podem ser pausadas"],
        nonTransferable: ["tokens can't be transferred at all", "os tokens não podem ser transferidos"],
        transferHook: ["a custom program runs on every transfer and could block it", "um programa próprio roda em toda transferência e pode bloqueá-la"],
        defaultFrozen: ["new token accounts start frozen", "contas novas do token já nascem congeladas"],
      };
      const txt = list.map((k) => (names[k] ? names[k][pt ? 1 : 0] : k)).join(pt ? "; " : "; ");
      const short = list.length > 1 ? (pt ? `${list.length} poderes` : `${list.length} powers`) : pt ? "Sim" : "Yes";
      if (s.extra?.issuer) return { value: pt ? `${short} (emissor)` : `${short} (issuer)`, text: pt ? `Este token tem recursos especiais do Token-2022 (${txt}). Em ativos de emissor conhecido isso é normal e não pesa no veredito, mas saiba que existe.` : `This token has special Token-2022 features (${txt}). That's normal for assets from a known issuer and doesn't count against the verdict, but you should know it exists.` };
      return { value: short, text: L === "red"
        ? (pt ? `Este token tem poderes que podem prender seu dinheiro: ${txt}.` : `This token has powers that can trap your money: ${txt}.`)
        : (pt ? `Este token tem um recurso especial do Token-2022 que merece atenção: ${txt}.` : `This token has a Token-2022 feature worth a look: ${txt}.`) };
    }
    case "insider": {
      const v = s.value as number | null;
      if (v == null) return { value: "—", text: pt ? "Não deu pra cruzar vendas recentes com o criador ou os maiores donos." : "We couldn't match recent sells to the creator or large holders." };
      const c = Number(s.extra?.creator ?? 0), th = Number(s.extra?.topHolders ?? 0);
      if (v === 0) return { value: pt ? "Não vimos" : "None seen", text: pt ? "Nas vendas recentes, não apareceu o criador nem um grande dono (fora pools)." : "In recent sells, we didn't see the creator or a large holder (excluding pools)." };
      const bits = [];
      if (c) bits.push(pt ? `${c} venda${c === 1 ? "" : "s"} do criador` : `${c} sell${c === 1 ? "" : "s"} from the creator`);
      if (th) bits.push(pt ? `${th} de um grande dono` : `${th} from a large holder`);
      const who = bits.join(pt ? " e " : " and ");
      const w = s.extra?.windowH != null;
      const spanPt = w ? "nas negociações mais recentes" : "nas últimas 24h", spanEn = w ? "in the most recent trades" : "in the last 24 hours";
      return { value: String(v), text: L === "red"
        ? (pt ? `Alerta: ${who} ${spanPt}. Quem criou ou concentra tokens está saindo.` : `Warning: ${who} ${spanEn}. The creator or a concentrated holder is exiting.`)
        : (pt ? `Atenção: ${who} ${spanPt}.` : `Attention: ${who} ${spanEn}.`) };
    }
  }
}

export const LEVEL_LABEL: Record<Level, Record<Lang, string>> = {
  green: { en: "OK", pt: "OK" },
  yellow: { en: "Attention", pt: "Atenção" },
  red: { en: "Danger", pt: "Perigo" },
  unknown: { en: "No data", pt: "Sem dado" },
};
