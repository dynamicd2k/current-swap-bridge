import type { LiFiStepExtended, Route, RouteExtended } from '@lifi/sdk'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { chainName } from '../lib/chains'
import { fmtAmount, toNumber } from '../lib/format'
import { describeJourney, routeMetrics, stepLabel } from '../lib/routes'

export type ActivityStatus = 'running' | 'done' | 'failed'

export interface ActivityLink {
  href: string
  label: string
}

export interface ActivityStep {
  label: string
  tool: string
  status: string
  detail: string
  links: ActivityLink[]
}

export interface ActivityItem {
  id: string
  startedAt: number
  updatedAt: number
  status: ActivityStatus
  fromSymbol: string
  toSymbol: string
  fromAmount: string
  toAmount: string
  fromChainId: number
  toChainId: number
  fromChainName: string
  toChainName: string
  story: string
  gasUsd: number
  protocolUsd: number
  currentUsd: number
  durationSec: number
  recipient?: string
  explorerLinks: ActivityLink[]
  steps: ActivityStep[]
  error?: string
  /** Full route for interrupted transfers so Activity can restore Resume. Dropped once complete. */
  route?: Route | RouteExtended
}

interface ActivityState {
  items: ActivityItem[]
  record: (route: Route | RouteExtended, status: ActivityStatus, error?: string) => void
  clear: () => void
}

const MAX_ITEMS = 25

export function activityIdForRoute(route: Route | RouteExtended): string {
  return route.id || `${route.fromChainId}:${route.fromToken.address}:${route.fromAmount}:${route.toChainId}`
}

function linkLabel(type: string): string {
  if (type === 'CROSS_CHAIN') return 'Bridge tx'
  if (type === 'RECEIVING_CHAIN') return 'Destination tx'
  if (type === 'SWAP') return 'Swap tx'
  return 'View tx'
}

function pushLink(into: ActivityLink[], seen: Set<string>, href: string | undefined, label: string) {
  if (!href || seen.has(href)) return
  seen.add(href)
  into.push({ href, label })
}

function snapshot(route: Route | RouteExtended, status: ActivityStatus, error: string | undefined, prev?: ActivityItem): ActivityItem {
  const m = routeMetrics(route)
  const explorerLinks: ActivityLink[] = []
  const explorerSeen = new Set<string>()
  const steps: ActivityStep[] = (route.steps as LiFiStepExtended[]).map((step) => {
    const execution = step.execution
    const links: ActivityLink[] = []
    const stepSeen = new Set<string>()
    for (const action of execution?.actions ?? []) {
      pushLink(links, stepSeen, action.txLink, linkLabel(action.type))
    }
    pushLink(links, stepSeen, execution?.internalTxLink, 'View tx')
    pushLink(links, stepSeen, execution?.externalTxLink, 'Bridge explorer')
    for (const link of links) pushLink(explorerLinks, explorerSeen, link.href, link.label)
    const label = step.includedSteps?.length
      ? step.includedSteps.map((s) => stepLabel(s.type)).join(' + ')
      : stepLabel(step.type)
    return {
      label,
      tool: step.toolDetails?.name ?? step.tool,
      status: execution?.status ?? 'NOT_STARTED',
      detail: `${fmtAmount(toNumber(step.action.fromAmount, step.action.fromToken.decimals))} ${step.action.fromToken.symbol} → ${step.action.toToken.symbol}`,
      links,
    }
  })

  return {
    id: activityIdForRoute(route),
    startedAt: prev?.startedAt ?? Date.now(),
    updatedAt: Date.now(),
    status,
    fromSymbol: route.fromToken.symbol,
    toSymbol: route.toToken.symbol,
    fromAmount: fmtAmount(toNumber(route.fromAmount, route.fromToken.decimals)),
    toAmount: fmtAmount(toNumber(route.toAmount, route.toToken.decimals)),
    fromChainId: route.fromChainId,
    toChainId: route.toChainId,
    fromChainName: chainName(route.fromChainId),
    toChainName: chainName(route.toChainId),
    story: describeJourney(route),
    gasUsd: m.gasUsd,
    protocolUsd: m.protocolUsd,
    currentUsd: m.currentUsd,
    durationSec: m.durationSec,
    recipient: route.toAddress,
    explorerLinks,
    steps,
    error,
    route: status === 'done' ? undefined : route,
  }
}

export const useActivity = create<ActivityState>()(
  persist(
    (set, get) => ({
      items: [],
      record: (route, status, error) => {
        const id = activityIdForRoute(route)
        const prev = get().items.find((item) => item.id === id)
        const item = snapshot(route, status, error, prev)
        const next = [item, ...get().items.filter((entry) => entry.id !== id)].slice(0, MAX_ITEMS)
        // Only the newest interrupted transfer keeps the route blob (localStorage size).
        set({
          items: next.map((entry, index) =>
            index === 0 && entry.status !== 'done' ? entry : { ...entry, route: undefined },
          ),
        })
      },
      clear: () => set({ items: [] }),
    }),
    { name: 'current-activity', version: 1, partialize: (state) => ({ items: state.items }) },
  ),
)
