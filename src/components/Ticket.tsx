import type { Route } from '@lifi/sdk'
import { FAMILY_LABEL, familyOf } from '../lib/chains'
import type { useTransfer } from '../hooks/useTransfer'
import { env } from '../lib/env'
import { fmtAmount, fmtDuration, fmtPercent, fmtUSD, toNumber } from '../lib/format'
import { describeJourney, routeEdges, routeKey, routeMetrics } from '../lib/routes'
import { activityIdForRoute } from '../state/activity'
import { useExecution } from '../state/execution'
import { useSwap } from '../state/swap'
import { useUi } from '../state/ui'
import { GasStation } from './GasStation'
import { RoutePath } from './RoutePath'
import { isTronGasError } from '../lib/tronGas'

type Transfer = ReturnType<typeof useTransfer>

const SLIPPAGES = [0.001, 0.005, 0.01, 0.03]

function Row({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="row" title={hint}>
      <span className="row-label">{label}</span>
      <span className="row-value">{value}</span>
    </div>
  )
}

function Summary({ route, transfer }: { route: Route; transfer: Transfer }) {
  const m = routeMetrics(route)
  const inAmount = toNumber(route.fromAmount, route.fromToken.decimals)
  const rate = inAmount > 0 ? m.out / inAmount : 0
  const crossChain = route.fromChainId !== route.toChainId
  const edge = routeEdges(transfer.routes).get(m.key)
  const vsNext = edge && edge.usdAheadOfNext > 0.05
  const vsBest = edge && edge.usdBehindBest > 0.05
  const timeSaved = edge && edge.secAheadOfSlowest >= 30 && edge.secBehindFastest < 15

  return (
    <>
      <p className="ticket-story">{describeJourney(route)}</p>
      <div className="ticket-path">
        <RoutePath route={route} />
      </div>
      {(vsNext || vsBest || timeSaved) && (
        <p className="ticket-edge">
          {vsNext && <>Best by {fmtUSD(edge.usdAheadOfNext)}</>}
          {vsBest && <>{fmtUSD(edge.usdBehindBest)} less than the best quote</>}
          {timeSaved && (
            <>
              {(vsNext || vsBest) && ' · '}
              saves {fmtDuration(edge.secAheadOfSlowest)} vs the slowest
            </>
          )}
        </p>
      )}

      <div className="rows">
        <Row
          label="You pay"
          value={
            <>
              {fmtAmount(inAmount)} {route.fromToken.symbol}
            </>
          }
        />
        <Row
          label="You receive"
          value={
            <b className="accent">
              {fmtAmount(m.out)} {route.toToken.symbol}
            </b>
          }
        />
        <Row
          label="Guaranteed minimum"
          hint="If the price moves beyond your slippage, the transfer reverts or you receive at least this."
          value={`${fmtAmount(m.outMin)} ${route.toToken.symbol}`}
        />
        <Row
          label="Rate"
          value={`1 ${route.fromToken.symbol} ≈ ${fmtAmount(rate)} ${route.toToken.symbol}`}
        />
        <Row
          label="Price impact"
          hint="Difference between the USD you send and the USD you receive, before network gas."
          value={m.priceImpact <= 0 ? 'None' : fmtPercent(m.priceImpact)}
        />
        <Row label="Network fee" value={fmtUSD(m.gasUsd)} />
        <Row
          label="Protocol fees"
          hint="DEX, bridge and LI.FI costs on this route."
          value={fmtUSD(m.protocolUsd)}
        />
        <Row
          label="Current fee"
          hint={
            env.feeLabel
              ? `Current takes ${env.feeLabel} on this transfer, collected through LI.FI.`
              : 'No app fee on this transfer.'
          }
          value={fmtUSD(m.currentUsd)}
        />
        <Row label={crossChain ? 'Bridge time' : 'Est. time'} value={fmtDuration(m.durationSec)} />
        {transfer.recipient && (
          <Row
            label="Recipient"
            value={<code className="addr">{`${transfer.recipient.slice(0, 7)}…${transfer.recipient.slice(-6)}`}</code>}
          />
        )}
      </div>
    </>
  )
}

function SlippageControl() {
  const slippage = useSwap((s) => s.slippage)
  const setSlippage = useSwap((s) => s.setSlippage)
  return (
    <div className="slippage">
      <span>Max slippage</span>
      <div className="segmented" role="group" aria-label="Maximum slippage">
        {SLIPPAGES.map((value) => (
          <button
            key={value}
            type="button"
            className={slippage === value ? 'is-active' : ''}
            aria-pressed={slippage === value}
            onClick={() => setSlippage(value)}
          >
            {(value * 100).toString()}%
          </button>
        ))}
      </div>
    </div>
  )
}

