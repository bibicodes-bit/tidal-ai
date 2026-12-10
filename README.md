# TIDAL — AI crypto market intelligence

TIDAL turns CoinGecko market, derivatives and onchain data into explained,
traceable intelligence for beginners and experienced traders. It detects
notable conditions (positioning divergences, funding extremes, liquidity
stress, risky token structures), explains them in plain language, and shows
exactly where every number came from.

> TIDAL is an analysis tool, not financial advice. It does not predict prices,
> execute trades or hold funds.

---

## 1. Features

| Area | Page | What it does |
|---|---|---|
| Overview | **Dashboard** `/` | Market cap, volume, dominance, Fear & Greed; majors; latest intelligence; trending coins; sector moves; recent investigations; first-run onboarding |
| | **Intelligence Feed** `/feed` | Every observation from the detection rules, filterable by module, severity and asset, with explanation, supporting metrics, sources and confidence |
| Intelligence | **Perp Intelligence** `/perps`, `/perps/[id]` | OI, funding, basis and volume per underlying and venue; Positioning Divergence Detector (price vs OI quadrants); data-quality caveats; snapshot history |
| | **Memecoin Radar** `/memecoins` | Trending and new pools, onchain signals, megafilter discovery; **token reports** with risk factors, holder concentration, liquidity, pools and security checks |
| | **Liquidity Intelligence** `/liquidity` | CEX ±2% order-book depth and spread; DEX pool stress monitor; pool comparison with estimated price impact |
| | **Market Research** `/research` | Coin reports (returns, volatility, drawdown, relative performance, competitors, derivatives); sector reports; multi-asset comparison |
| | **Founder Intelligence** `/founder` | Market position of a project versus chosen peers: category percentiles, liquidity, holder structure (onchain mode) |
| AI Assistant | **Ask TIDAL** `/ask` | Natural-language questions answered from tool calls over live data; every figure is checked against the retrieved data |
| | **Saved Reports** `/reports` | Reports saved from any module, with metrics, methodology and sources frozen at save time; Markdown/JSON export |
| Learning Centre | `/learn`, `/learn/trading`, `/learn/glossary` | 17 guides (definition, example, why it matters, interpretation, common mistakes, where to see it in TIDAL) and a 36-term glossary that powers the ⓘ tooltips |
| Account | **Connected Wallets** `/wallets` | Phantom/Solana connection, optional sign-in by signed message, read-only wallet intelligence |
| | **Watchlist** `/watchlist` | Watched items, custom monitoring rules, alert history |
| | **Settings** `/settings` | Experience level, explanations, default network; configuration status |

Global search (Ctrl/⌘ K) accepts coin names, sectors and token or pool
addresses. The bell icon shows alerts from your monitoring rules.

## 2. Getting started

Requirements: Node.js 20.9+ and a CoinGecko API key (a paid plan is needed for
onchain megafilter, holders, wallet and some derivatives data).

```bash
npm install
cp .env.example .env.local   # then set COINGECKO_API_KEY (and COINGECKO_API_PLAN)
npm run dev                  # http://localhost:3000
```

Production:

```bash
npm run build && npm start
```

## 3. Configuration

All variables are documented in [`.env.example`](.env.example). Everything is
server-side except `NEXT_PUBLIC_SOLANA_RPC_URL`.

| Variable | Required | Purpose |
|---|---|---|
| `COINGECKO_API_KEY` | **Yes** | CoinGecko key (sent as a header from the server only) |
| `COINGECKO_API_PLAN` | Yes for paid keys | `pro` or `demo` — must match the key |
| `ANTHROPIC_API_KEY` | No | Enables AI-written explanations in Ask TIDAL. Locally you can run `ant auth login` instead |
| `TIDAL_LLM_PROVIDER` / `TIDAL_LLM_MODEL` | No | `anthropic` or `none`; model defaults to `claude-opus-5-5` |
| `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` | No | Postgres persistence. Without them data is stored in `.data/tidal.json` |
| `TIDAL_SESSION_SECRET` | Recommended | ≥32 random chars for signing session cookies |
| `TIDAL_MONITOR_INTERVAL_SECONDS` | No | In-process polling of monitoring rules (min 60) |
| `CRON_SECRET` | No | Bearer token for `GET /api/cron/monitor` |
| `TIDAL_RULES_JSON` | No | Override detection thresholds |
| `TIDAL_ADMIN_WALLETS` | No | Wallets (comma-separated) that may see System status and detailed AI errors after wallet sign-in |
| `COINGECKO_MAX_CONCURRENCY` | No | Upstream concurrency cap (default 8) |

