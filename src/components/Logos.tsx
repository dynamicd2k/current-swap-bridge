import type { ExtendedChain, Token } from '@lifi/sdk'
import { useState } from 'react'
import { useChain } from '../hooks/useChains'

interface LogoProps {
  src?: string
  label: string
  size?: number
  className?: string
}

/** Round image with a lettered fallback when the URL is missing or fails to load. */
export function Logo({ src, label, size = 32, className = '' }: LogoProps) {
  const [failed, setFailed] = useState(false)
  const style = { width: size, height: size, fontSize: Math.max(10, size * 0.4) }
  if (!src || failed) {
    return (
      <span className={`logo logo-fallback ${className}`} style={style} aria-hidden>
        {label.slice(0, 1).toUpperCase()}
      </span>
    )
  }
  return (
    <img
      className={`logo ${className}`}
      style={style}
      src={src}
      alt=""
      loading="lazy"
      onError={() => setFailed(true)}
    />
  )
}

export function ChainLogo({ chain, size = 28 }: { chain?: Pick<ExtendedChain, 'name' | 'logoURI'>; size?: number }) {
  return <Logo src={chain?.logoURI} label={chain?.name ?? '?'} size={size} />
}

/** Token artwork with a small badge for the chain it lives on. */
export function TokenLogo({ token, size = 40, badge = true }: { token: Pick<Token, 'symbol' | 'logoURI' | 'chainId'>; size?: number; badge?: boolean }) {
  const chain = useChain(token.chainId)
  return (
    <span className="token-logo" style={{ width: size, height: size }}>
      <Logo src={token.logoURI} label={token.symbol} size={size} />
      {badge && (
        <span className="token-logo-badge" style={{ width: size * 0.42, height: size * 0.42 }}>
          <ChainLogo chain={chain} size={size * 0.42} />
        </span>
      )}
    </span>
  )
}
