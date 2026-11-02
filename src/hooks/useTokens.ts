import {
  getToken,
  getTokenBalances,
  getTokens,
  type ChainId,
  type Token,
  type TokenExtended,
} from '@lifi/sdk'
import { useQuery } from '@tanstack/react-query'
import { familyOf, isNativeToken } from '../lib/chains'
import { sdk } from '../lib/sdk'

/**
 * Order tokens so real assets come first. LI.FI's `verified` flag and market caps are polluted by
 * spoofed tokens (absurd prices and caps), so we lean on 24h volume and discard impossible numbers.
 */
const rank = (t: TokenExtended): number => {
  const price = Number(t.priceUSD ?? 0)
  if (price > 5_000_000) return -1
  const cap = Number(t.marketCapUSD ?? 0)
  const trustedCap = cap > 0 && cap < 5e12 ? cap : 0
  const vol = Math.min(Number(t.volumeUSD24H ?? 0), 1e10)
  let score = vol + trustedCap / 100
  // LP shares, receipt and wrapped-vault tokens are rarely what someone is looking for.
  if (/[-:/ ]/.test(t.symbol) || /[:/]/.test(t.name)) score *= 0.001
  if (t.verificationStatus === 'verified') score += 1
  if (isNativeToken(t)) score += 5e9
  return score
}

/** Household names, shown first when present. Each symbol resolves to its highest-scoring token, so spoofs lose. */
const PINNED = [
  'USDT', 'USDC', 'DAI', 'WBTC', 'WETH', 'cbBTC', 'stETH', 'wstETH', 'LINK', 'UNI', 'AAVE',
  'ARB', 'OP', 'USDe', 'PYUSD', 'USDS',
]

function orderTokens(list: TokenExtended[]): TokenExtended[] {
  const scored = list.map((token) => ({ token, score: rank(token) }))
  scored.sort((a, b) => b.score - a.score)
  const pinned: TokenExtended[] = []
  for (const symbol of PINNED) {
    const match = scored.find((s) => s.token.symbol === symbol && s.score >= 0)
    if (match) pinned.push(match.token)
  }
  const taken = new Set(pinned)
  return [...pinned, ...scored.map((s) => s.token).filter((t) => !taken.has(t))]
}

/** Every token LI.FI knows on a chain, best-known first. */
export function useChainTokens(chainId: number | undefined) {
  return useQuery({
    queryKey: ['tokens', chainId],
    enabled: chainId !== undefined,
    staleTime: 10 * 60_000,
    queryFn: async (): Promise<TokenExtended[]> => {
      const res = await getTokens(sdk, { chains: [chainId as ChainId], extended: true })
      const list = res.tokens[chainId as number] ?? []
      return orderTokens(list)
    },
  })
}

/** Resolve a single token by contract address, for pasted addresses the list doesn't include. */
export function useTokenByAddress(chainId: number | undefined, query: string) {
  const looksLikeAddress = query.trim().length >= 26
  return useQuery({
    queryKey: ['token', chainId, query.trim()],
    enabled: chainId !== undefined && looksLikeAddress,
    staleTime: 10 * 60_000,
    retry: false,
    queryFn: async (): Promise<Token | null> => {
      try {
        return await getToken(sdk, chainId as ChainId, query.trim())
      } catch {
        return null
      }
    },
  })
}

const keyOf = (t: Pick<Token, 'chainId' | 'address'>) => {
  // Base58 (Solana/Tron) is case-sensitive — only normalize EVM.
  const address = familyOf(t.chainId) === 'EVM' ? t.address.toLowerCase() : t.address
  return `${t.chainId}:${address}`
}

/** Wallet balances for a handful of tokens, keyed by `chainId:address`. */
export function useTokenBalances(address: string | undefined, tokens: Token[]) {
  const signature = tokens.map(keyOf).join(',')
  return useQuery({
    queryKey: ['balances', address, signature],
    enabled: !!address && tokens.length > 0,
    staleTime: 20_000,
    refetchInterval: 45_000,
    queryFn: async (): Promise<Map<string, bigint>> => {
      const balances = await getTokenBalances(sdk, address as string, tokens)
      const map = new Map<string, bigint>()
      for (const b of balances) {
        if (b.amount !== undefined) map.set(keyOf(b), b.amount)
      }
      return map
    },
  })
}

export { keyOf as tokenKey }
