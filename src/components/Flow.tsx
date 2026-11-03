import { formatUnits } from '@lifi/sdk'
import type { Route } from '@lifi/sdk'
import { useEffect, useId, useRef, useState, type PropsWithChildren, type ReactNode } from 'react'
import type { useTransfer } from '../hooks/useTransfer'
import { useChain } from '../hooks/useChains'
import { isNativeToken } from '../lib/chains'
import { track } from '../lib/analytics'
import { fmtAmount, fmtDuration, fmtPercent, fmtUSD, fmtUnits, sanitizeAmount, toNumber } from '../lib/format'
import { describeJourney, routeEdges, routeKey, routeMetrics, tagRoutes, type RouteEdge } from '../lib/routes'
import { useSwap, type RouteSort } from '../state/swap'
import { useUi } from '../state/ui'
import { AssetButton } from './AssetButton'
import { GasStation } from './GasStation'
import { RecipientField } from './RecipientField'
import { RoutePath } from './RoutePath'

type Transfer = ReturnType<typeof useTransfer>

/** Scrolls errors into view without tucking the Swap/Bridge slider off-screen. */
function VisibleNotice({ className, children, role }: { className: string; children: ReactNode; role?: 'alert' }) {
  const ref = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    if (role !== 'alert') return
    ref.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [role, children])
  return (
    <p ref={ref} className={className} role={role}>
      {children}
    </p>
  )
}

function Station({ index, title, aside, children }: PropsWithChildren<{ index: number; title: string; aside?: ReactNode }>) {
  return (
    <section className="station" aria-label={title}>
      <span className="station-dot" aria-hidden>
        {index}
      </span>
      <div className="station-body">
        <header className="station-head">
          <h2>{title}</h2>
          {aside}
        </header>
        {children}
      </div>
    </section>
  )
}

function usdFromToken(amount: string, price: number): string {
  if (!amount || amount === '.' || price <= 0) return ''
  const usd = Number(amount) * price
  if (!Number.isFinite(usd) || usd === 0) return ''
  return sanitizeAmount(String(usd), 2)
}

function tokenFromUsd(usd: string, price: number, decimals: number): string {
  if (!usd || usd === '.' || price <= 0) return ''
  const token = Number(usd) / price
  if (!Number.isFinite(token) || token === 0) return ''
  return sanitizeAmount(String(token), decimals)
}

