# Current — swap & bridge

Non-custodial dApp (no backend) with a custom UI on the [LI.FI SDK](https://docs.li.fi/sdk/overview). One composer for **Ethereum**, **Base**, **Arbitrum**, **Optimism**, **Polygon**, **BNB**, **Avalanche**, **Solana**, **Bitcoin** and **Tron**.

Wallets: EVM via wagmi, Solana via Phantom/Solflare, Bitcoin via bigmi, Tron via TronLink / MetaMask / OKX / Trust. Quotes work before any wallet is connected; a wallet is only needed to sign.

**Why Current is not “another aggregator”**

- Tron is a first-class family, with a **gas station in the swap flow** (Energy / Bandwidth / TRX, rental on the go).
- Four families in one quote — EVM, Solana, Bitcoin, Tron — instead of an EVM-only router with a Tron footnote.
- **Coming soon (not live):** cash-out to **USD**, **AED** and **INR** (bank payout); more markets. Labelled as coming soon in the UI and not an offer.

Terms and conditions apply to every quote, swap, bridge and Tron gas action. See `#/terms`, `#/risks` and `#/privacy`.

## Quick start

```bash
npm install
cp .env.example .env
# paste VITE_LIFI_API_KEY from https://portal.li.fi/
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Go live on Vercel

Vite bakes `VITE_*` values into the JS at **build** time. Set them on Vercel, then deploy.

1. In [portal.li.fi](https://portal.li.fi/) create an integrator named `current` (or match `VITE_LIFI_INTEGRATOR`).
2. Create an API key and **restrict it to the live domain** (and `localhost` if you still need local quotes).
3. If the key in this repo was ever committed or shared, **rotate it** in the portal.
4. Optional: set `VITE_INTEGRATOR_FEE` (e.g. `0.003`) and a fee wallet in the portal. The ticket shows this as “Current fee”.
5. Optional: paid RPCs (`VITE_RPC_ETH`, `_BASE`, `_ARB`, `_SOL`, `_BTC`, `_TRON`) and `VITE_ANALYTICS_URL`.
6. Set `VITE_APP_URL` to the production origin, no trailing slash (Open Graph tags).

```bash
npx vercel --prod
```

Or connect the Git repo in the Vercel dashboard. `vercel.json` already sets the Vite build, SPA fallback, cache and frame-busting headers. `.npmrc` pins `legacy-peer-deps` so the wallet stack installs cleanly. Node 20+.

### Vercel env (Project → Settings → Environment Variables)

| Variable | Required | Notes |
|----------|----------|--------|
| `VITE_LIFI_API_KEY` | Yes | Restrict to your Vercel domain in portal.li.fi |
| `VITE_LIFI_INTEGRATOR` | Yes | Default `current`. Max 23 characters (`a-z`, `0-9`, `-`, `_`, `.`) |
| `VITE_APP_URL` | Yes for OG | `https://your-app.vercel.app` — no trailing slash |
| `VITE_INTEGRATOR_FEE` | No | e.g. `0.003` |
| `VITE_RPC_*` / `VITE_ANALYTICS_URL` | No | Optional |

Redeploy after changing env — Vite bakes these at build time.

**MetaMask “Continue at your own risk” on `*.vercel.app`:** MetaMask’s dApp scanner often flags new Vercel preview/production subdomains (false positive for many legitimate DeFi demos). The app no longer auto-reconnects wallets on load, so the warning should only appear when you tap Connect. Prefer a custom domain for demos; if needed, file a [blocklist removal](https://github.com/MetaMask/eth-phishing-detect/issues) after the site is stable.

After deploy, confirm:

- [ ] Landing opens the Why Current banner by default
- [ ] Terms strip reads **Terms and Conditions Apply** / **USD / AED / INR cash-out coming soon**
- [ ] Quotes return on the live domain (key allowlist matches)
- [ ] Connect + a same-chain swap signs
- [ ] A Tron pair surfaces the gas station
- [ ] Route list scrolls when many quotes are returned
- [ ] A cross-chain route shows Resume if you refresh mid-bridge
- [ ] Risks / Terms / Privacy open from the footer
- [ ] Activity stores a receipt after a completed transfer
- [ ] Coming-soon fiat chips are not presented as selectable live routes

### Cloudflare Pages / Netlify

Connect the repo, build command `npm run build`, output `dist`. `public/_headers` and `netlify.toml` send the same security headers.

## Scripts

| Command           | Description                  |
|-------------------|------------------------------|
| `npm run dev`     | Local dev server             |
| `npm run build`   | Production build             |
| `npm run preview` | Preview the production build |
| `npm run lint`    | Lint                         |

## What this build does not do

- It does not custody funds or recover a bad recipient.
- It does not convert to USD, AED or INR or pay out to a bank account.
- It does not persist an in-flight SDK loop across devices — only this browser, so you can Resume after a refresh.
- The LI.FI API key is public in the client. Domain restriction in the portal is the access control.
