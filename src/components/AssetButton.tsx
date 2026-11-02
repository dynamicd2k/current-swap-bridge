import type { Token } from '@lifi/sdk'
import { useChain } from '../hooks/useChains'
import { TokenLogo } from './Logos'

interface Props {
  token?: Token
  onClick: () => void
  label: string
}

export function AssetButton({ token, onClick, label }: Props) {
  const chain = useChain(token?.chainId)
  return (
    <button type="button" className="asset-btn" onClick={onClick} aria-label={label}>
      {token ? (
        <>
          <TokenLogo token={token} size={38} />
          <span className="asset-btn-text">
            <strong>{token.symbol}</strong>
            <small>{chain?.name ?? '…'}</small>
          </span>
        </>
      ) : (
        <span className="asset-btn-text">
          <strong>Select</strong>
          <small>asset</small>
        </span>
      )}
      <svg className="chev" viewBox="0 0 12 12" aria-hidden>
        <path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  )
}
