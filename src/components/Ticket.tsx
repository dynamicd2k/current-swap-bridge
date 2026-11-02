import type { ExecutionAction, LiFiStepExtended, Route } from '@lifi/sdk'
import type { useTransfer } from '../hooks/useTransfer'
import { env } from '../lib/env'
import { fmtAmount, fmtDuration, fmtPercent, fmtUSD, toNumber } from '../lib/format'
import { describeJourney, routeEdges, routeKey, routeMetrics, stepLabel } from '../lib/routes'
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

const ACTION_LABEL: Record<string, string> = {
  PERMIT: 'Sign permit',
  NATIVE_PERMIT: 'Sign permit',
  CHECK_ALLOWANCE: 'Check allowance',
  RESET_ALLOWANCE: 'Reset allowance',
  SET_ALLOWANCE: 'Approve token spending',
  SWAP: 'Swap transaction',
  CROSS_CHAIN: 'Bridge transaction',
  RECEIVING_CHAIN: 'Waiting for destination',
}

function actionLabel(action: ExecutionAction): string {
  return ACTION_LABEL[action.type] ?? 'Processing'
}

function actionNote(action: ExecutionAction): string {
  if (action.status === 'ACTION_REQUIRED') return 'confirm in your wallet'
  return (action.substatusMessage ?? action.message ?? action.status.replace(/_/g, ' ')).toLowerCase()
}

function StatusGlyph({ status }: { status: string }) {
  if (status === 'DONE') return <span className="glyph is-done" aria-label="Done">✓</span>
  if (status === 'FAILED' || status === 'CANCELLED') return <span className="glyph is-failed" aria-label="Failed">!</span>
  if (status === 'NOT_STARTED') return <span className="glyph is-idle" aria-label="Waiting" />
  return <span className="glyph is-active" aria-label="In progress" />
}

function Timeline({ route }: { route: Route }) {
  const steps = route.steps as LiFiStepExtended[]
  return (
    <ol className="timeline">
      {steps.map((step, i) => {
        const execution = step.execution
        const status = execution?.status ?? 'NOT_STARTED'
        const actions = execution?.actions ?? []
        const label = step.includedSteps?.length
          ? step.includedSteps.map((s) => stepLabel(s.type)).join(' + ')
          : stepLabel(step.type)
        return (
          <li key={step.id ?? i} className={`tl-step is-${status.toLowerCase()}`}>
            <StatusGlyph status={status} />
            <div className="tl-body">
              <p className="tl-title">
                {label} <span>via {step.toolDetails?.name ?? step.tool}</span>
              </p>
              <p className="tl-sub">
                {fmtAmount(toNumber(step.action.fromAmount, step.action.fromToken.decimals))} {step.action.fromToken.symbol}
                {' → '}
                {step.action.toToken.symbol}
              </p>
              {actions.length > 0 && (
                <ul className="tl-procs">
                  {actions.map((action, j) => (
                    <li key={`${action.type}-${j}`} className={`is-${action.status.toLowerCase()}`}>
                      <span>{actionLabel(action)}</span>
                      <em>{actionNote(action)}</em>
                      {action.txLink && (
                        <a href={action.txLink} target="_blank" rel="noreferrer">
                          View tx ↗
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </li>
        )
      })}
    </ol>
  )
}

function Execution() {
  const { status, route, error, resume, stop, reset } = useExecution()
  if (!route) return null
  const title =
    status === 'running' ? 'Transfer in progress' : status === 'done' ? 'Transfer complete' : 'Transfer paused'
  return (
    <div className={`exec is-${status}`}>
      <div className="exec-head">
        <h3>{title}</h3>
        <p>
          {fmtAmount(toNumber(route.fromAmount, route.fromToken.decimals))} {route.fromToken.symbol} →{' '}
          {fmtAmount(toNumber(route.toAmount, route.toToken.decimals))} {route.toToken.symbol}
        </p>
      </div>
      <Timeline route={route} />
      {status === 'running' && (
        <p className="callout is-info">
          <span className="callout-mark" aria-hidden>
            i
          </span>
          <span>
            <strong>Confirm in your wallet.</strong> Keep this tab open until every prompt finishes.
          </span>
        </p>
      )}
      {error && (
        <p className={`callout ${isTronGasError(error) ? 'is-warn' : 'is-danger'}`} role="alert">
          <span className="callout-mark" aria-hidden>
            !
          </span>
          <span>
            <strong>{isTronGasError(error) ? 'Need Energy or TRX.' : 'Transfer interrupted.'}</strong> {error}
          </span>
        </p>
      )}
      <div className="exec-actions">
        {status === 'running' && (
          <button type="button" className="btn-ghost" onClick={stop}>
            Stop
          </button>
        )}
        {status === 'failed' && (
          <>
            <button type="button" className="btn-primary" onClick={resume}>
              Resume
            </button>
            <button type="button" className="btn-ghost" onClick={reset}>
              Discard
            </button>
          </>
        )}
        {status === 'done' && (
          <button type="button" className="btn-primary" onClick={reset}>
            New transfer
          </button>
        )}
      </div>
    </div>
  )
}

export function Ticket({ transfer }: { transfer: Transfer }) {
  const status = useExecution((s) => s.status)
  const start = useExecution((s) => s.start)
  const reset = useExecution((s) => s.reset)
  const error = useExecution((s) => s.error)
  const execRoute = useExecution((s) => s.route)
  const openWalletMenu = useUi((s) => s.openWalletMenu)
  const { selected, cta } = transfer

  const onCta = () => {
    if (cta.kind === 'connect' && cta.family) return openWalletMenu(cta.family)
    if (cta.kind === 'recipient' && cta.family && !transfer.walletRecipient && !transfer.usingCustomRecipient) {
      return openWalletMenu(cta.family)
    }
    if (cta.kind === 'ready' && selected) void start(selected)
  }

  const actionable =
    cta.kind === 'ready' ||
    cta.kind === 'connect' ||
    (cta.kind === 'recipient' && !transfer.walletRecipient && !transfer.usingCustomRecipient)

  // Persisted non-idle status without a route used to render an empty dark panel.
  const showExecution = status !== 'idle' && Boolean(execRoute)

  return (
    <aside className={`ticket panel-enter ${selected || showExecution ? 'is-live' : ''}`} aria-label="Transfer summary">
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
      ) : showExecution ? (
        <>
          <Execution />
          {(status === 'failed' || isTronGasError(error)) && <GasStation transfer={transfer} />}
        </>
      ) : (
        <>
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
          <GasStation transfer={transfer} />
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
              className={`btn-primary btn-cta kind-${cta.kind}`}
              disabled={!actionable}
              onClick={onCta}
            >
              {(cta.kind === 'loading' || cta.kind === 'refreshing') && <span className="spinner" aria-hidden />}
              {cta.label}
            </button>
          </div>
        </>
      )}
    </aside>
  )
}