**Supabase:** in the SQL editor run, in order,
[`supabase/migrations/0001_init.sql`](supabase/migrations/0001_init.sql) and
[`supabase/migrations/0002_service_role_grants.sql`](supabase/migrations/0002_service_role_grants.sql),
then set the two variables. Newer Supabase projects do not grant table access
to API roles automatically; `0002` grants it to the server (service) role only.
The secret/service-role key is used only on the server. Every table has
row-level security enabled with no public policies, and the browser-facing keys
have no table privileges, so the browser cannot reach the tables directly.
If saving fails with "permission denied for table …", run `0002`.

**When something is missing, TIDAL says so.** Settings → System status lists
each item. It is **admin-only**: shown in local development and, in
production, to wallets listed in `TIDAL_ADMIN_WALLETS` after they sign in.
Regular users see only what affects them (whether AI answers are on and how
monitoring runs) and generic notices instead of setup or provider errors. Pages that need an unavailable credential show what is missing
rather than substituting mock data.

## 4. Architecture

```
Browser (React client components)
   │  fetch /api/*  (no secrets, no direct CoinGecko calls)
   ▼
Next.js route handlers  src/app/api/**        ← validation (Zod), session, errors
   ▼
Services               src/lib/services/*     ← orchestrate data per feature
   ├── CoinGecko client src/lib/coingecko/*   ← auth header, cache, retries, Zod schemas
   ├── Analytics        src/lib/analytics/*   ← deterministic calculations & detection rules
   ├── Agent            src/lib/agent/*       ← Ask TIDAL tools, router, LLM adapter, figure check
   └── Store            src/lib/store/*       ← Supabase or local JSON (same interface)
```

- **Next.js 16 (App Router, Cache Components)**, TypeScript, Tailwind CSS v4,
  Radix primitives (shadcn-style components in `src/components/ui`), Lucide
  icons, Recharts, Sonner, and the Solana Wallet Adapter.
- Pages are server components that wrap a client component in `<Suspense>`.
- Each API response includes `retrievedAt` and the sources used.

## 5. Data integrity and methodology

**Traceability.** Every metric is a `Metric` object
(`src/lib/provenance.ts`): value, unit, methodology, original upstream value,
period, and one or more sources (endpoint, asset id, network, address,
retrieval time). The ⓘ / source inspector on each tile shows this.

**Deterministic calculations.** Returns, volatility (annualised stdev of daily
log returns), max drawdown, HHI concentration, OI-weighted funding and basis,
price impact (constant-product estimate) and the like are pure functions in
`src/lib/analytics/` with unit tests. AI text never produces numbers. It can
only explain numbers that the tools returned.

**Detection rules** (`src/lib/analytics/rules.ts`) have explicit, configurable
thresholds. Each observation records the rule that fired and why.

**Severity vs confidence.**
- *Severity* is how far a condition exceeds its threshold.
- *Confidence* is the quality of the evidence behind it: completeness, number of
  venues, cross-venue agreement, freshness, and data-quality checks. Examples:
  OI larger than spot market cap, or a single venue holding most of the OI.
- Confidence is **not** a forecast.

**Things TIDAL deliberately does not claim**
- It does not read long/short positioning from open interest.
- It does not show liquidation levels or events, because no supported source
  provides them.
- It does not treat pool reserves as executable order-book depth.
- It does not call a token "safe" because checks passed. Unavailable checks are
  shown as unavailable.
- It does not report partnerships, users or revenue.

See [`docs/COINGECKO_ENDPOINTS.md`](docs/COINGECKO_ENDPOINTS.md) for which
endpoint powers each feature.

## 6. Ask TIDAL (AI assistant)

1. The question goes to the server (`POST /api/agent/ask`).
2. **With an LLM configured** (`src/lib/agent/anthropic.ts`): Claude chooses
   from 11 typed tools (market overview, coin research, derivatives, token
   report, liquidity, comparison, …). These run the same services as the pages.
   It then writes a structured JSON answer (headline, body, key points linked to
   metric keys, caveats, follow-ups). The adapter uses adaptive thinking,
   structured outputs and server-side model fallbacks.
3. **Fabrication guard** (`src/lib/agent/verify.ts`): every number in the
   answer is matched against the tool data, allowing for rounding and unit
   suffixes. Unmatched figures are flagged in the UI.