function FromStation({ transfer }: { transfer: Transfer }) {
  const { from, balance, sender, fromFamily, insufficient } = transfer
  const amount = useSwap((s) => s.amount)
  const setAmount = useSwap((s) => s.setAmount)
  const openPicker = useUi((s) => s.openPicker)
  const openWalletMenu = useUi((s) => s.openWalletMenu)
  const inputId = useId()
  const chain = useChain(from?.chainId)
  const [unit, setUnit] = useState<'token' | 'usd'>('token')
  const [usdDraft, setUsdDraft] = useState('')
  const lastTokenWrite = useRef<string>('')

  const price = Number(from?.priceUSD ?? 0)
  const hasPrice = price > 0
  const usd = amount && hasPrice ? Number(amount) * price : 0
  const balanceNum = from && balance !== undefined ? toNumber(balance, from.decimals) : undefined
  const inUsd = unit === 'usd' && hasPrice

  useEffect(() => {
    if (!hasPrice && unit === 'usd') setUnit('token')
  }, [hasPrice, unit])

  useEffect(() => {
    if (!inUsd) return
    if (lastTokenWrite.current === amount) return
    lastTokenWrite.current = amount
    setUsdDraft(usdFromToken(amount, price))
  }, [amount, price, inUsd])

  const fill = (percent: bigint) => {
    if (!from || balance === undefined) return
    let raw = (balance * percent) / 100n
    // Leave a little native token behind so the transfer can pay its own gas.
    if (percent === 100n && isNativeToken(from)) raw = (balance * 98n) / 100n
    setAmount(sanitizeAmount(formatUnits(raw, from.decimals), from.decimals))
  }

  const onAmountChange = (value: string) => {
    if (!inUsd || !from) {
      lastTokenWrite.current = sanitizeAmount(value, from?.decimals ?? 18)
      setAmount(lastTokenWrite.current)
      return
    }
    const next = sanitizeAmount(value, 2)
    setUsdDraft(next)
    const token = tokenFromUsd(next, price, from.decimals)
    lastTokenWrite.current = token
    setAmount(token)
  }

  const toggleUnit = () => {
    if (!hasPrice) return
    if (unit === 'token') {
      lastTokenWrite.current = amount
      setUsdDraft(usdFromToken(amount, price))
      setUnit('usd')
      return
    }
    setUnit('token')
  }

  return (
    <Station
      index={1}
      title={chain ? `From · ${chain.name}` : 'From'}
      aside={
        sender && balanceNum !== undefined && from ? (
          <span className="balance">
            Balance <b>{fmtAmount(balanceNum)}</b> {from.symbol}
          </span>
        ) : fromFamily ? (
          <button type="button" className="link-btn" onClick={() => openWalletMenu(fromFamily)}>
            Connect to see balance
          </button>
        ) : null
      }
    >
      <div className={`field ${insufficient ? 'is-invalid' : ''}`}>
        <div className="field-main">
          <label className="sr-only" htmlFor={inputId}>
            {inUsd ? 'Amount to send in USD' : 'Amount to send'}
          </label>
          <div className="amount-line">
            {inUsd && (
              <span className="amount-prefix" aria-hidden>
                $
              </span>
            )}
            <input
              id={inputId}
              className="amount-input"
              inputMode="decimal"
              placeholder={inUsd ? '0.00' : '0'}
              value={inUsd ? usdDraft : amount}
              onChange={(e) => onAmountChange(e.target.value)}
              autoComplete="off"
              spellCheck={false}
            />
          </div>
          {hasPrice ? (
            <button
              type="button"
              className="unit-switch"
              onClick={toggleUnit}
              title={inUsd ? 'Enter in crypto' : 'Enter in USD'}
            >
              {inUsd
                ? `${amount ? fmtAmount(Number(amount)) : '0'} ${from?.symbol ?? ''}`
                : usd > 0
                  ? fmtUSD(usd)
                  : '$0.00'}
              <span aria-hidden>⇄</span>
            </button>
          ) : (
            <p className="field-sub">$0.00</p>
          )}
        </div>
        <AssetButton token={from} onClick={() => openPicker('from')} label="Choose asset to send" />
      </div>

      {balanceNum !== undefined && balanceNum > 0 && (
        <div className="quick" role="group" aria-label="Quick amounts">
          {[25n, 50n, 75n].map((p) => (
            <button key={p.toString()} type="button" onClick={() => fill(p)}>
              {p.toString()}%
            </button>
          ))}
          <button type="button" onClick={() => fill(100n)} title="Leaves a little for network fees">
            Max
          </button>
        </div>
      )}

      {insufficient && (
        <p className="callout is-danger" role="alert">
          <span className="callout-mark" aria-hidden>
            !
          </span>
          <span>
            <strong>Insufficient balance.</strong> You need more {from?.symbol} in the connected wallet, or lower the
            amount.
          </span>
        </p>
      )}
    </Station>
  )
}

