import { ChainType, getChains, type ExtendedChain } from '@lifi/sdk'
import { useQuery } from '@tanstack/react-query'
import { SUPPORTED_CHAIN_IDS } from '../lib/chains'
import { sdk } from '../lib/sdk'

export function useChains() {
  return useQuery({
    queryKey: ['chains'],
    staleTime: 10 * 60_000,
    queryFn: async (): Promise<ExtendedChain[]> => {
      const chains = await getChains(sdk, {
        chainTypes: [ChainType.EVM, ChainType.SVM, ChainType.UTXO, ChainType.TVM],
      })
      sdk.setChains(chains)
      return SUPPORTED_CHAIN_IDS.map((id) => chains.find((c) => c.id === id)).filter(
        (c): c is ExtendedChain => !!c,
      )
    },
  })
}

export function useChain(chainId: number | undefined) {
  const { data } = useChains()
  return data?.find((c) => c.id === chainId)
}
