import {
  executeRoute,
  resumeRoute,
  stopRouteExecution,
  type ExecutionOptions,
  type Route,
  type RouteExtended,
} from '@lifi/sdk'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { track } from '../lib/analytics'
import { toNumber, fmtAmount } from '../lib/format'
import { queryClient } from '../lib/queryClient'
import { sdk } from '../lib/sdk'
import { isTronGasError } from '../lib/tronGas'
import { useActivity } from './activity'

export type ExecStatus = 'idle' | 'running' | 'done' | 'failed'

export interface RatePrompt {
  before: string
  after: string
  symbol: string
}

interface ExecutionState {
  status: ExecStatus
  route?: RouteExtended | Route
  error?: string
  ratePrompt?: RatePrompt
  start: (route: Route) => Promise<void>
  resume: () => Promise<void>
  stop: () => void
  reset: () => void
  answerRatePrompt: (accept: boolean) => void
}

export function friendlyError(error: unknown): string {
  const message =
    error instanceof Error ? error.message : typeof error === 'string' ? error : 'Something went wrong'
  if (/reject|denied|cancel/i.test(message)) return 'You rejected the request in your wallet.'
  if (isTronGasError(message)) {
    return 'This Tron wallet needs Energy or TRX before you can send. Use the gas station on this ticket to top up or rent Energy.'
  }
  if (/insufficient/i.test(message)) return 'Insufficient balance to cover the amount and network fees.'
  return message.length > 220 ? `${message.slice(0, 220)}…` : message
}

const TAB_CLOSED = 'This tab closed during the transfer. Resume to continue.'

let rateResolver: ((accept: boolean) => void) | undefined

export const useExecution = create<ExecutionState>()(
  persist(
    (set, get) => {
      const remember = (route: Route | RouteExtended, status: 'running' | 'done' | 'failed', error?: string) => {
        useActivity.getState().record(route, status, error)
      }

      const options = (): ExecutionOptions => ({
        // Copy on every update so React sees a new reference while the SDK mutates in place.
        updateRouteHook: (route) => {
          set({ route: { ...route, steps: route.steps.map((s) => ({ ...s })) } as RouteExtended })
          const { status, error } = get()
          if (status === 'running' || status === 'failed') remember(route, status, error)
        },
        acceptExchangeRateUpdateHook: async ({ toToken, oldToAmount, newToAmount }) => {
          const before = fmtAmount(toNumber(oldToAmount, toToken.decimals))
          const after = fmtAmount(toNumber(newToAmount, toToken.decimals))
          return new Promise<boolean>((resolve) => {
            rateResolver = resolve
            set({ ratePrompt: { before, after, symbol: toToken.symbol } })
          })
        },
      })

      const finish = (result: RouteExtended) => {
        set({ status: 'done', route: result, error: undefined, ratePrompt: undefined })
        remember(result, 'done')
        track('transfer_completed', {
          from: result.fromToken.symbol,
          to: result.toToken.symbol,
        })
        void queryClient.invalidateQueries({ queryKey: ['balances'] })
        void queryClient.invalidateQueries({ queryKey: ['tron-resources'] })
      }

      return {
        status: 'idle',

        start: async (route) => {
          if (get().status === 'running') return
          set({ status: 'running', route, error: undefined, ratePrompt: undefined })
          remember(route, 'running')
          track('transfer_submitted', {
            from: route.fromToken.symbol,
            to: route.toToken.symbol,
            fromChain: route.fromChainId,
            toChain: route.toChainId,
          })
          try {
            finish(await executeRoute(sdk, route, options()))
          } catch (error) {
            if (get().status !== 'failed') {
              const message = friendlyError(error)
              const current = get().route ?? route
              set({ status: 'failed', error: message, ratePrompt: undefined })
              remember(current, 'failed', message)
              track('transfer_failed')
            }
          }
        },

        resume: async () => {
          const { route, status } = get()
          if (!route || status === 'running') return
          set({ status: 'running', error: undefined, ratePrompt: undefined })
          remember(route, 'running')
          try {
            finish(await resumeRoute(sdk, route, options()))
          } catch (error) {
            if (get().status !== 'failed') {
              const message = friendlyError(error)
              set({ status: 'failed', error: message, ratePrompt: undefined })
              remember(get().route ?? route, 'failed', message)
              track('transfer_failed')
            }
          }
        },

        stop: () => {
          const { route } = get()
          if (route) stopRouteExecution(route)
          const message = 'Stopped. You can resume this transfer.'
          set({ status: 'failed', error: message, ratePrompt: undefined })
          if (route) remember(route, 'failed', message)
        },

        reset: () => {
          rateResolver = undefined
          set({ status: 'idle', route: undefined, error: undefined, ratePrompt: undefined })
        },

        answerRatePrompt: (accept) => {
          const resolve = rateResolver
          rateResolver = undefined
          set({ ratePrompt: undefined })
          resolve?.(accept)
        },
      }
    },
    {
      name: 'current-execution',
      version: 1,
      partialize: (state) => ({
        status: state.status,
        route: state.route,
        error: state.error,
      }),
      onRehydrateStorage: () => (state) => {
        if (!state) return
        // Orphan / completed snapshots must not leave the UI on a blank dark ticket.
        if (!state.route) {
          state.status = 'idle'
          state.error = undefined
          return
        }
        if (state.status === 'done') {
          state.status = 'idle'
          state.route = undefined
          state.error = undefined
          return
        }
        if (state.status === 'running') {
          state.status = 'failed'
          state.error = TAB_CLOSED
          useActivity.getState().record(state.route, 'failed', TAB_CLOSED)
        }
      },
    },
  ),
)
