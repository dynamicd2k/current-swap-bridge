import { useEffect, useRef, useState } from 'react'
import { useWallets, type FamilyWallet } from '../hooks/useWallets'
import { track } from '../lib/analytics'
import { FAMILIES, FAMILY_HINT, FAMILY_LABEL, type Family } from '../lib/chains'
import { shortAddress } from '../lib/format'
import { useUi } from '../state/ui'
import { Logo } from './Logos'

const INSTALL_LINKS: Record<Family, { label: string; href: string }[]> = {
  EVM: [
    { label: 'MetaMask', href: 'https://metamask.io/download' },
    { label: 'Rabby', href: 'https://rabby.io' },
  ],
  SVM: [
    { label: 'Phantom', href: 'https://phantom.app/download' },
    { label: 'Solflare', href: 'https://solflare.com/download' },
  ],
  UTXO: [
    { label: 'Xverse', href: 'https://www.xverse.app/download' },
    { label: 'Unisat', href: 'https://unisat.io/download' },
  ],
  TVM: [
    { label: 'MetaMask', href: 'https://metamask.io/download' },
    { label: 'TronLink', href: 'https://www.tronlink.org' },
    { label: 'OKX Wallet', href: 'https://www.okx.com/download' },
  ],
}

function FamilySection({
  wallet,
  focused,
  onClose,
}: {
  wallet: FamilyWallet
  focused: boolean
  onClose: () => void
}) {
  const [error, setError] = useState<string>()
  const [copied, setCopied] = useState(false)
  const ref = useRef<HTMLElement>(null)
  const { family } = wallet

  useEffect(() => {
    if (focused) ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [focused])

  const connect = async (id: string) => {
    if (wallet.connecting) return
    setError(undefined)
    try {
      await wallet.connect(id)
      track('wallet_connected', {
        family,
        wallet: wallet.options.find((option) => option.id === id)?.name ?? id,
      })
      onClose()
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Connection failed'
      // User dismissed MetaMask’s phishing / connect prompt — don’t look like a hang.
      if (/reject|denied|cancel|user/i.test(message)) {
        setError('Connection cancelled in the wallet.')
        return
      }
      setError(message)
    }
  }

  const copy = async () => {
    if (!wallet.address) return
    await navigator.clipboard.writeText(wallet.address)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1400)
  }

  return (
    <section ref={ref} className={`connect-section ${focused ? 'is-focused' : ''} ${wallet.connected ? 'is-live' : ''}`}>
      <header className="connect-section-head">
        <div>
          <strong>{FAMILY_LABEL[family]}</strong>
          <span>{FAMILY_HINT[family]}</span>
        </div>
        {wallet.connected && wallet.address && (
          <button type="button" className="btn-quiet" onClick={() => void wallet.disconnect()}>
            Disconnect
          </button>
        )}
      </header>

      {wallet.connected && wallet.address && (
        <div className="menu-connected">
          <Logo src={wallet.icon} label={wallet.name ?? family} size={28} />
          <div className="menu-connected-text">
            <strong>{wallet.name ?? 'Connected'}</strong>
            <button type="button" className="menu-address" onClick={() => void copy()} title="Copy address">
              {shortAddress(wallet.address, 8, 6)}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
        </div>
      )}

      {wallet.options.length > 0 ? (
        <ul className="menu-list">
          {wallet.options.map((option) => {
            const isActive = wallet.connected && option.name === wallet.name
            return (
              <li key={option.id}>
                <button
                  type="button"
                  className={`menu-option ${isActive ? 'is-active' : ''}`}
                  disabled={wallet.connecting}
                  onClick={() => void connect(option.id)}
                >
                  <Logo src={option.icon} label={option.name} size={26} />
                  <span>{option.name}</span>
                  <em>
                    {wallet.connecting
                      ? '…'
                      : isActive
                        ? 'Connected'
                        : option.needsInstall
                          ? 'Install'
                          : 'Connect'}
                  </em>
                </button>
              </li>
            )
          })}
        </ul>
      ) : (
        <div className="menu-empty">
          <p>No {FAMILY_LABEL[family]} wallet detected in this browser.</p>
          <div className="menu-links">
            {INSTALL_LINKS[family].map((link) => (
              <a key={link.href} href={link.href} target="_blank" rel="noreferrer">
                Get {link.label} ↗
              </a>
            ))}
          </div>
        </div>
      )}

      {error && <p className="menu-error">{error}</p>}
    </section>
  )
}

/** Single Connect control — all chain families live in one dropdown with per-wallet Connect buttons. */
export function WalletPills() {
  const wallets = useWallets()
  const open = useUi((s) => s.walletOpen)
  const focus = useUi((s) => s.walletFocus)
  const toggleWalletMenu = useUi((s) => s.toggleWalletMenu)
  const closeWalletMenu = useUi((s) => s.closeWalletMenu)
  const ref = useRef<HTMLDivElement>(null)

  const connected = FAMILIES.map((f) => wallets[f]).filter((w) => w.connected)
  const primary = connected[0]

  useEffect(() => {
    if (!open) return
    const onPointer = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) closeWalletMenu()
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeWalletMenu()
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open, closeWalletMenu])

  const label = (() => {
    if (connected.length === 0) return 'Connect'
    if (connected.length === 1 && primary?.address) {
      return `${FAMILY_LABEL[primary.family]} ${shortAddress(primary.address, 4, 4)}`
    }
    return `${connected.length} wallets`
  })()

  return (
    <div className="wallet-pills" ref={ref}>
      <div className="wallet-slot">
        <button
          type="button"
          className={`pill connect-trigger ${connected.length ? 'is-connected' : ''}`}
          aria-expanded={open}
          aria-haspopup="dialog"
          onClick={toggleWalletMenu}
        >
          <span className="pill-dot" aria-hidden />
          <span className="pill-value">{label}</span>
          <svg className="pill-chev" viewBox="0 0 12 12" aria-hidden>
            <path
              d="M2.5 4.5 6 8l3.5-3.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>

        {open && (
          <div className="menu connect-menu" role="dialog" aria-label="Connect wallets">
            <p className="menu-title">
              Connect wallets
              <span>MetaMask for EVM & Tron · one wallet per family</span>
            </p>

            {connected.length > 0 && (
              <div className="connect-summary">
                {connected.map((w) => (
                  <span key={w.family} className="connect-chip">
                    <Logo src={w.icon} label={FAMILY_LABEL[w.family]} size={16} />
                    {FAMILY_LABEL[w.family]}
                  </span>
                ))}
              </div>
            )}

            <div className="connect-sections">
              {FAMILIES.map((family) => (
                <FamilySection
                  key={family}
                  wallet={wallets[family]}
                  focused={focus === family}
                  onClose={closeWalletMenu}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
