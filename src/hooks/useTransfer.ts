import { getRoutes, type Route } from '@lifi/sdk'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useRef } from 'react'
import {
  FAMILY_LABEL,
  familyOf,
  isValidAddress,
  type Family,
} from '../lib/chains'
import { track } from '../lib/analytics'
import { env } from '../lib/env'
import { parseAmount } from '../lib/format'
import { routeKey, routeMetrics } from '../lib/routes'
import { sdk } from '../lib/sdk'
import { useExecution } from '../state/execution'
import { useSwap } from '../state/swap'
import { useDebounced } from './useDebounced'
import { tokenKey, useTokenBalances } from './useTokens'
import { useWallets } from './useWallets'

export type CtaKind =
  | 'pick'
  | 'amount'
  | 'loading'
  | 'error'
  | 'noroute'
  | 'connect'
  | 'insufficient'
  | 'recipient'
  | 'refreshing'
  | 'ready'

export interface Cta {
  kind: CtaKind
  label: string
  family?: Family
}

/** EVM addresses are case-insensitive; Solana/Tron Base58 is case-sensitive. */
const sameAddress = (family: Family | undefined, a?: string, b?: string) => {
  const left = a ?? ''
  const right = b ?? ''
  if (!left || !right) return left === right
  return family === 'EVM' ? left.toLowerCase() === right.toLowerCase() : left === right
}

