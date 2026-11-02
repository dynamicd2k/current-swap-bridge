import { useEffect, useRef } from 'react'
import { fmtDuration, fmtUSD } from '../lib/format'
import { useActivity, type ActivityItem } from '../state/activity'
import { useUi } from '../state/ui'

function statusLabel(status: ActivityItem['status']) {
  if (status === 'running') return 'In progress'
  if (status === 'done') return 'Complete'
  return 'Interrupted'
}

function when(ts: number) {
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(
    ts,
  )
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
            <span>Receipts stay in this browser</span>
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

  useEffect(() => {
    if (!receiptId) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [receiptId, close])

  if (!receiptId || !item) return null

  return (
    <div className="sheet-backdrop" onClick={close} role="presentation">
      <article className="receipt" onClick={(event) => event.stopPropagation()} aria-label="Transfer receipt">
        <header className="receipt-head">
          <p className={`activity-status is-${item.status}`}>{statusLabel(item.status)}</p>
          <button type="button" className="icon-btn" onClick={close} aria-label="Close receipt">
            ×
          </button>
        </header>
        <h2>
          {item.fromAmount} {item.fromSymbol} → {item.toAmount} {item.toSymbol}
        </h2>
        <p className="receipt-story">{item.story}</p>
        <dl className="receipt-rows">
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
        {item.error && <p className="receipt-error">{item.error}</p>}
        {item.steps.length > 0 && (
          <ol className="receipt-steps">
            {item.steps.map((step, i) => (
              <li key={`${step.label}-${i}`}>
                <strong>
                  {step.label} <span>via {step.tool}</span>
                </strong>
                <em>{step.detail}</em>
                {step.links.map((link) => (
                  <a key={link.href} href={link.href} target="_blank" rel="noreferrer">
                    {link.label} ↗
                  </a>
                ))}
              </li>
            ))}
          </ol>
        )}
        {item.explorerLinks.length > 0 && item.steps.every((step) => step.links.length === 0) && (
          <p className="receipt-links">
            {item.explorerLinks.map((link) => (
              <a key={link.href} href={link.href} target="_blank" rel="noreferrer">
                {link.label} ↗
              </a>
            ))}
          </p>
        )}
        <p className="receipt-when">{when(item.startedAt)}</p>
      </article>
    </div>
  )
}
