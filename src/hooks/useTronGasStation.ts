import {
  ChainId,
  convertQuoteToRoute,
  executeRoute,
  getQuote,
  getRoutes,
  getToken,
  getTokenBalances,
  type Route,
  type Token,
} from '@lifi/sdk'
import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { familyOf, isNativeToken, TRX_NATIVE, USDT_TRON } from '../lib/chains'
import { parseAmount, toNumber } from '../lib/format'
import { queryClient } from '../lib/queryClient'
import { sdk } from '../lib/sdk'
import { activeTronWallet } from '../lib/tron'
import {
  assessTronGas,
  energyForTransfer,
  fetchTronResources,
  friendlyTronTopUpError,
  quoteEnergyRental,
  createTrxPayment,
  submitEnergyRental,
  trxToTopUp,
  type EnergyQuote,
  type TronGasNeed,
  type TronResources,
} from '../lib/tronGas'
import { useSwap } from '../state/swap'
import { useWallets } from './useWallets'
import type { useTransfer } from './useTransfer'

type Transfer = ReturnType<typeof useTransfer>

export type GasActionStatus = 'idle' | 'running' | 'done' | 'failed'

export function useTronResources(address: string | undefined) {
  return useQuery({
    queryKey: ['tron-resources', address],
    enabled: Boolean(address),
    staleTime: 15_000,
    refetchInterval: 30_000,
    queryFn: () => fetchTronResources(address as string),
  })
}

function sameTron(a?: string, b?: string) {
  return Boolean(a && b && a === b)
}

async function quoteTrxViaGetQuote(address: string, source: Token, fromAmount: bigint): Promise<Route | undefined> {
  try {
    const step = await getQuote(sdk, {
      fromChain: ChainId.TRN,
      fromToken: source.address,
      fromAddress: address,
      toChain: ChainId.TRN,
      toToken: TRX_NATIVE,
      toAddress: address,
      fromAmount: fromAmount.toString(),
    })
    return convertQuoteToRoute(step)
  } catch {
    return undefined
  }
}

async function quoteTrxViaGetRoutes(address: string, source: Token, fromAmount: bigint): Promise<Route | undefined> {
  try {
    const response = await getRoutes(sdk, {
      fromChainId: ChainId.TRN,
      fromTokenAddress: source.address,
      fromAmount: fromAmount.toString(),
      fromAddress: address,
      toChainId: ChainId.TRN,
      toTokenAddress: TRX_NATIVE,
      toAddress: address,
      options: { order: 'RECOMMENDED', slippage: 0.01 },
    })
    return response.routes[0]
  } catch {
    return undefined
  }
}

/**
 * Primary: priced fromAmount quote.
 * Fallback 1: ladder of round token amounts (SunSwap often misses odd sizes).
 * Fallback 2: LI.FI getRoutes for the preferred / full-balance amount.
 */
async function quoteTrxTopUpWithFallbacks(input: {
  address: string
  source: Token
  balance: bigint
  preferredAmount?: bigint
}): Promise<Route> {
  const { address, source, balance, preferredAmount } = input

  if (preferredAmount && preferredAmount > 0n) {
    const primary = await quoteTrxViaGetQuote(address, source, preferredAmount)
    if (primary) return primary
  }

  // Fallback 1 — round human amounts that SunSwap usually prices.
  const ladderUnits = [1, 2, 3, 5, 8, 10, 15, 20, 25, 50]
  const seen = new Set<string>()
  for (const units of ladderUnits) {
    const raw = parseAmount(String(units), source.decimals)
    if (!raw || raw > balance) continue
    const key = raw.toString()
    if (seen.has(key)) continue
    seen.add(key)
    const route = await quoteTrxViaGetQuote(address, source, raw)
    if (route) return route
  }
  if (balance > 0n && !seen.has(balance.toString())) {
    const route = await quoteTrxViaGetQuote(address, source, balance)
    if (route) return route
  }

  // Fallback 2 — full route search (different aggregator path than /quote).
  const routeAmounts = [preferredAmount, balance].filter((value): value is bigint => Boolean(value && value > 0n))
  for (const amount of routeAmounts) {
    const route = await quoteTrxViaGetRoutes(address, source, amount)
    if (route) return route
  }

  throw new Error('No TRX top-up route is available right now. Try again shortly, or send TRX to this wallet.')
}

