# ExitLight

**Live app:** [https://exitlight.netlify.app](https://exitlight.netlify.app)

## Author

Built by [@jackmaster273](https://x.com/jackmaster273).


**Know if you can sell before you buy.**  
**Saiba se dá pra vender antes de comprar.**

ExitLight is a beginner-friendly web app for Solana tokens. Paste a token address, a token name, or a wallet address (or connect a wallet). You get a traffic-light verdict in plain **English or Brazilian Portuguese**, built from CoinGecko onchain data, with every number linked to the endpoint it came from.

The question the app answers is simple: **can I actually get my money back out?** In Portuguese the headline stays *Dá pra vender?*

Built for the **Long Tail hackathon (CoinGecko API × Superteam), Consumer Apps track**. All code in this repository was written from **1 Dec 2026** onwards, during the hackathon window.

| Token check (EN) | Risky token (PT) | Wallet mode | Share card |
|---|---|---|---|
| ![](docs/screenshots/02-token-green-en.png) | ![](docs/screenshots/03-token-red-pt.png) | ![](docs/screenshots/04-wallet-en.png) | ![](docs/screenshots/05-share-card-pt.png) |

## Why this exists

Most token checkers answer "is this safe to buy?". Beginners get hurt on the other side: they buy something on the long tail and later discover there's no market deep enough to sell, the creator can freeze their tokens, or nobody has managed to sell in 24 hours. ExitLight focuses on the **exit**:

- **Cost to sell your actual size.** Choose a sale size (or, in wallet mode, your whole holding) and see the estimated price impact.
- **Exit blockers.** Freeze authority, honeypot flags, zero sells despite many buys, dead markets.
- **Context.** Market age, holder concentration, mint authority and the GeckoTerminal score.
- **Hidden token powers.** Token-2022 fees on every sale and mint-level powers (permanent delegate, pause, transfer hook) are read straight from the Solana mint account.
- **Copycat protection.** Name search ranks CoinGecko-listed tokens first. The "exit pool" is the deepest pool among those that actually trade (at least 25% of the busiest pool's 24h volume), and its liquidity is capped at the token-level reserve, so a fake pool pairing a junk token with SOL or USDC (reported reserves of billions) can't look "deep". Order-book pools that report no reserve are never picked.

## How the verdict works

A deterministic rules engine (`lib/rules.ts`, unit-tested in `tests/`) turns facts into signals and one verdict. These thresholds are this app's own rules, not CoinGecko fields:

| Signal | Green | Yellow | Red |
|---|---|---|---|
| Liquidity of best pool (capped at token reserve) | ≥ $100k | $10k – $100k | < $10k or no pool |
| Estimated price impact for the sale size | ≤ 2% | 2 – 10% | > 10% |
| Age of the oldest pool | ≥ 30 days | 3 – 30 days | < 3 days |
| Mint authority | none | – | live |
| Freeze authority | none | – | live |
| Honeypot flag | no | – | yes |
| Token-2022 transfer fee (read from the mint account) | none or < 1% | 1 – 10% | > 10% |
| Token-2022 powers: permanent delegate, pausable, non-transferable, transfer hook, frozen-by-default accounts | none | hook or frozen-by-default | permanent delegate, pausable or non-transferable (a notice only for verified issuer assets) |
| Top-10 holders share (and largest holder, with key) | ≤ 50% (≤ 20%) | ≤ 80% (≤ 50%) | above |
| 24h trades on best pool | people are selling; unique wallets shown | sells > 70% of volume | no trades, or ≥ 10 buys and 0 sells |
| GeckoTerminal score | ≥ 70 | 40 – 70 | < 40 |
| Pool volume trend (last 6h vs previous 18h) | holds up | down 70%+ | down 90%+ |
| Creator or large-holder selling | none seen | one of the two is selling | both are selling |

- **Verdict:** any red means *Hard to sell*. Any yellow on an exit-critical signal (liquidity, price impact, freeze, honeypot, sells, insider selling), or three or more yellows, means *Maybe, sell with care*. Otherwise the verdict is *Yes, you can likely sell it, for now*. Signals with no data are shown as "No data" and don't count — the app never invents a number.
- **Deep-market context (added after a 15-token audit):** when the biggest pool is liquid (≥ $100k) and the sample sale barely moves the price, three signals are softened so blue chips are not flagged by noise: the volume trend is information only (falling volume doesn't stop you selling into a deep pool), and top-10 holder concentration and a low GeckoTerminal score are capped at yellow (pool vaults, exchanges and locked wallets inflate them). The concentration warning stays visible as yellow. None of this applies on a thin market, where all three can still turn the verdict red.
- **Issuer-managed assets:** tokens that are GeckoTerminal-verified *and* listed on CoinGecko (USDC, wrapped assets) keep mint and freeze authority on purpose. We show it as a notice, but it doesn't drive the verdict.
- **Price impact** uses the constant-product estimate `impact = sale / (reserve/2 + sale)`, and the UI also shows what you'd get back: `proceeds = sale × (reserve/2) / (reserve/2 + sale)`. Concentrated-liquidity pools can do better or worse, so this is always labelled an estimate.
- **Trade window:** the trades endpoint returns at most 300 trades. On busy tokens that sample covers only the most recent minutes or hours, and the UI says so ("in the latest 300 trades, about 2 hours") instead of claiming 24h.
- **Unavailable data:** if a CoinGecko call fails or times out, that signal is "No data" (not red). A successful call that finds no pool is still red — that is a real "nobody to sell to", not a missing response.

## How CoinGecko API is used

All calls go through server-side Next.js routes (`app/api/*`), so the key never reaches the browser. Responses are cached in memory for 60 seconds, retried with backoff on HTTP 429 and 5xx, and aborted after 10 seconds so a hung upstream never hangs the page. Onchain endpoints use network id `solana`.

| Endpoint | Used for | Plan |
|---|---|---|
| `GET /onchain/networks/solana/tokens/{address}/info` | name, logo, mint/freeze authority, honeypot flag, holder distribution (top 10), GT score, verified/listed status | public |
| `GET /onchain/networks/solana/tokens/{address}` | token-level total reserve (caps inflated pools) | public |
| `GET /onchain/networks/solana/tokens/{address}/pools` | best exit pool, liquidity, oldest pool age | public |
| `GET /onchain/networks/solana/pools/{address}/trades` | last-24h buys vs sells, unique sellers, creator/top-holder sells | public |
| `GET /onchain/networks/solana/pools/{address}/ohlcv/hour` | 24h volume trend (activity drying up) | public |
| `GET /onchain/search/pools?network=solana` | name and symbol search | public |
| `GET /onchain/networks/solana/tokens/multi/{addresses}` | candidate enrichment, wallet pricing (keyless fallback) | public (50 per call on Analyst) |
| `GET /onchain/networks/solana/tokens/{address}/top_holders` | largest single holder | **Analyst+** |
| `GET /onchain/wallets/{address}/balances?networks=solana` | wallet holdings with USD value and token reserve | **Analyst+** |

Every signal in the UI shows its endpoint, a link to the endpoint docs and a link to the same data on GeckoTerminal. Data is attributed as "Data by CoinGecko API", following the [attribution guide](https://brand.coingecko.com/resources/attribution-guide).

## How Solana is used

- **Solana onchain data:** every signal is about Solana tokens, pools and trades (CoinGecko onchain, network `solana`).
- **Solana JSON-RPC** (`lib/solana.ts`):
  - `getAccountInfo` tells a token mint (SPL Token or Token-2022) apart from a wallet, and reads the mint's authorities and Token-2022 extensions (transfer fee, permanent delegate, pausable, transfer hook). Solana is the source of truth for mint and freeze authority; CoinGecko's field is only a fallback when RPC is unreachable.
  - `getEpochInfo` decides which Token-2022 transfer fee is in force right now.
  - `getTokenAccountsByOwner` lists wallet tokens across both token programs when no API key is set.
- **Wallet connect:** "Use my wallet" asks an injected Solana wallet for the public key only. No signature, no transaction, and nothing leaves your device except the public address.

## Setup

Requirements: Node 20+.

```bash
npm install
cp .env.example .env.local     # then put your CoinGecko API key in .env.local
npm run dev                    # http://localhost:3000
npm test                       # rules engine + fixture tests
```

- **Without a key**, the app runs in keyless demo mode against the public GeckoTerminal API (same CoinGecko onchain data, lower rate limits). Largest-holder and wallet-balances data are skipped, and wallets are listed via Solana RPC.
- **Offline**, set `DATA_MODE=fixtures` to replay the recorded responses in `fixtures/`. To re-record keyless responses, run `DATA_MODE=record COINGECKO_API_KEY= npm run dev -- -p 3200`, then `npm run record-fixtures`.

| Env var | Default |
|---|---|
| `COINGECKO_API_KEY` | empty (keyless mode) |
| `COINGECKO_BASE_URL` | `https://pro-api.coingecko.com/api/v3` with a key, `https://api.geckoterminal.com/api/v2` without |
| `COINGECKO_API_KEY_HEADER` | `x-cg-pro-api-key` (use `x-cg-demo-api-key` with a Demo key) |
| `SOLANA_RPC_URL` | `https://api.mainnet-beta.solana.com` |
| `WALLET_ANALYZE_LIMIT` | 6 with a key, 3 keyless (full reports in wallet mode) |
| `SITE_URL` | used for share-card links (Vercel sets `VERCEL_URL`) |

### Deploy

The live site runs on **Netlify** (Next.js via OpenNext, see `netlify.toml`): connect the repo, add `COINGECKO_API_KEY` as an environment variable, and deploy. It also runs unchanged on Vercel (import the repo, add the same variable). Set `SITE_URL` to your public URL so share-card links point at your site.

## Project layout

```
app/page.tsx, components/Checker.tsx   UI (mobile-first, dark, EN/PT)
app/api/check|token|wallet|card        server routes (key stays server-side); card = 1200×630 share image
lib/rules.ts                           deterministic rules engine
lib/analyze.ts, lib/wallet.ts          fact gathering from CoinGecko onchain endpoints
lib/cg.ts, lib/config.ts               API client: configurable base URL/header, cache, rate gate, fixtures
lib/solana.ts                          Solana RPC helpers
lib/i18n.ts                            plain-language copy (EN / PT-BR)
tests/                                 unit + fixture tests (vitest)
```

## Safety

Educational tool, not financial advice. Verdicts come from simple public rules applied to onchain data, which can lag or change within minutes. The app never asks for a seed phrase or signature. Self-custody tip: keep your recovery phrase offline and never share it with anyone.

Built with AI coding assistance.
