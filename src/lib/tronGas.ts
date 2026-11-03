import type { Transaction } from '@tronweb3/tronwallet-abstract-adapter'
import { env } from './env'

/** One TRC-20 USDT transfer when the recipient already holds USDT. */
export const ENERGY_USDT_EXISTING = 65_000
/** First USDT transfer to an address (extra Energy to open the token slot). */
export const ENERGY_USDT_NEW = 131_000
/** Approve step before a bridge/swap hop on Tron. */
export const ENERGY_TRC20_APPROVE = 100_000
export const BANDWIDTH_TRC20 = 345
/** One hour is enough to sign and land a swap; cheaper than a 3-day rental. */
export const RENT_DURATION_SEC = 3_600
const SUN = 1_000_000
const FALLBACK_ENERGY_SUN = 420
const TRONSAVE_FUND = 'TWZEhq5JuUVvGtutNgnRBATbF8BnHGyn4S'
const TRONSAVE = 'https://api.tronsave.io'
const TRON_RPC = env.rpc.tron ?? 'https://api.trongrid.io'

export interface TronResources {
  address: string
  energy: number
  energyLimit: number
  bandwidth: number
  trx: number
  trxSun: number
  energyPriceSun: number
}

export interface TronGasNeed {
  energyNeeded: number
  energyDeficit: number
  burnTrx: number
  /** True when the wallet cannot cover Energy by burning TRX either. */
  blocked: boolean
  /** True when a send would work but would burn a lot of TRX. */
  wasteful: boolean
}

export interface EnergyQuote {
  energy: number
  durationSec: number
  unitPrice: number
  estimateTrx: number
  estimateSun: number
  available: number
}

/** Conservative Energy budget for a TRC-20 send. Cross-chain routes usually need an approve too. */
export function energyForTransfer(newRecipient: boolean, crossChain = false) {
  const send = newRecipient ? ENERGY_USDT_NEW : ENERGY_USDT_EXISTING
  return crossChain ? send + ENERGY_TRC20_APPROVE : send
}