export function useTronGasStation(transfer: Transfer) {
  const wallets = useWallets()
  const from = transfer.from
  const to = transfer.to
  const tronRefuel = useSwap((s) => s.tronRefuel)
  const setTronRefuel = useSwap((s) => s.setTronRefuel)
  const [action, setAction] = useState<GasActionStatus>('idle')
  const [error, setError] = useState<string>()

  const fromIsTron = from ? familyOf(from.chainId) === 'TVM' : false
  const toIsTron = to ? familyOf(to.chainId) === 'TVM' : false
  const involved = fromIsTron || toIsTron
  const address = wallets.TVM.address
  const resources = useTronResources(involved ? address : undefined)

  // Until we know the recipient is this wallet, budget for a new token slot (safer than a false “sufficient”).
  const knownSelfSend = Boolean(fromIsTron && transfer.recipient && address && sameTron(transfer.recipient, address))
  const crossChain = Boolean(from && to && from.chainId !== to.chainId)
  const energyNeeded =
    fromIsTron && from && !isNativeToken(from) ? energyForTransfer(!knownSelfSend, crossChain) : 0
  const need = useMemo<TronGasNeed | undefined>(() => {
    if (!resources.data || !energyNeeded) return undefined
    return assessTronGas(resources.data, energyNeeded)
  }, [resources.data, energyNeeded])

  const rental = useQuery({
    queryKey: ['tron-energy-quote', address, energyNeeded, need?.energyDeficit],
    enabled: Boolean(address && need && need.energyDeficit > 0),
    staleTime: 30_000,
    retry: 1,
    queryFn: () => quoteEnergyRental(address as string, Math.max(need!.energyDeficit, energyNeeded)),
  })

  const sourceToken = useQuery({
    queryKey: ['tron-gas-source', address, from?.address],
    enabled: Boolean(address && ((need && need.energyDeficit > 0) || (toIsTron && !fromIsTron))),
    staleTime: 60_000,
    queryFn: async () => {
      const usdt = await getToken(sdk, ChainId.TRN, USDT_TRON)
      const tokens: Token[] = [usdt]
      if (from && fromIsTron && !isNativeToken(from) && from.address !== USDT_TRON) tokens.push(from)
      const balances = await getTokenBalances(sdk, address as string, tokens)
      const withBal = tokens.map((token, i) => ({ token, amount: balances[i]?.amount ?? 0n }))
      // Prefer a funded token; otherwise keep USDT so the UI can say “need USDT”.
      return withBal.find((row) => row.amount > 0n) ?? withBal[0]
    },
  })

  const trxWanted = resources.data && need ? trxToTopUp(resources.data, need, rental.data) : 0
  const topUpQuote = useQuery({
    queryKey: ['tron-topup', address, sourceToken.data?.token.address, sourceToken.data?.amount?.toString(), trxWanted],
    enabled: Boolean(address && sourceToken.data && (sourceToken.data.amount ?? 0n) > 0n && trxWanted >= 1),
    staleTime: 20_000,
    retry: 1,
    queryFn: async () => {
      const source = sourceToken.data!.token
      const balance = sourceToken.data!.amount
      if (balance <= 0n) throw new Error('Need USDT on Tron to top up TRX.')

      const trx = await getToken(sdk, ChainId.TRN, TRX_NATIVE)
      const sourcePrice = Number(source.priceUSD ?? 0)
      const trxPrice = Number(trx.priceUSD ?? 0)
      const priced =
        sourcePrice > 0 && trxPrice > 0
          ? parseAmount(
              (((trxWanted * trxPrice) / sourcePrice) * 1.05).toFixed(Math.min(8, source.decimals)),
              source.decimals,
            )
          : undefined

      const route = await quoteTrxTopUpWithFallbacks({
        address: address as string,
        source,
        balance,
        preferredAmount: priced && priced > 0n ? (priced > balance ? balance : priced) : undefined,
      })
      return { route, source }
    },
  })

  const destNeedsTrx = Boolean(toIsTron && !fromIsTron && resources.data && resources.data.trx < 5)
  const relevant = involved && (Boolean(address) || fromIsTron || toIsTron)
  const low = Boolean((need && need.energyDeficit > 0) || destNeedsTrx)

  const topUp = async () => {
    const quoted = topUpQuote.data
    if (!quoted) throw new Error('Top-up quote is not ready.')
    setAction('running')
    setError(undefined)
    try {
      await executeRoute(sdk, quoted.route, {
        acceptExchangeRateUpdateHook: async ({ oldToAmount, newToAmount }) => {
          try {
            return BigInt(newToAmount) * 100n >= BigInt(oldToAmount) * 95n
          } catch {
            return false
          }
        },
      })
      setAction('done')
      await queryClient.invalidateQueries({ queryKey: ['tron-resources'] })
      await queryClient.invalidateQueries({ queryKey: ['balances'] })
    } catch (err) {
      setAction('failed')
      setError(friendlyTronTopUpError(err))
      throw err
    }
  }

  const rent = async () => {
    const quote = rental.data
    const wallet = activeTronWallet.current
    if (!quote || !address) throw new Error('Energy quote is not ready.')
    if (!wallet?.address) throw new Error('Connect a Tron wallet first')
    setAction('running')
    setError(undefined)
    try {
      const unsigned = await createTrxPayment(address, quote.estimateSun)
      const signed = await wallet.signTransaction(unsigned)
      await submitEnergyRental({ receiver: address, quote, signedTx: signed })
      setAction('done')
      await queryClient.invalidateQueries({ queryKey: ['tron-resources'] })
    } catch (err) {
      setAction('failed')
      setError(friendlyTronTopUpError(err))
      throw err
    }
  }

  return {
    involved: relevant,
    fromIsTron,
    toIsTron,
    connected: Boolean(address),
    address,
    resources: resources.data as TronResources | undefined,
    loading: resources.isLoading,
    need,
    energyNeeded,
    rental: rental.data as EnergyQuote | undefined,
    rentalError: rental.error as Error | null,
    trxWanted,
    topUpRoute: topUpQuote.data?.route,
    topUpSource: topUpQuote.data?.source ?? sourceToken.data?.token,
    topUpPay: topUpQuote.data
      ? toNumber(topUpQuote.data.route.fromAmount, topUpQuote.data.route.fromToken.decimals)
      : undefined,
    topUpOut: topUpQuote.data
      ? toNumber(topUpQuote.data.route.toAmount, topUpQuote.data.route.toToken.decimals)
      : undefined,
    topUpLoading: sourceToken.isFetching || topUpQuote.isFetching,
    topUpError: topUpQuote.error
      ? friendlyTronTopUpError(topUpQuote.error)
      : sourceToken.data && (sourceToken.data.amount ?? 0n) <= 0n && trxWanted >= 1
        ? 'Need USDT on Tron to top up TRX.'
        : undefined,
    destNeedsTrx,
    tronRefuel,
    setTronRefuel,
    action,
    error,
    blocked: Boolean(fromIsTron && need?.blocked),
    topUp,
    rent,
    canRent: Boolean(rental.data && resources.data && resources.data.trx + 0.0001 >= rental.data.estimateTrx),
    canTopUp: Boolean(topUpQuote.data),
    low,
  }
}

export function destRefuelAmount(from: Token | undefined) {
  const price = Number(from?.priceUSD ?? 0)
  if (!from || !(price > 0)) return undefined
  const tokens = 6 / price
  return parseAmount(tokens.toFixed(Math.min(8, from.decimals)), from.decimals)?.toString()
}
