import { arbitrum, avalanche, base, bsc, mainnet, optimism, polygon } from 'viem/chains'
import { createClient, http } from 'viem'
import { createConfig } from 'wagmi'
import { injected } from 'wagmi/connectors'
import { env } from './env'

const rpcByChain: Record<number, string | undefined> = {
  [mainnet.id]: env.rpc.eth,
  [base.id]: env.rpc.base,
  [arbitrum.id]: env.rpc.arb,
}

export const wagmiConfig = createConfig({
  chains: [mainnet, base, arbitrum, optimism, polygon, bsc, avalanche],
  connectors: [
    // Named MetaMask entry so Connect always offers it (even before EIP-6963 discovery).
    injected({ target: 'metaMask' }),
    // Catch-all for Rabby, Rainbow, Coinbase extension, etc.
    // Keep after metaMask so a single reconnect does not probe MetaMask twice.
    injected(),
  ],
  // EIP-6963 discovery surfaces every installed wallet by name + icon.
  multiInjectedProviderDiscovery: true,
  client({ chain }) {
    return createClient({ chain, transport: http(rpcByChain[chain.id]) })
  },
})
