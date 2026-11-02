import type { FeeCost, Route } from '@lifi/sdk'
import { chainName } from './chains'
import { env } from './env'
import { toNumber } from './format'

export interface RouteMetrics {
  key: string
  out: number
  outMin: number
  outUsd: number
  inUsd: number
  durationSec: number
  gasUsd: number
  feesUsd: number
  protocolUsd: number
  currentUsd: number
  totalCostUsd: number
  /** (input USD − output USD) / input USD. Includes protocol take, not gas. */
  priceImpact: number
}

export interface RouteEdge {
  /** Positive = this route returns less USD than the best. */
  usdBehindBest: number
  /** Positive = this (best) route returns more USD than the runner-up. */
  usdAheadOfNext: number
  /** Positive = slower than the fastest route. */
  secBehindFastest: number
  /** Positive = faster than the slowest route. */
  secAheadOfSlowest: number
}

/** Stable identity for a route across refetches (route ids change on every quote). */
export function routeKey(route: Route): string {
  return route.steps
    .map((step) =>
      step.includedSteps?.length ? step.includedSteps.map((s) => s.tool).join('+') : step.tool,
    )
    .join('>')
}

function isNamedIntegratorFee(fee: FeeCost): boolean {
  return /integrator|li\.?fi|current\b/.test(`${fee.name} ${fee.description}`.toLowerCase())
}

/** Split LI.FI / bridge costs from Current’s integrator cut. */
export function splitFees(route: Route): { protocolUsd: number; currentUsd: number } {
  const costs = route.steps.flatMap((s) => s.estimate.feeCosts ?? [])
  const inUsd = Number(route.fromAmountUSD) || 0
  let currentUsd = 0
  let protocolUsd = 0

  for (const fee of costs) {
    const usd = Number(fee.amountUSD) || 0
    if (fee.feeSplit) {
      const total = Number(fee.amount) || 0
      const share = total > 0 ? (Number(fee.feeSplit.integratorFee) || 0) / total : 0
      const current = usd * share
      currentUsd += current
      protocolUsd += Math.max(0, usd - current)
    } else if (isNamedIntegratorFee(fee) && env.fee && inUsd > 0) {
      const estimated = inUsd * env.fee
      currentUsd += Math.min(usd, estimated)
      protocolUsd += Math.max(0, usd - estimated)
    } else {
      protocolUsd += usd
    }
  }

  if (currentUsd < 0.0001 && env.fee && inUsd > 0) {
    currentUsd = inUsd * env.fee
    if (protocolUsd >= currentUsd) protocolUsd -= currentUsd
  }

  return { protocolUsd, currentUsd }
}

export function routeMetrics(route: Route): RouteMetrics {
  const decimals = route.toToken.decimals
  const gasUsd = Number(route.gasCostUSD ?? 0) || 0
  const feesUsd = route.steps
    .flatMap((s) => s.estimate.feeCosts ?? [])
    .reduce((sum, fee) => sum + (Number(fee.amountUSD) || 0), 0)
  const { protocolUsd, currentUsd } = splitFees(route)
  const inUsd = Number(route.fromAmountUSD) || 0
  const outUsd = Number(route.toAmountUSD) || 0
  return {
    key: routeKey(route),
    out: toNumber(route.toAmount, decimals),
    outMin: toNumber(route.toAmountMin, decimals),
    outUsd,
    inUsd,
    durationSec: route.steps.reduce((sum, s) => sum + (s.estimate.executionDuration || 0), 0),
    gasUsd,
    feesUsd,
    protocolUsd,
    currentUsd,
    totalCostUsd: gasUsd + feesUsd,
    priceImpact: inUsd > 0 ? (inUsd - outUsd) / inUsd : 0,
  }
}

export type RouteTag = 'BEST' | 'FASTEST' | 'LOWEST COST'

