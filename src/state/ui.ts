import { create } from 'zustand'
import type { Family } from '../lib/chains'

interface UiState {
  /** Which side's asset picker is open. */
  picker: 'from' | 'to' | null
  /** Whether the unified Connect dropdown is open. */
  walletOpen: boolean
  /** Optional family to highlight / expand when the dropdown opens. */
  walletFocus: Family | null
  activityOpen: boolean
  receiptId: string | null
  openPicker: (side: 'from' | 'to') => void
  closePicker: () => void
  /** Open the Connect dropdown. Pass a family to jump to that section. */
  openWalletMenu: (family?: Family | null) => void
  closeWalletMenu: () => void
  toggleWalletMenu: () => void
  toggleActivity: () => void
  closeActivity: () => void
  openReceipt: (id: string) => void
  closeReceipt: () => void
}

export const useUi = create<UiState>((set, get) => ({
  picker: null,
  walletOpen: false,
  walletFocus: null,
  activityOpen: false,
  receiptId: null,
  openPicker: (side) => set({ picker: side, walletOpen: false, activityOpen: false }),
  closePicker: () => set({ picker: null }),
  openWalletMenu: (family = null) =>
    set({ walletOpen: true, walletFocus: family ?? null, picker: null, activityOpen: false }),
  closeWalletMenu: () => set({ walletOpen: false, walletFocus: null }),
  toggleWalletMenu: () => {
    const { walletOpen } = get()
    set(
      walletOpen
        ? { walletOpen: false, walletFocus: null }
        : { walletOpen: true, walletFocus: null, picker: null, activityOpen: false },
    )
  },
  toggleActivity: () => {
    const { activityOpen } = get()
    set(
      activityOpen
        ? { activityOpen: false }
        : { activityOpen: true, walletOpen: false, walletFocus: null, picker: null },
    )
  },
  closeActivity: () => set({ activityOpen: false }),
  openReceipt: (id) => set({ receiptId: id, activityOpen: false, walletOpen: false, picker: null }),
  closeReceipt: () => set({ receiptId: null }),
}))