export function fmtEnergy(value: number) {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(value >= 10_000_000 ? 0 : 1)}M`
  if (value >= 1_000) return `${Math.round(value / 1_000)}k`
  return String(Math.round(value))
}

export function isTronGasError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error ?? '')
  return /OUT_OF_ENERGY|OUT_OF_BANDWIDTH|bandwidth|energy|insufficient (trx|fee)|not enough.*trx|account resource insufficient/i.test(
    message,
  )
}

function tronUrl(path: string) {
  return `${TRON_RPC.replace(/\/$/, '')}${path}`
}

async function tronPost<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(tronUrl(path), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`Tron RPC ${path} failed (${res.status})`)
  return res.json() as Promise<T>
}

interface AccountResource {
  EnergyLimit?: number
  EnergyUsed?: number
  NetLimit?: number
  NetUsed?: number
  freeNetLimit?: number
  freeNetUsed?: number
}

interface Account {
  balance?: number
}

interface EnergyPrices {
  prices?: string
}

function latestEnergyPrice(prices?: string) {
  if (!prices) return FALLBACK_ENERGY_SUN
  const last = prices.split(',').at(-1)
  const sun = Number(last?.split(':')[1])
  return Number.isFinite(sun) && sun > 0 ? sun : FALLBACK_ENERGY_SUN
}

export async function fetchTronResources(address: string): Promise<TronResources> {
  const [resource, account, prices] = await Promise.all([
    tronPost<AccountResource>('/wallet/getaccountresource', { address, visible: true }),
    tronPost<Account>('/wallet/getaccount', { address, visible: true }),
    fetch(tronUrl('/wallet/getenergyprices'))
      .then((res) => (res.ok ? (res.json() as Promise<EnergyPrices>) : { prices: '' }))
      .catch(() => ({ prices: '' })),
  ])

  const energyLimit = resource.EnergyLimit ?? 0
  const energy = Math.max(0, energyLimit - (resource.EnergyUsed ?? 0))
  const bandwidth = Math.max(
    0,
    (resource.freeNetLimit ?? 0) - (resource.freeNetUsed ?? 0) + (resource.NetLimit ?? 0) - (resource.NetUsed ?? 0),
  )
  const trxSun = account.balance ?? 0

  return {
    address,
    energy,
    energyLimit,
    bandwidth,
    trxSun,
    trx: trxSun / SUN,
    energyPriceSun: latestEnergyPrice(prices.prices),
  }
}

export function assessTronGas(resources: TronResources, energyNeeded: number): TronGasNeed {
  const energyDeficit = Math.max(0, energyNeeded - resources.energy)
  const burnTrx = (energyDeficit * resources.energyPriceSun) / SUN
  const canBurn = resources.trx + 0.000001 >= burnTrx + 0.3
  const blocked = energyDeficit > 0 && !canBurn
  const wasteful = energyDeficit > 0 && canBurn && burnTrx >= 2
  return { energyNeeded, energyDeficit, burnTrx, blocked, wasteful }
}

export function trxToTopUp(resources: TronResources, need: TronGasNeed, rental?: EnergyQuote) {
  const target = rental ? rental.estimateTrx + 1.5 : need.burnTrx + 2
  return Math.max(0, Math.ceil((target - resources.trx) * 10) / 10)
}

/** Strip LI.FI SDK noise so the Gas Station never shows raw HTTPError dumps. */
export function friendlyTronTopUpError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error ?? '')
  if (/no available quotes|no.?possible.?route|notfounderror|status code 404/i.test(message)) {
    return 'No TRX top-up route is available right now. Try again shortly, or send TRX to this wallet.'
  }
  if (/reject|denied|cancel/i.test(message)) return 'You rejected the request in your wallet.'
  if (/insufficient|balance/i.test(message)) return 'Not enough balance on Tron to top up TRX.'
  const cleaned = message
    .replace(/\s*LI\.FI SDK version:.*$/i, '')
    .replace(/\[(?:HTTPError|NotFoundError|ValidationError|BaseError)\]\s*/gi, '')
    .replace(/Request failed with status code \d+\.?\s*/gi, '')
    .trim()
  if (!cleaned || cleaned.length > 160) {
    return 'TRX top-up is unavailable right now. Try again shortly, or send TRX to this wallet.'
  }
  return cleaned
}

interface TronSaveEstimate {
  error?: boolean
  message?: string
  data?: {
    unitPrice?: number
    estimateTrx?: number
    availableResource?: number
    durationSec?: number
  }
}

interface TronSaveOrder {
  error?: boolean
  message?: string
  data?: { orderId?: string }
}

export async function quoteEnergyRental(receiver: string, energy: number): Promise<EnergyQuote> {
  const res = await fetch(`${TRONSAVE}/v2/estimate-buy-resource`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      resourceType: 'ENERGY',
      receiver,
      requester: receiver,
      resourceAmount: energy,
      durationSec: RENT_DURATION_SEC,
      unitPrice: 'MEDIUM',
      options: { allowPartialFill: true },
    }),
  })
  if (!res.ok) throw new Error(`Energy quote failed (${res.status})`)
  const body = (await res.json()) as TronSaveEstimate
  if (body.error || body.data?.estimateTrx == null) {
    throw new Error(body.message || 'Energy rental is unavailable right now.')
  }
  return {
    energy,
    durationSec: body.data.durationSec ?? RENT_DURATION_SEC,
    unitPrice: body.data.unitPrice ?? 0,
    estimateSun: body.data.estimateTrx,
    estimateTrx: body.data.estimateTrx / SUN,
    available: body.data.availableResource ?? energy,
  }
}

export async function createTrxPayment(from: string, sun: number): Promise<Transaction> {
  const tx = await tronPost<Transaction & { Error?: string; result?: { message?: string } }>(
    '/wallet/createtransaction',
    {
      owner_address: from,
      to_address: TRONSAVE_FUND,
      amount: sun,
      visible: true,
    },
  )
  if (tx.Error || tx.result?.message) {
    throw new Error(tx.Error || tx.result?.message || 'Could not build the Energy payment.')
  }
  return tx
}

export async function submitEnergyRental(input: {
  receiver: string
  quote: EnergyQuote
  signedTx: object
}) {
  const res = await fetch(`${TRONSAVE}/v2/buy-resource`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      resourceType: 'ENERGY',
      receiver: input.receiver,
      resourceAmount: input.quote.energy,
      durationSec: input.quote.durationSec,
      unitPrice: input.quote.unitPrice,
      signedTx: input.signedTx,
      options: {
        allowPartialFill: true,
        onlyCreateWhenFulfilled: true,
        preventDuplicateIncompleteOrders: true,
      },
    }),
  })
  if (!res.ok) throw new Error(`Energy rental failed (${res.status})`)
  const body = (await res.json()) as TronSaveOrder
  if (body.error || !body.data?.orderId) {
    throw new Error(body.message || 'Energy rental was not filled.')
  }
  return body.data.orderId
}
