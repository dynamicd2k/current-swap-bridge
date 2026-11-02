import { getConnectorClient } from '@bigmi/client'
import { ChainId, createClient } from '@lifi/sdk'
import { BitcoinProvider } from '@lifi/sdk-provider-bitcoin'
import { EthereumProvider } from '@lifi/sdk-provider-ethereum'
import { SolanaProvider } from '@lifi/sdk-provider-solana'
import { TronProvider } from '@lifi/sdk-provider-tron'
import { getWalletClient, switchChain } from '@wagmi/core'
import { bigmiConfig } from './bigmi'
import { env } from './env'
import { activeSolanaWallet } from './solana'
import { activeTronWallet } from './tron'
import { wagmiConfig } from './wagmi'

const rpcUrls: Partial<Record<ChainId, string[]>> = {}
if (env.rpc.eth) rpcUrls[ChainId.ETH] = [env.rpc.eth]
if (env.rpc.base) rpcUrls[ChainId.BAS] = [env.rpc.base]
if (env.rpc.arb) rpcUrls[ChainId.ARB] = [env.rpc.arb]
if (env.rpc.sol) rpcUrls[ChainId.SOL] = [env.rpc.sol]
if (env.rpc.btc) rpcUrls[ChainId.BTC] = [env.rpc.btc]
if (env.rpc.tron) rpcUrls[ChainId.TRN] = [env.rpc.tron]

if (import.meta.env.PROD && !env.apiKey) {
  console.warn('Current: VITE_LIFI_API_KEY is missing. Quotes will be rate-limited in production.')
}

/** One client for the whole app: quotes, balances and route execution for every chain family. */
export const sdk = createClient({
  integrator: env.integrator,
  apiKey: env.apiKey,
  rpcUrls,
  providers: [
    EthereumProvider({
      getWalletClient: async () => {
        try {
          return await getWalletClient(wagmiConfig)
        } catch {
          throw new Error('Connect an EVM wallet first')
        }
      },
      switchChain: async (chainId) => {
        const chain = await switchChain(wagmiConfig, {
          chainId: chainId as (typeof wagmiConfig.chains)[number]['id'],
        })
        return getWalletClient(wagmiConfig, { chainId: chain.id })
      },
    }),
    SolanaProvider({
      getWallet: async () => {
        if (!activeSolanaWallet.current) throw new Error('Connect a Solana wallet first')
        return activeSolanaWallet.current
      },
    }),
    BitcoinProvider({
      getWalletClient: async () => {
        try {
          return await getConnectorClient(bigmiConfig)
        } catch {
          throw new Error('Connect a Bitcoin wallet first')
        }
      },
    }),
    TronProvider({
      getWallet: async () => {
        const wallet = activeTronWallet.current
        if (!wallet?.address) throw new Error('Connect a Tron wallet first')
        return wallet
      },
      multicallBatchSize: 40,
    }),
  ],
})
