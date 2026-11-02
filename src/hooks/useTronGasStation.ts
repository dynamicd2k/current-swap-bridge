import {
  ChainId,
  convertQuoteToRoute,
  executeRoute,
  getQuote,
  getToken,
  getTokenBalances,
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

  const newRecipient = Boolean(
    fromIsTron &&
      transfer.recipient &&
      address &&
      !sameTron(transfer.recipient, address),
  )
  const energyNeeded = fromIsTron && from && !isNativeToken(from) ? energyForTransfer(newRecipient) : 0
  const need = useMemo<TronGasNeed | undefined>(() => {
    if (!resources.data || !energyNeeded) return undefined
    return assessTronGas(resources.data, energyNeeded)
  }, [resources.data, energyNeeded])

  const rental = useQuery({
    queryKey: ['tron-energy-quote', address, energyNeeded, need?.energyDeficit],
    enabled: Boolean(address && need && (need.blocked || need.wasteful) && need.energyDeficit > 0),
    staleTime: 30_000,
    retry: 1,
    queryFn: () => quoteEnergyRental(address as string, Math.max(need!.energyDeficit, energyNeeded)),
  })

  const sourceToken = useQuery({
    queryKey: ['tron-gas-source', address, from?.address],
    enabled: Boolean(address && (need?.blocked || need?.wasteful || (toIsTron && !fromIsTron))),
    staleTime: 60_000,
    queryFn: async () => {
      const usdt = await getToken(sdk, ChainId.TRN, USDT_TRON)
      const tokens: Token[] = [usdt]
      if (from && fromIsTron && !isNativeToken(from) && from.address !== USDT_TRON) tokens.push(from)
      const balances = await getTokenBalances(sdk, address as string, tokens)
      const withBal = tokens.map((token, i) => ({ token, amount: balances[i]?.amount ?? 0n }))
      const funded = withBal.find((row) => row.amount > 0n)
      return funded ?? withBal[0]
    },
  })

  const trxWanted = resources.data && need ? trxToTopUp(resources.data, need, rental.data) : 0
  const topUpQuote = useQuery({
    queryKey: ['tron-topup', address, sourceToken.data?.token.address, trxWanted],
    enabled: Boolean(address && sourceToken.data && trxWanted >= 1),
    staleTime: 20_000,
    retry: 1,
    queryFn: async () => {
      const source = sourceToken.data!.token
      const step = await getQuote(sdk, {
        fromChain: ChainId.TRN,
        fromToken: source.address,
        fromAddress: address as string,
        toChain: ChainId.TRN,
        toToken: TRX_NATIVE,
        toAddress: address as string,
        toAmount: String(Math.round(trxWanted * 1_000_000)),
      })
      return { route: convertQuoteToRoute(step), source }
    },
  })

  const destNeedsTrx = Boolean(toIsTron && !fromIsTron && resources.data && resources.data.trx < 5)
  const relevant = involved && (Boolean(address) || fromIsTron || toIsTron)
  const low = Boolean(need?.blocked || need?.wasteful || destNeedsTrx)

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
      setError(err instanceof Error ? err.message : 'Top-up failed.')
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
      setError(err instanceof Error ? err.message : 'Energy rental failed.')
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
