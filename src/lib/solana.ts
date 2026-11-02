import type { Adapter } from '@solana/wallet-adapter-base'
import { PhantomWalletAdapter, SolflareWalletAdapter } from '@solana/wallet-adapter-wallets'
import { getWallets } from '@wallet-standard/app'
import type { Wallet } from '@wallet-standard/base'

/** Module-level so React re-renders never re-create (and re-listen on) adapters. */
export const solanaAdapters: Adapter[] = [new PhantomWalletAdapter(), new SolflareWalletAdapter()]

/**
 * LI.FI Solana provider expects a Wallet Standard `Wallet`, not a wallet-adapter.
 * Resolved from the active adapter and read at execution time.
 */
export const activeSolanaWallet: { current: Wallet | undefined } = { current: undefined }

export const SOLANA_RPC = 'https://api.mainnet-beta.solana.com'

/** Map a connected wallet-adapter to the Wallet Standard object LI.FI signs with. */
export function resolveStandardWallet(adapter: Adapter): Wallet {
  const maybe = adapter as Adapter & { standard?: boolean; wallet?: Wallet }
  if (maybe.standard && maybe.wallet) return maybe.wallet

  const registered = getWallets()
    .get()
    .find((wallet) => wallet.name === adapter.name)
  if (registered) return registered

  throw new Error(`${adapter.name} does not expose Wallet Standard. Update the wallet extension.`)
}
