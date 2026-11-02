import type { Token } from '@lifi/sdk'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useChains } from '../hooks/useChains'
import { tokenKey, useChainTokens, useTokenBalances, useTokenByAddress } from '../hooks/useTokens'
import { useWallets } from '../hooks/useWallets'
import { familyOf, isNativeToken } from '../lib/chains'
import { FIAT_CURRENCIES, FIAT_LIST } from '../lib/fiat'
import { fmtUSD, fmtUnits, toNumber } from '../lib/format'
import { useSwap } from '../state/swap'
import { useUi } from '../state/ui'
import { ChainLogo, TokenLogo } from './Logos'

const VISIBLE_LIMIT = 80

export function AssetPicker() {
  const side = useUi((s) => s.picker)
  const closePicker = useUi((s) => s.closePicker)
  const from = useSwap((s) => s.from)
  const to = useSwap((s) => s.to)
  const setFrom = useSwap((s) => s.setFrom)
  const setTo = useSwap((s) => s.setTo)

  const current = side === 'from' ? from : to
  const [picked, setChainId] = useState<number | undefined>()
  const [query, setQuery] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)

  const chains = useChains()
  const chainId = picked ?? current?.chainId ?? chains.data?.[0]?.id
  const wallets = useWallets()
  const tokens = useChainTokens(chainId)
  const lookup = useTokenByAddress(chainId, query)

  // Reset local state whenever the picker opens.
  useEffect(() => {
    if (!side) return
    setChainId(undefined)
    setQuery('')
    const id = window.setTimeout(() => searchRef.current?.focus(), 50)
    return () => window.clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [side])

  useEffect(() => {
    if (!side) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closePicker()
    }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [side, closePicker])

  const family = chainId !== undefined ? familyOf(chainId) : undefined
  const address = family ? wallets[family].address : undefined

  const filtered = useMemo(() => {
    const all = tokens.data ?? []
    const raw = query.trim()
    const q = raw.toLowerCase()
    if (q) {
      return all.filter(
        (t) =>
          t.symbol.toLowerCase().includes(q) ||
          t.name.toLowerCase().includes(q) ||
          // Exact match preserves Base58 case for Solana/Tron; EVM also matches via lowercase.
          t.address === raw ||
          t.address.toLowerCase() === q,
      )
    }
    // Without a query, hide unverified long-tail tokens when enough verified ones exist.
    // Always keep the native gas token even if LI.FI marks it unverified (e.g. SOL).
    const verified = all.filter((t) => t.verificationStatus === 'verified' || isNativeToken(t))
    return verified.length >= 8 ? verified : all
  }, [tokens.data, query])

  const visible = useMemo<Token[]>(() => {
    const list: Token[] = filtered.slice(0, VISIBLE_LIMIT)
    const extra = lookup.data
    if (extra && !list.some((t) => tokenKey(t) === tokenKey(extra))) list.unshift(extra)
    return list
  }, [filtered, lookup.data])

  const balances = useTokenBalances(address, visible.slice(0, 40))

  // Held tokens float to the top once balances load.
  const ordered = useMemo(() => {
    const map = balances.data
    if (!map || map.size === 0) return visible
    const held = (t: Token) => (map.get(tokenKey(t)) ?? 0n) > 0n
    return [...visible].sort((a, b) => Number(held(b)) - Number(held(a)))
  }, [visible, balances.data])

  if (!side) return null

  const choose = (token: Token) => {
    if (side === 'from') setFrom(token)
    else setTo(token)
    closePicker()
  }

  const chain = chains.data?.find((c) => c.id === chainId)

  return (
    <div className="sheet-backdrop" onPointerDown={(e) => e.target === e.currentTarget && closePicker()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={side === 'from' ? 'Choose asset to send' : 'Choose asset to receive'}>
        <header className="sheet-head">
          <div>
            <p className="eyebrow">{side === 'from' ? 'You send' : 'You receive'}</p>
            <h2>Choose an asset</h2>
          </div>
          <button type="button" className="icon-btn" onClick={closePicker} aria-label="Close">
            ✕
          </button>
        </header>

        <div className="sheet-body">
          <nav className="chain-rail" aria-label="Networks">
            {chains.data?.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`chain-item ${c.id === chainId ? 'is-active' : ''}`}
                onClick={() => {
                  setChainId(c.id)
                  setQuery('')
                }}
                aria-pressed={c.id === chainId}
              >
                <ChainLogo chain={c} size={26} />
                <span>{c.name}</span>
              </button>
            ))}
          </nav>

          <section className="token-pane">
            <label className="search">
              <span className="sr-only">Search tokens</span>
              <input
                ref={searchRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Search ${chain?.name ?? 'tokens'} by name or paste an address`}
                spellCheck={false}
                autoComplete="off"
              />
            </label>

            {side === 'to' && (
              <aside className="fiat-soon" aria-label={`Cash-out to ${FIAT_LIST} coming soon`}>
                <div className="fiat-soon-head">
                  <span className="fiat-soon-tag">Coming soon</span>
                  <strong>Cash out to {FIAT_LIST}</strong>
                </div>
                <p>Bank payout in US Dollar, UAE Dirham or Indian Rupee. Not live in this build.</p>
                <ul>
                  {FIAT_CURRENCIES.map((fiat) => (
                    <li key={fiat.code}>
                      <button type="button" className="fiat-soon-chip" disabled title={`${fiat.name} · ${fiat.region}`}>
                        <span>{fiat.code}</span>
                        <small>{fiat.name}</small>
                      </button>
                    </li>
                  ))}
                </ul>
              </aside>
            )}

            <ul className="token-list">
              {tokens.isLoading &&
                Array.from({ length: 7 }, (_, i) => (
                  <li key={i} className="token-row is-skeleton">
                    <span className="sk sk-circle" />
                    <span className="sk sk-line" />
                  </li>
                ))}

              {!tokens.isLoading && ordered.length === 0 && (
                <li className="token-empty">
                  {lookup.isFetching ? 'Looking up that address…' : 'No assets match your search.'}
                </li>
              )}

              {ordered.map((token) => {
                const balance = balances.data?.get(tokenKey(token))
                const amount = balance !== undefined ? toNumber(balance, token.decimals) : undefined
                const selected = current && tokenKey(current) === tokenKey(token)
                return (
                  <li key={tokenKey(token)}>
                    <button
                      type="button"
                      className={`token-row ${selected ? 'is-selected' : ''}`}
                      onClick={() => choose(token)}
                    >
                      <TokenLogo token={token} size={36} badge={false} />
                      <span className="token-meta">
                        <strong>{token.symbol}</strong>
                        <small>{token.name}</small>
                      </span>
                      <span className="token-bal">
                        {balance !== undefined && balance > 0n ? (
                          <>
                            <strong>{fmtUnits(balance, token.decimals)}</strong>
                            <small>{fmtUSD((amount ?? 0) * Number(token.priceUSD))}</small>
                          </>
                        ) : (
                          <small>{fmtUSD(Number(token.priceUSD))}</small>
                        )}
                      </span>
                    </button>
                  </li>
                )
              })}

              {filtered.length > VISIBLE_LIMIT && (
                <li className="token-empty">Showing top {VISIBLE_LIMIT}. Search to narrow down.</li>
              )}
            </ul>
          </section>
        </div>
      </div>
    </div>
  )
}
