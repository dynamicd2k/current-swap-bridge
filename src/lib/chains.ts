import { ChainId } from '@lifi/sdk'
import type { Token } from '@lifi/sdk'

/** Wallet families — one connected wallet per family can sign for that family's chains. */
export type Family = 'EVM' | 'SVM' | 'UTXO' | 'TVM'

export const FAMILIES: Family[] = ['EVM', 'SVM', 'UTXO', 'TVM']

export const FAMILY_LABEL: Record<Family, string> = {
  EVM: 'EVM',
  SVM: 'Solana',
  UTXO: 'Bitcoin',
  TVM: 'Tron',
}

export const FAMILY_HINT: Record<Family, string> = {
  EVM: 'Ethereum, Base, Arbitrum and more',
  SVM: 'Solana',
  UTXO: 'Bitcoin',
  TVM: 'Tron',
}

/** Display order for chains in pickers. */
export const SUPPORTED_CHAIN_IDS: number[] = [
  ChainId.ETH,
  ChainId.BAS,
  ChainId.ARB,
  ChainId.OPT,
  ChainId.POL,
  ChainId.BSC,
  ChainId.AVA,
  ChainId.SOL,
  ChainId.BTC,
  ChainId.TRN,
]

export const CHAIN_NAME: Record<number, string> = {
  [ChainId.ETH]: 'Ethereum',
  [ChainId.BAS]: 'Base',
  [ChainId.ARB]: 'Arbitrum',
  [ChainId.OPT]: 'Optimism',
  [ChainId.POL]: 'Polygon',
  [ChainId.BSC]: 'BNB',
  [ChainId.AVA]: 'Avalanche',
  [ChainId.SOL]: 'Solana',
  [ChainId.BTC]: 'Bitcoin',
  [ChainId.TRN]: 'Tron',
}

export function chainName(chainId: number): string {
  return CHAIN_NAME[chainId] ?? `Chain ${chainId}`
}

export const NATIVE_EVM = '0x0000000000000000000000000000000000000000'
export const NATIVE_SOL = '11111111111111111111111111111111'
export const TRX_NATIVE = 'T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb'
/** Canonical USDT (TRC-20). Used as the default Tron gas-station source. */
export const USDT_TRON = 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t'

export function familyOf(chainId: number): Family {
  if (chainId === ChainId.SOL) return 'SVM'
  if (chainId === ChainId.BTC) return 'UTXO'
  if (chainId === ChainId.TRN) return 'TVM'
  return 'EVM'
}

export function isNativeToken(token: Pick<Token, 'address' | 'chainId'>): boolean {
  if (token.chainId === ChainId.BTC) return true
  if (token.chainId === ChainId.SOL) return token.address === NATIVE_SOL
  if (token.chainId === ChainId.TRN) return token.address === TRX_NATIVE
  return token.address.toLowerCase() === NATIVE_EVM
}

const ADDRESS_PATTERNS: Record<Family, RegExp> = {
  EVM: /^0x[a-fA-F0-9]{40}$/,
  SVM: /^[1-9A-HJ-NP-Za-km-z]{32,44}$/,
  TVM: /^T[1-9A-HJ-NP-Za-km-z]{33}$/,
  UTXO: /^(bc1[a-z0-9]{25,87}|[13][a-km-zA-HJ-NP-Z1-9]{25,34})$/,
}

export function isValidAddress(family: Family, address: string): boolean {
  return ADDRESS_PATTERNS[family].test(address.trim())
}

export const EXPLORER_HINT: Record<Family, string> = {
  EVM: 'Paste an EVM address (0x…)',
  SVM: 'Paste a Solana address',
  UTXO: 'Paste a Bitcoin address',
  TVM: 'Paste a Tron address',
}