function ToStation({ transfer }: { transfer: Transfer }) {
  const { to, selected, isLoading, amountRaw, from } = transfer
  const openPicker = useUi((s) => s.openPicker)
  const chain = useChain(to?.chainId)

  const out = selected && to ? fmtUnits(selected.toAmount, to.decimals) : undefined
  const outUsd = selected ? Number(selected.toAmountUSD) : undefined
  const inUsd = selected ? Number(selected.fromAmountUSD) : undefined
  const delta = outUsd !== undefined && inUsd ? (outUsd - inUsd) / inUsd : undefined

  return (
    <Station index={2} title={chain ? `To · ${chain.name}` : 'To'}>
      <div className="field">
        <div className="field-main">
          {isLoading ? (
            <span className="sk sk-number" aria-label="Loading quote" />
          ) : (
            <p className={`amount-out ${out ? 'has-value' : ''}`} key={out} aria-live="polite">
              {out ?? '0'}
            </p>
          )}
          <p className="field-sub">
            {outUsd !== undefined ? (
              <>
                {fmtUSD(outUsd)}
                {delta !== undefined && Math.abs(delta) >= 0.0005 && (
                  <span className={`delta ${delta < 0 ? 'is-neg' : 'is-pos'}`}>
                    {delta > 0 ? '+' : '−'}
                    {Math.abs(delta * 100).toFixed(2)}%
                  </span>
                )}
              </>
            ) : amountRaw && from ? (
              'Estimating…'
            ) : (
              '$0.00'
            )}
          </p>
        </div>
        <AssetButton token={to} onClick={() => openPicker('to')} label="Choose asset to receive" />
      </div>
      <RecipientField transfer={transfer} />
    </Station>
  )
}

const SORTS: { id: RouteSort; label: string }[] = [
  { id: 'best', label: 'Best' },
  { id: 'fast', label: 'Fastest' },
  { id: 'cheap', label: 'Cheapest' },
]

function RouteCard({
  route,
  tags,
  selected,
  edge,
  onSelect,
  index,
}: {
  route: Route
  tags: string[]
  selected: boolean
  edge?: RouteEdge
  onSelect: () => void
  index: number
}) {
  const m = routeMetrics(route)
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      className={`route-card ${selected ? 'is-selected' : ''}`}
      style={{ animationDelay: `${index * 55}ms` }}
      onClick={onSelect}
    >
      <span className="route-radio" aria-hidden />
      <div className="route-top">
        <div className="route-out">
          <span className="route-num">{fmtAmount(m.out)}</span>
          <span className="route-sym">{route.toToken.symbol}</span>
        </div>
        <div className="route-tags">
          {tags.map((tag) => (
            <span key={tag} className={`tag tag-${tag.toLowerCase().replace(' ', '-')}`}>
              {tag}
            </span>
          ))}
        </div>
      </div>

      <p className="route-story">{describeJourney(route)}</p>
      {(edge?.usdAheadOfNext ?? 0) > 0.05 ||
      (edge?.usdBehindBest ?? 0) > 0.05 ||
      (edge?.secAheadOfSlowest ?? 0) >= 30 ||
      m.priceImpact >= 0.005 ? (
        <p className="route-edge">
          {edge && edge.usdAheadOfNext > 0.05 && <span className="is-gain">+{fmtUSD(edge.usdAheadOfNext)} vs next</span>}
          {edge && edge.usdBehindBest > 0.05 && <span className="is-loss">−{fmtUSD(edge.usdBehindBest)} vs best</span>}
          {edge && edge.secAheadOfSlowest >= 30 && edge.secBehindFastest < 15 && (
            <span className="is-gain">saves {fmtDuration(edge.secAheadOfSlowest)}</span>
          )}
          {edge && edge.secBehindFastest >= 30 && <span> +{fmtDuration(edge.secBehindFastest)}</span>}
          {m.priceImpact >= 0.005 && <span>Impact {fmtPercent(m.priceImpact)}</span>}
        </p>
      ) : null}

      <div className="route-meta">
        <span title="Estimated time">{fmtDuration(m.durationSec)}</span>
        <span title="Network fee">Gas {fmtUSD(m.gasUsd)}</span>
        <span title="Protocol and bridge fees">Fee {fmtUSD(m.protocolUsd)}</span>
        {m.currentUsd >= 0.01 && <span title="Current app fee">App {fmtUSD(m.currentUsd)}</span>}
        <span className="route-usd">≈ {fmtUSD(m.outUsd)}</span>
      </div>

      <RoutePath route={route} />
    </button>
  )
}