4. **Without an LLM** (or if the call fails), a deterministic intent router
   picks the tools and a template answer is built from the numbers only. The UI
   says it is in deterministic mode.

The system prompt forbids predictions, personal advice and figures that did
not come from tools. The answer's evidence chips open the same source inspector
as the rest of the app.

## 7. Wallets, watchlists and monitoring

- **Wallets are read-only and non-custodial.** TIDAL reads only the public
  address. It never asks for a seed phrase or private key, never stores keys and
  never requests a transaction. The optional sign-in signs a plain-text message
  with a server nonce (`signMessage` only). The server verifies the Ed25519
  signature and links your watchlist to `wallet:<address>`.
- Without a wallet, data belongs to an anonymous, HMAC-signed session cookie.
- **Monitoring is periodic polling, not real-time.** Rules are evaluated in three ways:
  - on demand with **Check rules now**,
  - every `TIDAL_MONITOR_INTERVAL_SECONDS` via `src/instrumentation.ts` (long-running servers),
  - or by a scheduler calling `GET /api/cron/monitor` with `Authorization: Bearer $CRON_SECRET`.
    [`vercel.json`](vercel.json) schedules it once a day on Vercel (the limit on the free Hobby plan; Pro allows more often).

  The UI shows the active mode. Each alert records its data source and retrieval time.

## Autonomous AI Analyst

An agent that works without being asked (`/analyst`, plus a card on the
dashboard). On a schedule (`TIDAL_ANALYST_INTERVAL_MINUTES`, default every 6
hours) it:

1. reviews what TIDAL's detection rules currently flag, ranked by severity and
   evidence quality;
2. **decides** which 1–3 situations most deserve a closer look;
3. **investigates** each with the same 11 data tools as Ask TIDAL, over several
   steps (budget: 10 tool calls);
4. writes a briefing (findings, evidence linked to sources, what to watch
   next). Every figure is checked against the data it retrieved.

The page shows a live view of the agent's steps while it runs, and each
briefing keeps its full trace: what it reviewed, its reasoning, every tool call
and token usage. Cost controls: prompt caching across steps, trimmed oversized
tool results, step and tool budgets. Admins can also start a run manually.
Without an AI credential it writes a clearly labelled automated digest of the
top detections instead. Deployed on Vercel, `vercel.json` schedules
`/api/cron/analyst` once a day (Hobby plan limit).

## Accounts and profiles

- **Sign-in options:** email + password (Supabase Auth, verified on the
  server), or a Solana wallet (signed message). Guests can use everything;
  signing in keeps data across devices. A guest's watchlist, rules, reports
  and history move into the account at sign-in.
- **Usernames are required** for every signed-in account and unique
  regardless of case (3–20 characters, letters/numbers/underscores, starting
  with a letter; some names are reserved). Uniqueness is enforced by a unique
  index, so simultaneous claims can't both succeed.
- **Profile pictures** are re-encoded to 256×256 WebP on the server, which
  strips all metadata (including phone GPS). Stored in the public Supabase
  bucket `avatars` (server-only writes) or `.data/avatars/` locally.
- **Passwords:** 8–72 characters mixing letters with a number or symbol;
  sign-in, sign-up and reset are rate-limited. Responses never reveal whether
  an email has an account.
- **Setup:** run `supabase/migrations/0003_profiles.sql`; in Supabase →
  Authentication → URL Configuration set the Site URL to `TIDAL_SITE_URL` and
  add `<site>/login` and `<site>/reset-password` to Redirect URLs. Supabase's
  built-in email sender only delivers to your project's team members and is
  heavily rate-limited — configure custom SMTP (Authentication → SMTP
  Settings) before real users sign up.

## 8. Testing and quality

```bash
npm test             # unit tests: analytics, confidence, CoinGecko client, agent guard/router, monitor
npm run test:live    # integration tests against the real CoinGecko API (uses .env.local)
npx tsc --noEmit     # type check
npx eslint src tests # lint
npm run build        # production build
```

Security notes:
- API keys are read only on the server. Client bundles were checked to contain
  no key values.
- `.env*` files are git-ignored, except `.env.example`.
- Request bodies and parameters are validated with Zod. Network names, sort
  orders and filters for onchain endpoints are whitelisted.
- The cron endpoint uses constant-time secret comparison.

## Data attribution

Market data provided by [CoinGecko](https://www.coingecko.com/en/api).
