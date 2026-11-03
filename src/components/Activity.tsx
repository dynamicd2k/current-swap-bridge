import type { Route, RouteExtended } from '@lifi/sdk'
import { useEffect, useRef } from 'react'
import { useFocusTrap } from '../hooks/useFocusTrap'
import { fmtAmount, fmtDuration, fmtUSD, toNumber } from '../lib/format'
import { stepLabel } from '../lib/routes'
import {
  activityIdForRoute,
  useActivity,
  type ActivityItem,
  type ActivityLink,
  type ActivityStep,
} from '../state/activity'
import { useExecution } from '../state/execution'
import { useUi } from '../state/ui'

function statusLabel(status: ActivityItem['status']) {
  if (status === 'running') return 'In progress'
  if (status === 'done') return 'Complete'
  return 'Interrupted'
}

function stepStatusLabel(status: string) {
  const key = status.toUpperCase()
  if (key === 'DONE') return 'Done'
  if (key === 'FAILED' || key === 'CANCELLED') return 'Failed'
  if (key === 'PENDING' || key === 'ACTION_REQUIRED') return 'Needs wallet'
  if (key === 'NOT_STARTED') return 'Waiting'
  return status.replace(/_/g, ' ').toLowerCase()
}

function when(ts: number) {
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(
    ts,
  )
}

function pushLink(into: ActivityLink[], seen: Set<string>, href: string | undefined, label: string) {
  if (!href || seen.has(href)) return
  seen.add(href)
  into.push({ href, label })
}

function linkLabel(type: string): string {
  if (type === 'CROSS_CHAIN') return 'Bridge tx'
  if (type === 'RECEIVING_CHAIN') return 'Destination tx'
  if (type === 'SWAP') return 'Swap tx'
  return 'View tx'
}

function snapshotLinks(route: Route | RouteExtended): ActivityLink[] {
  const explorerLinks: ActivityLink[] = []
  const explorerSeen = new Set<string>()
  for (const step of route.steps as RouteExtended['steps']) {
    const execution = step.execution
    for (const action of execution?.actions ?? []) {
      pushLink(explorerLinks, explorerSeen, action.txLink, linkLabel(action.type))
    }
    pushLink(explorerLinks, explorerSeen, execution?.internalTxLink, 'View tx')
    pushLink(explorerLinks, explorerSeen, execution?.externalTxLink, 'Bridge explorer')
  }
  return explorerLinks
}

function snapshotSteps(route: Route | RouteExtended): ActivityStep[] {
  return (route.steps as RouteExtended['steps']).map((step) => {
    const execution = step.execution
    const links: ActivityLink[] = []
    const stepSeen = new Set<string>()
    for (const action of execution?.actions ?? []) {
      pushLink(links, stepSeen, action.txLink, linkLabel(action.type))
    }
    pushLink(links, stepSeen, execution?.internalTxLink, 'View tx')
    pushLink(links, stepSeen, execution?.externalTxLink, 'Bridge explorer')
    const label = step.includedSteps?.length
      ? step.includedSteps.map((s) => stepLabel(s.type)).join(' + ')
      : stepLabel(step.type)
    return {
      label,
      tool: step.toolDetails?.name ?? step.tool,
      status: execution?.status ?? 'NOT_STARTED',
      detail: `${fmtAmount(toNumber(step.action.fromAmount, step.action.fromToken.decimals))} ${step.action.fromToken.symbol} → ${step.action.toToken.symbol}`,
      links,
    }
  })
}