function RouteStation({ transfer }: { transfer: Transfer }) {
  const { routes, selected, isLoading, isUpdating, error, from, to, amountRaw } = transfer
  const sort = useSwap((s) => s.sort)
  const setSort = useSwap((s) => s.setSort)
  const setSelectedKey = useSwap((s) => s.setSelectedKey)

  const tags = tagRoutes(routes)
  const edges = routeEdges(routes)
  const selectedId = selected ? routeKey(selected) : undefined

  let body: ReactNode
  if (!from || !to) {
    body = <VisibleNotice className="empty">Pick what you’re sending and what you want to receive.</VisibleNotice>
  } else if (!amountRaw) {
    body = <VisibleNotice className="empty">Enter an amount and every available route appears here, ranked.</VisibleNotice>
  } else if (isLoading) {
    body = (
      <div className="route-skeletons" aria-label="Finding routes">
        {[0, 1, 2].map((i) => (
          <div className="route-card is-skeleton" key={i} style={{ animationDelay: `${i * 90}ms` }}>
            <span className="sk sk-line" style={{ width: '46%' }} />
            <span className="sk sk-line" style={{ width: '72%' }} />
            <span className="sk sk-line" style={{ width: '58%' }} />
          </div>
        ))}
      </div>
    )
  } else if (routes.length === 0) {
    const rateLimited = /429|403|rate limit/i.test(error?.message ?? '')
    const isError = Boolean(error)
    body = (
      <VisibleNotice className={`callout ${isError ? 'is-danger' : 'is-warn'}`} role="alert">
        <span className="callout-mark" aria-hidden>
          {isError ? '!' : '⚠'}
        </span>
        <span>
          <strong>{rateLimited ? 'Temporarily rate-limited.' : isError ? 'Routing failed.' : 'No route found.'}</strong>{' '}
          {rateLimited
            ? 'Wait a minute and try again — LI.FI is throttling requests right now.'
            : error?.message
              ? error.message
              : 'Try a larger amount, a different pair, or another destination chain.'}
        </span>
      </VisibleNotice>
    )
  } else {
    body = (
      <div className={`route-list ${isUpdating ? 'is-updating' : ''}`} role="radiogroup" aria-label="Available routes">
        {routes.map((route, i) => {
          const key = routeKey(route)
          return (
            <RouteCard
              key={key}
              route={route}
              tags={tags.get(key) ?? []}
              selected={key === selectedId}
              edge={edges.get(key)}
              onSelect={() => {
                if (key !== selectedId) {
                  track('route_selected', { outUsd: Math.round(routeMetrics(route).outUsd * 100) / 100 })
                }
                setSelectedKey(key)
              }}
              index={i}
            />
          )
        })}
      </div>
    )
  }

  return (
    <Station
      index={3}
      title="Route"
      aside={
        routes.length > 1 ? (
          <div className="segmented" role="group" aria-label="Sort routes">
            {SORTS.map((s) => (
              <button
                key={s.id}
                type="button"
                className={sort === s.id ? 'is-active' : ''}
                aria-pressed={sort === s.id}
                onClick={() => setSort(s.id)}
              >
                {s.label}
              </button>
            ))}
          </div>
        ) : isUpdating && amountRaw ? (
          <span className="status">Updating…</span>
        ) : null
      }
    >
      {body}
    </Station>
  )
}

export function Flow({ transfer, locked = false }: { transfer: Transfer; locked?: boolean }) {
  const flip = useSwap((s) => s.flip)
  return (
    <div className="flow" data-locked={locked ? 'true' : undefined}>
      <FromStation transfer={transfer} />
      <div className="flip-row">
        <button type="button" className="flip" onClick={flip} aria-label="Swap direction" title="Swap direction">
          <svg viewBox="0 0 20 20" aria-hidden>
            <path d="M6 3v13m0 0-3-3m3 3 3-3M14 17V4m0 0-3 3m3-3 3 3" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>
      <ToStation transfer={transfer} />
      <RouteStation transfer={transfer} />
      {!locked && (transfer.fromFamily === 'TVM' || transfer.toFamily === 'TVM') && (
        <GasStation transfer={transfer} />
      )}
    </div>
  )
}
