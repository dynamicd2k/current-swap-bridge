import { ChainId } from '@lifi/sdk'
import { useMemo } from 'react'
import type { useTransfer } from '../hooks/useTransfer'
import { useChain } from '../hooks/useChains'
import { useChainTokens } from '../hooks/useTokens'
import { fmtDuration, fmtUSD } from '../lib/format'
import { routeKey, routeMetrics } from '../lib/routes'
import { ChainLogo } from './Logos'

type Transfer = ReturnType<typeof useTransfer>

const W = 600
const H = 240
const P0 = { x: 78, y: 120 }
const P3 = { x: 522, y: 120 }
const OFFSETS = [0, -52, 48, -88]

function cubic(t: number, offset: number) {
  const p1 = { x: 215, y: P0.y + offset }
  const p2 = { x: 385, y: P3.y - offset }
  const mt = 1 - t
  return {
    x: mt ** 3 * P0.x + 3 * mt ** 2 * t * p1.x + 3 * mt * t ** 2 * p2.x + t ** 3 * P3.x,
    y: mt ** 3 * P0.y + 3 * mt ** 2 * t * p1.y + 3 * mt * t ** 2 * p2.y + t ** 3 * P3.y,
  }
}

function pathFor(offset: number) {
  return `M ${P0.x} ${P0.y} C 215 ${P0.y + offset}, 385 ${P3.y - offset}, ${P3.x} ${P3.y}`
}

function toolsOf(route: Transfer['routes'][number]) {
  const names: string[] = []
  for (const step of route.steps) {
    const parts = step.includedSteps?.length ? step.includedSteps : [step]
    for (const part of parts) {
      const name = part.toolDetails?.name ?? part.tool
      if (/fee/i.test(name)) continue
      if (!names.includes(name)) names.push(name)
    }
  }
  return names.slice(0, 3)
}

/**
 * The signature visual: every quote becomes a glowing arc between two chain
 * planets. The selected route burns brightest; tools sit along its path.
 */
export function RouteMap({ transfer }: { transfer: Transfer }) {
  const { from, to, routes, selected, amountRaw, isLoading, error } = transfer
  const fromChain = useChain(from?.chainId)
  const toChain = useChain(to?.chainId)
  const selectedKey = selected ? routeKey(selected) : undefined

  const arcs = useMemo(
    () =>
      routes.slice(0, 4).map((route, i) => ({
        route,
        key: routeKey(route),
        offset: OFFSETS[i] ?? 0,
      })),
    [routes],
  )

  const selectedArc = arcs.find((a) => a.key === selectedKey) ?? arcs[0]
  const tools = selected ? toolsOf(selected) : []

  const metrics = routes.map(routeMetrics)
  const bestOut = metrics.length ? Math.max(...metrics.map((m) => m.outUsd)) : 0
  const fastest = metrics.length ? Math.min(...metrics.map((m) => m.durationSec)) : 0

  let head = 'Ready when you are'
  let hint: string | null = 'Pick assets and an amount — routes light up here.'
  if (!from || !to) {
    head = 'Awaiting a pair'
    hint = 'Choose what you’re sending and what you want to receive.'
  } else if (!amountRaw) {
    head = 'Awaiting an amount'
    hint = 'Enter an amount — routes light up here as they’re found.'
  } else if (isLoading && !routes.length) {
    head = 'Scanning the route universe'
    hint = 'Comparing bridges and DEX routes…'
  } else if (error && !routes.length) {
    head = 'Orbit interrupted'
    hint = 'Couldn’t reach routing right now. Try again in a moment.'
  } else if (!routes.length) {
    head = 'No routes in range'
    hint = 'Try a different amount or pair.'
  } else {
    head = `${routes.length} routes in orbit`
    hint = null
  }

  return (
    <div className="routemap" aria-label="Live route constellation">
      <div className="routemap-head">
        <span className={`live-dot${error && !routes.length ? ' is-warn' : ''}`} aria-hidden />
        <span>{head}</span>
        {routes.length > 0 && (
          <span className="routemap-stats">
            Best {fmtUSD(bestOut)} · Fastest {fmtDuration(fastest)}
          </span>
        )}
      </div>

      <div className="routemap-canvas">
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden>
          <defs>
            <linearGradient id="arc-selected" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#5b3df5" />
              <stop offset="55%" stopColor="#c13df5" />
              <stop offset="100%" stopColor="#ff6b4a" />
            </linearGradient>
          </defs>

          {arcs.length === 0 && <path d={pathFor(-40)} className="arc arc-idle" />}
          {arcs.map((arc) => (
            <path
              key={arc.key}
              d={pathFor(arc.offset)}
              className={`arc ${arc.key === selectedArc?.key ? 'arc-on' : 'arc-off'}`}
            />
          ))}
          {selectedArc && <circle r="5" className="arc-pulse" cx={cubic(0.5, selectedArc.offset).x} cy={cubic(0.5, selectedArc.offset).y} />}
        </svg>

        <div className="planet planet-from">
          <span className="planet-ring">
            <ChainLogo chain={fromChain} size={44} />
          </span>
          <strong>{from?.symbol ?? '—'}</strong>
          <small>{fromChain?.name ?? 'Pick a token'}</small>
        </div>

        <div className="planet planet-to">
          <span className="planet-ring">
            <ChainLogo chain={toChain} size={44} />
          </span>
          <strong>{to?.symbol ?? '—'}</strong>
          <small>{toChain?.name ?? 'Pick a token'}</small>
        </div>

        {selectedArc &&
          tools.map((tool, i) => {
            const t = [0.32, 0.5, 0.68][i] ?? 0.5
            const point = cubic(t, selectedArc.offset)
            return (
              <span
                key={tool}
                className="orbit-tool"
                style={{
                  left: `${(point.x / W) * 100}%`,
                  top: `${(point.y / H) * 100}%`,
                  transform: 'translate(-50%, -145%)',
                }}
              >
                {tool}
              </span>
            )
          })}

        {hint && <p className="routemap-hint">{hint}</p>}
      </div>
    </div>
  )
}

/** A slow price ribbon — defaults to Ethereum markets when nothing is selected yet. */
export function PriceTicker({ transfer }: { transfer: Transfer }) {
  const chainId = transfer.from?.chainId ?? ChainId.ETH
  const tokens = useChainTokens(chainId)
  const items = (tokens.data ?? []).slice(0, 12)
  const placeholders = ['ETH', 'USDT', 'USDC', 'WBTC', 'LINK', 'UNI', 'AAVE', 'stETH']
  const row = (hidden: boolean) => (
    <div className="ticker-row" aria-hidden={hidden}>
      {items.length
        ? items.map((t) => (
            <span key={`${t.chainId}:${t.address}`} className="ticker-item">
              <b>{t.symbol}</b> {fmtUSD(Number(t.priceUSD))}
            </span>
          ))
        : placeholders.map((symbol) => (
            <span key={symbol} className="ticker-item is-loading">
              <b>{symbol}</b> ···
            </span>
          ))}
    </div>
  )
  return (
    <div className="ticker" aria-label="Live prices">
      <span className="ticker-label">
        <span className="live-dot" aria-hidden />
        Markets
      </span>
      <div className="ticker-track">
        {row(false)}
        {row(true)}
      </div>
    </div>
  )
}