export function ActivityMenu() {
  const items = useActivity((s) => s.items)
  const open = useUi((s) => s.activityOpen)
  const toggle = useUi((s) => s.toggleActivity)
  const close = useUi((s) => s.closeActivity)
  const openReceipt = useUi((s) => s.openReceipt)
  const ref = useRef<HTMLDivElement>(null)
  const live = items.filter((item) => item.status === 'running').length

  useEffect(() => {
    if (!open) return
    const onPointer = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) close()
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close()
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open, close])

  return (
    <div className="wallet-slot" ref={ref}>
      <button
        type="button"
        className={`pill activity-trigger ${open ? 'is-open' : ''}`}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={toggle}
      >
        <span className="pill-value">Activity</span>
        {live > 0 ? <span className="activity-badge is-live">{live}</span> : items.length > 0 ? <span className="activity-badge">{items.length}</span> : null}
      </button>
      {open && (
        <div className="menu activity-menu" role="dialog" aria-label="Transfer activity">
          <p className="menu-title">
            Activity
            <span>Status, fees and explorer links</span>
          </p>
          {items.length === 0 ? (
            <p className="activity-empty">Transfers you sign appear here, with explorer links you can reopen later.</p>
          ) : (
            <ul className="activity-list">
              {items.map((item) => (
                <li key={item.id}>
                  <button type="button" className="activity-row" onClick={() => openReceipt(item.id)}>
                    <span className={`activity-status is-${item.status}`}>{statusLabel(item.status)}</span>
                    <strong>
                      {item.fromAmount} {item.fromSymbol} → {item.toAmount} {item.toSymbol}
                    </strong>
                    <em>
                      {item.fromChainName} → {item.toChainName} · {when(item.startedAt)}
                      {item.explorerLinks.length > 0
                        ? ` · ${item.explorerLinks.length} explorer link${item.explorerLinks.length === 1 ? '' : 's'}`
                        : ''}
                    </em>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}

export function ReceiptSheet() {
  const receiptId = useUi((s) => s.receiptId)
  const close = useUi((s) => s.closeReceipt)
  const item = useActivity((s) => s.items.find((entry) => entry.id === receiptId))
  const execStatus = useExecution((s) => s.status)
  const execRoute = useExecution((s) => s.route)
  const execError = useExecution((s) => s.error)
  const panelRef = useRef<HTMLElement>(null)
  useFocusTrap(Boolean(receiptId && item), panelRef)

  useEffect(() => {
    if (!receiptId) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [receiptId, close])

  if (!receiptId || !item) return null

  const liveMatch = execRoute && activityIdForRoute(execRoute) === item.id ? execStatus : null
  const liveStatus = liveMatch === 'running' || liveMatch === 'failed' || liveMatch === 'done' ? liveMatch : item.status
  const steps = liveMatch && execRoute ? snapshotSteps(execRoute) : item.steps
  const explorerLinks = liveMatch && execRoute ? snapshotLinks(execRoute) : item.explorerLinks
  const liveError = liveMatch ? execError : item.error
  const canRestore = item.status !== 'done' && Boolean(item.route) && execStatus !== 'running'

  const restore = () => {
    if (!item.route || execStatus === 'running') return
    useExecution.setState({
      status: 'failed',
      route: item.route,
      error: item.error ?? 'Reconnect the source wallet, then resume.',
      ratePrompt: undefined,
    })
    close()
  }

  return (
    <div className="sheet-backdrop" onClick={close} role="presentation">
      <article
        ref={panelRef}
        className="receipt"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        aria-label="Transfer receipt"
      >
        <header className="receipt-head">
          <p className={`activity-status is-${liveStatus}`}>{statusLabel(liveStatus)}</p>
          <button type="button" className="icon-btn" onClick={close} aria-label="Close receipt">
            ×
          </button>
        </header>
        <h2>
          {item.fromAmount} {item.fromSymbol} → {item.toAmount} {item.toSymbol}
        </h2>
        <p className="receipt-story">{item.story}</p>
        {liveStatus === 'running' && (
          <p className="receipt-live">
            Confirm any open wallet prompts. You can keep quoting other pairs while this finishes.
          </p>
        )}
        <dl className="receipt-rows">
          <div>
            <dt>From</dt>
            <dd>{item.fromChainName}</dd>
          </div>
          <div>
            <dt>To</dt>
            <dd>{item.toChainName}</dd>
          </div>
          <div>
            <dt>Network fee</dt>
            <dd>{fmtUSD(item.gasUsd)}</dd>
          </div>
          <div>
            <dt>Protocol fees</dt>
            <dd>{fmtUSD(item.protocolUsd)}</dd>
          </div>
          <div>
            <dt>Current fee</dt>
            <dd>{fmtUSD(item.currentUsd)}</dd>
          </div>
          <div>
            <dt>Est. time</dt>
            <dd>{fmtDuration(item.durationSec)}</dd>
          </div>
          {item.recipient && (
            <div>
              <dt>Recipient</dt>
              <dd>
                <code>{`${item.recipient.slice(0, 7)}…${item.recipient.slice(-6)}`}</code>
              </dd>
            </div>
          )}
        </dl>
        {liveError && <p className="receipt-error">{liveError}</p>}

        {explorerLinks.length > 0 && (
          <div className="receipt-links" aria-label="Explorer links">
            {explorerLinks.map((link) => (
              <a key={link.href} href={link.href} target="_blank" rel="noreferrer">
                {link.label} ↗
              </a>
            ))}
          </div>
        )}

        {steps.length > 0 && (
          <ol className="receipt-steps">
            {steps.map((step, i) => (
              <li key={`${step.label}-${i}`}>
                <strong>
                  {step.label} <span>via {step.tool}</span>
                  <span className={`receipt-step-status is-${step.status.toLowerCase()}`}>
                    {stepStatusLabel(step.status)}
                  </span>
                </strong>
                <em>{step.detail}</em>
                {step.links.length > 0 && (
                  <p className="receipt-links">
                    {step.links.map((link) => (
                      <a key={link.href} href={link.href} target="_blank" rel="noreferrer">
                        {link.label} ↗
                      </a>
                    ))}
                  </p>
                )}
              </li>
            ))}
          </ol>
        )}

        {explorerLinks.length === 0 && steps.every((step) => step.links.length === 0) && liveStatus === 'running' && (
          <p className="receipt-when">Explorer links appear here as soon as a transaction is submitted.</p>
        )}

        <p className="receipt-when">{when(item.startedAt)}</p>
        {liveStatus !== 'done' && liveStatus !== 'running' && (
          <div className="rate-actions">
            {canRestore ? (
              <button type="button" className="btn-primary" onClick={restore}>
                Resume in ticket
              </button>
            ) : (
              <p className="receipt-error">
                {execStatus === 'running'
                  ? 'Finish or stop the transfer already in progress before resuming this one.'
                  : 'This receipt has no saved route, so it can’t be resumed.'}
              </p>
            )}
          </div>
        )}
        {liveStatus === 'done' && (
          <div className="rate-actions">
            <button type="button" className="btn-primary" onClick={close}>
              Close
            </button>
          </div>
        )}
      </article>
    </div>
  )
}
