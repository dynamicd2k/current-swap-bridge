import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { useFocusTrap } from '../hooks/useFocusTrap'
import { FIAT_CODES, FIAT_LIST } from '../lib/fiat'

const STORAGE_KEY = 'current.why.accepted.v1'
const AUTO_CLOSE_MS = 5000

function writeWhyAccepted() {
  try {
    localStorage.setItem(STORAGE_KEY, '1')
  } catch {
    // Private mode — still let them through this session.
  }
}

export function WhyCurrent({
  open,
  acceptedOnce,
  onAccepted,
  onClose,
}: {
  open: boolean
  acceptedOnce: boolean
  onAccepted: () => void
  onClose: () => void
}) {
  const ackId = useId()
  const dialogRef = useRef<HTMLDivElement>(null)
  const [checked, setChecked] = useState(acceptedOnce)
  const [remaining, setRemaining] = useState(AUTO_CLOSE_MS)
  const [paused, setPaused] = useState(false)
  const pausedRef = useRef(false)
  const remainingRef = useRef(AUTO_CLOSE_MS)
  useFocusTrap(open, dialogRef)

  /** Timer and backdrop close the dialog. They do not record acceptance. */
  const dismiss = useCallback(() => {
    onClose()
  }, [onClose])

  const pause = () => {
    pausedRef.current = true
    setPaused(true)
  }

  const resume = () => {
    pausedRef.current = false
    setPaused(false)
  }

  useEffect(() => {
    if (!open) return
    remainingRef.current = AUTO_CLOSE_MS
    setRemaining(AUTO_CLOSE_MS)
    pausedRef.current = false
    setPaused(false)
    let frame = 0
    let last = performance.now()
    const tick = (now: number) => {
      const dt = now - last
      last = now
      if (!pausedRef.current) {
        remainingRef.current = Math.max(0, remainingRef.current - dt)
        setRemaining(remainingRef.current)
        if (remainingRef.current <= 0) {
          dismiss()
          return
        }
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [open, dismiss])

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      if (!acceptedOnce) {
        event.preventDefault()
        return
      }
      onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, acceptedOnce, onClose])

  const continueReady = acceptedOnce || checked
  const secondsLeft = Math.max(1, Math.ceil(remaining / 1000))
  const progress = Math.max(0, remaining / AUTO_CLOSE_MS)

  const finish = () => {
    if (!continueReady) return
    writeWhyAccepted()
    onAccepted()
  }

  if (!open) return null

  return (
    <div
      className="why-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) dismiss()
      }}
    >
      <div
        className={`why-dialog${paused ? ' is-paused' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="why-title"
        aria-describedby="why-lede"
        onClick={(event) => event.stopPropagation()}
        ref={dialogRef}
        onPointerEnter={(event) => {
          if (event.pointerType === 'mouse') pause()
        }}
        onPointerLeave={(event) => {
          if (event.pointerType === 'mouse') resume()
        }}
      >
        <div className="why-timer-track" aria-hidden>
          <span className="why-timer-bar" style={{ transform: `scaleX(${progress})` }} />
        </div>

        <div className="why-body">
          <p className="why-kicker">
            <span className="why-kicker-label">Why Current</span>
            <span className={`why-timer${paused ? ' is-paused' : ''}`}>
              {paused ? 'Paused' : `${secondsLeft}s`}
            </span>
          </p>
          <h2 id="why-title">A swap aggregator that actually covers the money people use.</h2>
          <p id="why-lede" className="why-lede">
            EVM, Solana, Bitcoin and Tron in one quote — with Tron gas handled in the same screen.
          </p>

          <ul className="why-points">
            <li>
              <span className="why-tag">Live</span>
              <div>
                <strong>Four families, one composer</strong>
                <p>EVM, Solana, Bitcoin and Tron in a single quote — no custodial account.</p>
              </div>
            </li>
            <li>
              <span className="why-tag">Live</span>
              <div>
                <strong>Tron gas station, on the go</strong>
                <p>Energy, Bandwidth and TRX checked here. Rent Energy without leaving the swap.</p>
              </div>
            </li>
            <li>
              <span className="why-tag is-soon">Coming soon</span>
              <div>
                <strong>Cash out to {FIAT_LIST}</strong>
                <p>{FIAT_CODES.join(' · ')} to bank. Not live. Not an offer.</p>
              </div>
            </li>
            <li>
              <span className="why-tag is-soon">Coming soon</span>
              <div>
                <strong>More markets</strong>
                <p>More networks and venues. Not in this build.</p>
              </div>
            </li>
          </ul>
        </div>

        <div className="why-foot">
          <aside className="why-blanket">
            <strong>Terms apply</strong> to every quote, swap, bridge and Tron gas action. {FIAT_LIST} cash-out
            is coming soon — not live. Current never takes custody.{' '}
            <a href="#/terms">Terms</a> · <a href="#/risks">Risks</a> · <a href="#/privacy">Privacy</a>
          </aside>

          {acceptedOnce ? (
            <div className="why-actions">
              <button type="button" className="btn-ghost" data-initial-focus onClick={onClose}>
                Close
              </button>
              <button type="button" className="btn-primary" onClick={onClose}>
                Back to Current
              </button>
            </div>
          ) : (
            <>
              <label className="why-ack" htmlFor={ackId}>
                <input
                  id={ackId}
                  type="checkbox"
                  data-initial-focus
                  checked={checked}
                  onChange={(event) => setChecked(event.target.checked)}
                />
                <span>I accept the Terms, Risks and Privacy policy.</span>
              </label>
              <div className="why-actions">
                <button type="button" className="btn-primary" disabled={!continueReady} onClick={finish}>
                  Continue to Current
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