/** Compact status so the composer stays free while a transfer runs. Full detail lives in Activity. */
function TransferWatch({ transfer }: { transfer: Transfer }) {
  const status = useExecution((s) => s.status)
  const route = useExecution((s) => s.route)
  const error = useExecution((s) => s.error)
  const resume = useExecution((s) => s.resume)
  const stop = useExecution((s) => s.stop)
  const reset = useExecution((s) => s.reset)
  const openWalletMenu = useUi((s) => s.openWalletMenu)
  const openReceipt = useUi((s) => s.openReceipt)

  if (status === 'idle' || !route) return null

  const fromFamily = familyOf(route.fromChainId)
  const sourceConnected = transfer.wallets[fromFamily].connected
  const title =
    status === 'running' ? 'Transfer in progress' : status === 'done' ? 'Transfer complete' : 'Transfer interrupted'
  const pair = `${fmtAmount(toNumber(route.fromAmount, route.fromToken.decimals))} ${route.fromToken.symbol} → ${fmtAmount(toNumber(route.toAmount, route.toToken.decimals))} ${route.toToken.symbol}`

  return (
    <div className={`transfer-watch is-${status}`}>
      <div className="transfer-watch-copy">
        <strong>{title}</strong>
        <span>{pair}</span>
        {error && <em>{error}</em>}
        {status === 'running' && <em>Confirm prompts in your wallet. Details stay under Activity.</em>}
      </div>
      <div className="transfer-watch-actions">
        <button type="button" className="btn-ghost" onClick={() => openReceipt(activityIdForRoute(route))}>
          Open Activity
        </button>
        {status === 'running' && (
          <button type="button" className="btn-ghost" onClick={stop}>
            Stop
          </button>
        )}
        {status === 'failed' &&
          (sourceConnected ? (
            <button type="button" className="btn-primary" onClick={resume}>
              Resume
            </button>
          ) : (
            <button type="button" className="btn-primary" onClick={() => openWalletMenu(fromFamily)}>
              Connect {FAMILY_LABEL[fromFamily]}
            </button>
          ))}
        {(status === 'failed' || status === 'done') && (
          <button type="button" className="btn-ghost" onClick={reset}>
            Dismiss
          </button>
        )}
      </div>
      {status === 'failed' && isTronGasError(error) && <GasStation transfer={transfer} />}
    </div>
  )
}

export function Ticket({ transfer }: { transfer: Transfer }) {
  const status = useExecution((s) => s.status)
  const start = useExecution((s) => s.start)
  const reset = useExecution((s) => s.reset)
  const execRoute = useExecution((s) => s.route)
  const openWalletMenu = useUi((s) => s.openWalletMenu)
  const openReceipt = useUi((s) => s.openReceipt)
  const { selected, cta } = transfer

  const onCta = () => {
    if (status === 'running' && execRoute) {
      openReceipt(activityIdForRoute(execRoute))
      return
    }
    if (cta.kind === 'connect' && cta.family) return openWalletMenu(cta.family)
    if (cta.kind === 'recipient' && cta.family && !transfer.walletRecipient && !transfer.usingCustomRecipient) {
      return openWalletMenu(cta.family)
    }
    if (cta.kind === 'ready' && selected) {
      const id = activityIdForRoute(selected)
      void start(selected)
      openReceipt(id)
    }
  }

  const busy = status === 'running'
  const actionable =
    !busy &&
    (cta.kind === 'ready' ||
      cta.kind === 'connect' ||
      (cta.kind === 'recipient' && !transfer.walletRecipient && !transfer.usingCustomRecipient))

  return (
    <aside className={`ticket panel-enter ${selected || status !== 'idle' ? 'is-live' : ''}`} aria-label="Transfer summary">
      <div className="ticket-glow" aria-hidden />
      <div className="ticket-notch" aria-hidden />
      {status !== 'idle' && !execRoute ? (
        <>
          <header className="ticket-head">
            <p className="eyebrow">Itinerary</p>
            <h2>Session cleared</h2>
          </header>
          <p className="ticket-empty">
            A previous transfer snapshot was incomplete. Start a new quote when you are ready.
          </p>
          <div className="cta-dock">
            <button type="button" className="btn-primary btn-cta" onClick={reset}>
              New transfer
            </button>
          </div>
        </>
      ) : (
        <>
          <TransferWatch transfer={transfer} />
          <div className="ticket-scroll">
            <header className="ticket-head">
              <p className="eyebrow">Itinerary</p>
              <h2>{selected ? 'Your transfer' : 'Nothing queued yet'}</h2>
            </header>
            {selected ? (
              <Summary key={routeKey(selected)} route={selected} transfer={transfer} />
            ) : (
              <p className="ticket-empty">
                Your route, fees and timing will be laid out here before you sign anything.
              </p>
            )}
          </div>
          <div className="cta-dock">
            {selected && <SlippageControl />}
            {(cta.kind === 'insufficient' || cta.kind === 'error' || cta.kind === 'noroute' || cta.kind === 'gas') && (
              <p
                className={`callout ${cta.kind === 'insufficient' || cta.kind === 'error' ? 'is-danger' : 'is-warn'}`}
                role="alert"
              >
                <span className="callout-mark" aria-hidden>
                  {cta.kind === 'noroute' ? '⚠' : '!'}
                </span>
                <span>
                  <strong>
                    {cta.kind === 'insufficient'
                      ? 'Not enough balance.'
                      : cta.kind === 'gas'
                        ? 'Need Energy or TRX.'
                        : cta.kind === 'error'
                          ? 'Something went wrong.'
                          : 'No route available.'}
                  </strong>{' '}
                  {cta.label}
                </span>
              </p>
            )}
            <button
              type="button"
              className={`btn-primary btn-cta kind-${busy ? 'refreshing' : cta.kind}`}
              disabled={!actionable && !busy}
              onClick={onCta}
            >
              {(cta.kind === 'loading' || cta.kind === 'refreshing') && !busy && <span className="spinner" aria-hidden />}
              {busy ? 'View transfer in Activity' : cta.label}
            </button>
          </div>
        </>
      )}
    </aside>
  )
}
