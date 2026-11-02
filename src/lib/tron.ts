import { MetaMaskAdapter } from '@metamask/connect-tron'
import type { Adapter } from '@tronweb3/tronwallet-abstract-adapter'
import { BitKeepAdapter } from '@tronweb3/tronwallet-adapter-bitkeep'
import { OkxWalletAdapter } from '@tronweb3/tronwallet-adapter-okxwallet'
import { TokenPocketAdapter } from '@tronweb3/tronwallet-adapter-tokenpocket'
import { TronLinkAdapter } from '@tronweb3/tronwallet-adapter-tronlink'
import { TrustAdapter } from '@tronweb3/tronwallet-adapter-trust'

/** Module-level so React re-renders never re-create (and re-listen on) adapters. */
export const tronAdapters: Adapter[] = [
  new MetaMaskAdapter(),
  new TronLinkAdapter(),
  new OkxWalletAdapter(),
  new TrustAdapter(),
  new TokenPocketAdapter(),
  new BitKeepAdapter(),
]

/** The SDK's Tron provider reads the active adapter from here at execution time. */
export const activeTronWallet: { current: Adapter | undefined } = { current: undefined }
