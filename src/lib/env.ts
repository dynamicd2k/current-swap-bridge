const read = (value?: string) => value?.trim() || undefined

const feeRaw = read(import.meta.env.VITE_INTEGRATOR_FEE)
const fee = feeRaw ? Number(feeRaw) : undefined

const integratorFee = fee && fee > 0 && fee < 1 ? fee : undefined

/** LI.FI `/options/integrator` — alphanumeric plus - _ . and at most 23 characters. */
const INTEGRATOR_RE = /^[A-Za-z0-9._-]{1,23}$/
const integratorRaw = read(import.meta.env.VITE_LIFI_INTEGRATOR) ?? 'current'
const integratorError = INTEGRATOR_RE.test(integratorRaw)
  ? undefined
  : `Integrator “${integratorRaw}” is invalid. LI.FI allows 1–23 characters: letters, numbers, “-”, “_”, and “.”.`

export const env = {
  integrator: integratorRaw,
  integratorError,
  apiKey: read(import.meta.env.VITE_LIFI_API_KEY),
  fee: integratorFee,
  feeLabel: integratorFee
    ? `${(integratorFee * 100).toLocaleString('en-US', { maximumFractionDigits: 2 })}%`
    : undefined,
  analyticsUrl: read(import.meta.env.VITE_ANALYTICS_URL),
  rpc: {
    eth: read(import.meta.env.VITE_RPC_ETH),
    base: read(import.meta.env.VITE_RPC_BASE),
    arb: read(import.meta.env.VITE_RPC_ARB),
    sol: read(import.meta.env.VITE_RPC_SOL),
    btc: read(import.meta.env.VITE_RPC_BTC),
    tron: read(import.meta.env.VITE_RPC_TRON) ?? 'https://api.trongrid.io',
  },
} as const