/** Everything the UI needs about the transfer being composed: quotes, wallets, validation, and the next action. */
export function useTransfer() {
  const { from, to, amount, customRecipient, slippage, sort, selectedKey } = useSwap()
  const setSelectedKey = useSwap((s) => s.setSelectedKey)
  const execStatus = useExecution((s) => s.status)
  const wallets = useWallets()

  const fromFamily = from ? familyOf(from.chainId) : undefined
  const toFamily = to ? familyOf(to.chainId) : undefined

  const sender = fromFamily ? wallets[fromFamily].address : undefined
  const walletRecipient = toFamily ? wallets[toFamily].address : undefined
  const recipient = customRecipient.trim() || walletRecipient
  const recipientValid = !!recipient && !!toFamily && isValidAddress(toFamily, recipient)
  const usingCustomRecipient = customRecipient.trim().length > 0

  const amountRaw = from ? parseAmount(amount, from.decimals) : undefined
  const amountKey = amountRaw?.toString()
  const debouncedAmountKey = useDebounced(amountKey, 450)
  const pending = amountKey !== debouncedAmountKey

  const lastQuote = useRef<string | undefined>(undefined)
  useEffect(() => {
    if (!from || !to || !debouncedAmountKey) return
    const key = `${from.chainId}:${from.address}:${to.chainId}:${to.address}:${debouncedAmountKey}:${slippage}`
    if (lastQuote.current === key) return
    lastQuote.current = key
    track('quote_requested', {
      from: from.symbol,
      to: to.symbol,
      fromChain: from.chainId,
      toChain: to.chainId,
    })
  }, [from, to, debouncedAmountKey, slippage])

  const query = useQuery({
    queryKey: [
      'routes',
      from?.chainId,
      from?.address,
      to?.chainId,
      to?.address,
      debouncedAmountKey,
      sender,
      recipientValid ? recipient : undefined,
      slippage,
    ],
    // Require the live amount so clearing the field stops quoting immediately.
    enabled: !!from && !!to && !!amountRaw && !!debouncedAmountKey,
    placeholderData: keepPreviousData,
    staleTime: 20_000,
    refetchInterval: execStatus === 'running' ? false : 30_000,
    retry: false,
    queryFn: async ({ signal }) => {
      const response = await getRoutes(
        sdk,
        {
          fromChainId: from!.chainId,
          fromTokenAddress: from!.address,
          fromAmount: debouncedAmountKey!,
          fromAddress: sender,
          toChainId: to!.chainId,
          toTokenAddress: to!.address,
          toAddress: recipientValid ? recipient : undefined,
          options: {
            slippage,
            order: 'RECOMMENDED',
            ...(env.fee ? { fee: env.fee } : {}),
          },
        },
        { signal },
      )
      return response.routes
    },
  })

  const routes = useMemo<Route[]>(() => {
    // Never show previous-pair quotes while a new fetch is pending.
    if (!amountRaw || query.isPlaceholderData) return []
    if (usingCustomRecipient && !recipientValid) return []
    const list = [...(query.data ?? [])]
    const m = new Map(list.map((r) => [r, routeMetrics(r)]))
    list.sort((a, b) => {
      const ma = m.get(a)!
      const mb = m.get(b)!
      if (sort === 'fast') return ma.durationSec - mb.durationSec
      if (sort === 'cheap') return ma.totalCostUsd - mb.totalCostUsd
      return mb.outUsd - ma.outUsd
    })
    return list
  }, [query.data, query.isPlaceholderData, sort, amountRaw, usingCustomRecipient, recipientValid])

  const selected = useMemo(() => {
    if (!routes.length) return undefined
    const match = selectedKey ? routes.find((r) => routeKey(r) === selectedKey) : undefined
    return match ?? routes[0]
  }, [routes, selectedKey])

  useEffect(() => {
    if (!selectedKey) return
    if (routes.length && !routes.some((r) => routeKey(r) === selectedKey)) {
      setSelectedKey(undefined)
    }
  }, [routes, selectedKey, setSelectedKey])

  const balances = useTokenBalances(sender, from ? [from] : [])
  const balance = from ? balances.data?.get(tokenKey(from)) : undefined
  const balanceKnown = !sender || !from || balances.isSuccess
  const insufficient =
    balanceKnown && balance !== undefined && amountRaw !== undefined && amountRaw > balance

  const stale =
    !!selected &&
    (!sameAddress(fromFamily, selected.fromAddress, sender) ||
      (recipientValid && !sameAddress(toFamily, selected.toAddress, recipient)))

  const cta = useMemo<Cta>(() => {
    if (!from || !to) return { kind: 'pick', label: 'Select assets' }
    if (!amountRaw) return { kind: 'amount', label: 'Enter an amount' }
    if ((query.isLoading || pending || query.isPlaceholderData) && routes.length === 0) {
      return { kind: 'loading', label: 'Finding routes…' }
    }
    if (query.error && routes.length === 0) return { kind: 'error', label: 'No route available' }
    if (routes.length === 0 && !query.isFetching) return { kind: 'noroute', label: 'No route available' }
    if (!sender && fromFamily) {
      return {
        kind: 'connect',
        label: `Connect ${FAMILY_LABEL[fromFamily]} wallet`,
        family: fromFamily,
      }
    }
    if (sender && from && balances.isLoading) {
      return { kind: 'loading', label: 'Checking balance…' }
    }
    if (insufficient) return { kind: 'insufficient', label: `Insufficient ${from.symbol}` }
    if (!recipientValid && toFamily) {
      return {
        kind: 'recipient',
        label:
          walletRecipient === undefined && !usingCustomRecipient
            ? `Add a ${FAMILY_LABEL[toFamily]} recipient`
            : 'Invalid recipient address',
        family: toFamily,
      }
    }
    if (query.isFetching || pending || stale) return { kind: 'refreshing', label: 'Refreshing route…' }
    return { kind: 'ready', label: 'Execute transfer' }
  }, [
    from,
    to,
    amountRaw,
    query.isLoading,
    query.isFetching,
    query.isPlaceholderData,
    query.error,
    pending,
    routes.length,
    sender,
    fromFamily,
    balances.isLoading,
    insufficient,
    recipientValid,
    toFamily,
    walletRecipient,
    usingCustomRecipient,
    stale,
  ])

  return {
    from,
    to,
    fromFamily,
    toFamily,
    amountRaw,
    sender,
    recipient,
    recipientValid,
    usingCustomRecipient,
    walletRecipient,
    routes,
    selected,
    isLoading: (query.isLoading || pending || query.isPlaceholderData) && routes.length === 0,
    isUpdating: query.isFetching || pending,
    error: query.error as Error | null,
    balance,
    insufficient,
    cta,
    wallets,
  }
}
