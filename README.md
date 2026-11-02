# Current — swap & bridge

Static dApp (no backend) with a custom UI on the [LI.FI SDK](https://docs.li.fi/sdk/overview). Chains: **Ethereum**, **Base**, **Arbitrum**, **Solana**, **Bitcoin**, **Tron**, plus Optimism, Polygon, BNB and Avalanche.

Wallets: EVM via wagmi, Solana via Phantom/Solflare, Bitcoin via bigmi, Tron via TronLink / MetaMask / OKX / Trust. Quotes work before any wallet is connected; a wallet is only needed to sign.

## Quick start

```bash
npm install
cp .env.example .env
# paste VITE_LIFI_API_KEY from https://portal.li.fi/
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Go live

Vite bakes `VITE_*` values into the JS at **build** time. Set them on the host, then build.

1. In [portal.li.fi](https://portal.li.fi/) create an integrator named `current` (or match `VITE_LIFI_INTEGRATOR`).
2. Create an API key and **restrict it to the live domain** (and `localhost` if you still need local quotes).
3. If the key in this repo was ever committed or shared, **rotate it** in the portal.
4. Optional: set `VITE_INTEGRATOR_FEE` (e.g. `0.003`) and a fee wallet in the portal. The ticket shows this as “Current fee”.
5. Optional: paid RPCs (`VITE_RPC_ETH`, `_BASE`, `_ARB`, `_SOL`, `_BTC`, `_TRON`) and `VITE_ANALYTICS_URL`.
6. Deploy `npm run build` → `dist/` to **Vercel**, **Cloudflare Pages**, or **Netlify**.

### Vercel (fastest)

```bash
npx vercel
```

Set env vars in the project, then redeploy so they are baked in. `vercel.json` already sends frame-busting headers.

### Cloudflare Pages

Connect the repo, build command `npm run build`, output `dist`. `public/_headers` is copied into `dist/`.

### Netlify

`netlify.toml` sets the build and the same headers.

After deploy, confirm:

- [ ] Quotes return on the live domain (key allowlist matches)
- [ ] Connect + a same-chain swap signs
- [ ] A cross-chain route shows Resume if you refresh mid-bridge
- [ ] Risks / Terms / Privacy open from the footer
- [ ] Activity stores a receipt after a completed transfer

## Scripts

| Command           | Description                |
|-------------------|----------------------------|
| `npm run dev`     | Local dev server           |
| `npm run build`   | Production build           |
| `npm run preview` | Preview the production build |
| `npm run lint`    | Lint                       |

## What this build does not do

- It does not custody funds or recover a bad recipient.
- It does not persist an in-flight SDK loop across devices — only this browser, so you can Resume after a refresh.
- The LI.FI API key is public in the client. Domain restriction in the portal is the access control.
