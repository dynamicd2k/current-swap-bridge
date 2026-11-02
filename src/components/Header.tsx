import type { MouseEvent } from 'react'
import { useSwap } from '../state/swap'
import { ActivityMenu } from './Activity'
import { WalletPills } from './WalletPills'

export function Header() {
  const clearDraft = useSwap((s) => s.clearDraft)
  const goHome = (event: MouseEvent<HTMLAnchorElement>) => {
    clearDraft()
    if (!window.location.hash) return
    event.preventDefault()
    window.location.hash = ''
  }

  return (
    <header className="header">
      <a className="brand" href="/" aria-label="Current — home" onClick={goHome}>
        <svg className="brand-mark" viewBox="0 0 40 40" fill="none" aria-hidden>
          <path d="M3 28 C 12 28, 14 12, 22 12 S 31 28, 37 28" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          <circle cx="22" cy="12" r="4" fill="currentColor" />
        </svg>
        <span className="brand-name">Current</span>
      </a>
      <div className="header-actions">
        <ActivityMenu />
        <WalletPills />
      </div>
    </header>
  )
}