/** Which routes win on output, speed and cost — only meaningful with 2+ routes. */
export function tagRoutes(routes: Route[]): Map<string, RouteTag[]> {
  const tags = new Map<string, RouteTag[]>()
  if (routes.length === 0) return tags
  const metrics = routes.map(routeMetrics)
  const add = (key: string, tag: RouteTag) => tags.set(key, [...(tags.get(key) ?? []), tag])

  const best = metrics.reduce((a, b) => (b.outUsd > a.outUsd ? b : a))
  add(best.key, 'BEST')
  if (routes.length > 1) {
    const fastest = metrics.reduce((a, b) => (b.durationSec < a.durationSec ? b : a))
    if (fastest.key !== best.key) add(fastest.key, 'FASTEST')
    const cheapest = metrics.reduce((a, b) => (b.totalCostUsd < a.totalCostUsd ? b : a))
    if (cheapest.key !== best.key && cheapest.key !== fastest.key) add(cheapest.key, 'LOWEST COST')
  }
  return tags
}

/** Dollar and time gaps versus the other quotes in this set. */
export function routeEdges(routes: Route[]): Map<string, RouteEdge> {
  const edges = new Map<string, RouteEdge>()
  const metrics = routes.map(routeMetrics)
  if (metrics.length === 0) return edges
  const bestUsd = Math.max(...metrics.map((m) => m.outUsd))
  const nextUsd = metrics
    .map((m) => m.outUsd)
    .filter((usd) => usd < bestUsd - 0.0001)
    .reduce((max, usd) => Math.max(max, usd), 0)
  const fastest = Math.min(...metrics.map((m) => m.durationSec))
  const slowest = Math.max(...metrics.map((m) => m.durationSec))
  for (const m of metrics) {
    edges.set(m.key, {
      usdBehindBest: Math.max(0, bestUsd - m.outUsd),
      usdAheadOfNext: m.outUsd >= bestUsd - 0.0001 ? Math.max(0, m.outUsd - nextUsd) : 0,
      secBehindFastest: Math.max(0, m.durationSec - fastest),
      secAheadOfSlowest: Math.max(0, slowest - m.durationSec),
    })
  }
  return edges
}

function hopParts(route: Route) {
  const hops: { type: string; tool: string; fromChain: number; toChain: number }[] = []
  for (const step of route.steps) {
    const inner = step.includedSteps?.length ? step.includedSteps : [step]
    for (const part of inner) {
      if (part.type === 'protocol' && /fee/i.test(`${part.tool} ${part.toolDetails?.name ?? ''}`)) continue
      hops.push({
        type: part.type,
        tool: part.toolDetails?.name ?? part.tool,
        fromChain: part.action.fromChainId,
        toChain: part.action.toChainId,
      })
    }
  }
  return hops
}

/** One sentence: “Swap USDC on Base via Uniswap, bridge with Across, receive USDT on Tron.” */
export function describeJourney(route: Route): string {
  const fromSym = route.fromToken.symbol
  const toSym = route.toToken.symbol
  const fromChain = chainName(route.fromChainId)
  const toChain = chainName(route.toChainId)
  const hops = hopParts(route)

  if (route.fromChainId === route.toChainId) {
    const tools = [...new Set(hops.map((h) => h.tool))].join(' then ')
    return `Swap ${fromSym} for ${toSym} on ${fromChain}${tools ? ` via ${tools}` : ''}.`
  }

  const clauses: string[] = []
  for (const hop of hops) {
    if (hop.type === 'cross') clauses.push(`bridge with ${hop.tool}`)
    else if (clauses.length === 0) clauses.push(`swap ${fromSym} on ${chainName(hop.fromChain)} via ${hop.tool}`)
    else clauses.push(`swap via ${hop.tool}`)
  }

  if (clauses.length === 0) {
    return `Send ${fromSym} on ${fromChain}, receive ${toSym} on ${toChain}.`
  }

  const body = clauses.join(', ')
  return `${body.charAt(0).toUpperCase()}${body.slice(1)}, receive ${toSym} on ${toChain}.`
}

export function stepLabel(type: string): string {
  switch (type) {
    case 'swap':
      return 'Swap'
    case 'cross':
      return 'Bridge'
    case 'protocol':
      return 'Protocol'
    default:
      return 'Route'
  }
}
