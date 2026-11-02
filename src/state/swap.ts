import { ChainId, type Token } from '@lifi/sdk'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { familyOf } from '../lib/chains'
import { sanitizeAmount } from '../lib/format'

export type RouteSort = 'best' | 'fast' | 'cheap'

interface SwapState {
  from?: Token
  to?: Token
  amount: string
  /** Pasted recipient; empty means "use my connected wallet". */
  customRecipient: string
  slippage: number
  sort: RouteSort
  selectedKey?: string
  /** Convert a slice of the source token into TRX on arrival. */
  tronRefuel: boolean

  setFrom: (token: Token) => void
  setTo: (token: Token) => void
  setAmount: (amount: string) => void
  setCustomRecipient: (value: string) => void
  setSlippage: (value: number) => void
  setSort: (sort: RouteSort) => void
  setSelectedKey: (key: string | undefined) => void
  setTronRefuel: (value: boolean) => void
  flip: () => void
  /** Empty the amount so a refresh or home click returns to a blank composer. */
  clearDraft: () => void
}

const sameAsset = (a?: Token, b?: Token) => {
  if (!a || !b || a.chainId !== b.chainId) return false
  // EVM addresses are case-insensitive; Solana/Tron Base58 is case-sensitive.
  return familyOf(a.chainId) === 'EVM'
    ? a.address.toLowerCase() === b.address.toLowerCase()
    : a.address === b.address
}

export const useSwap = create<SwapState>()(
  persist(
    (set, get) => ({
      amount: '',
      customRecipient: '',
      slippage: 0.005,
      sort: 'best',
      tronRefuel: false,

      setFrom: (token) => {
        const { from, to } = get()
        // Picking the asset that is already on the other side swaps the two.
        if (sameAsset(token, to)) {
          set({ from: token, to: from, selectedKey: undefined, customRecipient: '', tronRefuel: from?.chainId === ChainId.TRN })
          return
        }
        set({ from: token, selectedKey: undefined })
      },

      setTo: (token) => {
        const { from, to, customRecipient } = get()
        if (sameAsset(token, from)) {
          set({ to: token, from: to, selectedKey: undefined, customRecipient: '' })
          return
        }
        const familyChanged = !to || familyOf(to.chainId) !== familyOf(token.chainId)
        set({
          to: token,
          selectedKey: undefined,
          customRecipient: familyChanged ? '' : customRecipient,
          tronRefuel: token.chainId === ChainId.TRN ? get().tronRefuel : false,
        })
      },

      setAmount: (amount) => set({ amount, selectedKey: undefined }),
      setCustomRecipient: (customRecipient) => set({ customRecipient }),
      setSlippage: (slippage) => set({ slippage, selectedKey: undefined }),
      setSort: (sort) => set({ sort }),
      setSelectedKey: (selectedKey) => set({ selectedKey }),
      setTronRefuel: (tronRefuel) => set({ tronRefuel, selectedKey: undefined }),
      clearDraft: () => set({ amount: '', selectedKey: undefined, tronRefuel: false }),

      flip: () => {
        const { from, to, amount } = get()
        const nextFrom = to
        set({
          from: nextFrom,
          to: from,
          customRecipient: '',
          selectedKey: undefined,
          tronRefuel: from?.chainId === ChainId.TRN,
          // Re-clamp against the new token's decimals so “1” ETH does not become “1” of a 6-decimal asset.
          amount: nextFrom ? sanitizeAmount(amount, nextFrom.decimals) : '',
        })
      },
    }),
    {
      name: 'current-swap',
      version: 2,
      partialize: (state) => ({
        from: state.from,
        to: state.to,
        customRecipient: state.customRecipient,
        slippage: state.slippage,
        sort: state.sort,
      }),
      migrate: (persisted) => {
        const state = persisted as {
          from?: Token
          to?: Token
          customRecipient?: string
          slippage?: number
          sort?: RouteSort
        }
        return {
          from: state.from,
          to: state.to,
          customRecipient: state.customRecipient ?? '',
          slippage: state.slippage ?? 0.005,
          sort: state.sort ?? 'best',
        }
      },
      onRehydrateStorage: () => (state) => {
        state?.clearDraft()
      },
    },
  ),
)
