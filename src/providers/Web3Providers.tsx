import { BigmiProvider } from '@bigmi/react'
import { QueryClientProvider } from '@tanstack/react-query'
import { ConnectionProvider, WalletProvider as SolanaWalletProvider, useWallet as useSolanaWallet } from '@solana/wallet-adapter-react'
import {
  WalletProvider as TronWalletProvider,
  useWallet as useTronWallet,
} from '@tronweb3/tronwallet-adapter-react-hooks'
import { useEffect, type PropsWithChildren } from 'react'
import { WagmiProvider } from 'wagmi'
import { bigmiConfig } from '../lib/bigmi'
import { env } from '../lib/env'
import { queryClient } from '../lib/queryClient'
import { activeSolanaWallet, resolveStandardWallet, SOLANA_RPC, solanaAdapters } from '../lib/solana'
import { activeTronWallet, tronAdapters } from '../lib/tron'
import { wagmiConfig } from '../lib/wagmi'

/** Keeps the SDK's Tron provider pointed at whichever adapter the user connected. */
function TronBridge() {
  const { wallet, connected } = useTronWallet()
  const adapter = wallet?.adapter
  useEffect(() => {
    if (!adapter || !connected) return
    activeTronWallet.current = adapter
    return () => {
      if (activeTronWallet.current === adapter) activeTronWallet.current = undefined
    }
  }, [adapter, connected])
  return null
}

/** Keeps the SDK's Solana provider pointed at the Wallet Standard wallet LI.FI expects. */
function SolanaBridge() {
  const { wallet, connected } = useSolanaWallet()
  const adapter = wallet?.adapter
  useEffect(() => {
    if (!adapter || !connected) return
    let resolved = activeSolanaWallet.current
    try {
      resolved = resolveStandardWallet(adapter)
      activeSolanaWallet.current = resolved
    } catch {
      activeSolanaWallet.current = undefined
      resolved = undefined
    }
    return () => {
      if (activeSolanaWallet.current === resolved) activeSolanaWallet.current = undefined
    }
  }, [adapter, connected])
  return null
}

export function Web3Providers({ children }: PropsWithChildren) {
  const solanaEndpoint = env.rpc.sol ?? SOLANA_RPC

  return (
    <QueryClientProvider client={queryClient}>
      <WagmiProvider config={wagmiConfig}>
        <BigmiProvider config={bigmiConfig}>
          <ConnectionProvider endpoint={solanaEndpoint}>
            {/* autoConnect restores prior sessions; connect handlers avoid a second connect() while one is in flight. */}
            <SolanaWalletProvider wallets={solanaAdapters} autoConnect>
              <TronWalletProvider adapters={tronAdapters} autoConnect>
                <SolanaBridge />
                <TronBridge />
                {children}
              </TronWalletProvider>
            </SolanaWalletProvider>
          </ConnectionProvider>
        </BigmiProvider>
      </WagmiProvider>
    </QueryClientProvider>
  )
}
