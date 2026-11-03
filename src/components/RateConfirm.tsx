import { useEffect, useRef } from 'react'
import { useFocusTrap } from '../hooks/useFocusTrap'
import { useExecution } from '../state/execution'

export function RateConfirm() {
  const prompt = useExecution((s) => s.ratePrompt)
  const answer = useExecution((s) => s.answerRatePrompt)
  const dialogRef = useRef<HTMLDivElement>(null)
  useFocusTrap(Boolean(prompt), dialogRef)

  useEffect(() => {
    if (!prompt) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') answer(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [prompt, answer])

  if (!prompt) return null

  return (
    <div className="sheet-backdrop" role="presentation">
      <div ref={dialogRef} className="rate-dialog" role="alertdialog" aria-modal="true" aria-labelledby="rate-title" aria-describedby="rate-body">
        <p className="eyebrow">Rate moved</p>
        <h2 id="rate-title">Confirm the new amount</h2>
        <p id="rate-body">
          You would now receive <strong>{prompt.after} {prompt.symbol}</strong> instead of {prompt.before}{' '}
          {prompt.symbol}. The market moved after the quote.
        </p>
        <div className="rate-actions">
          <button type="button" className="btn-ghost" onClick={() => answer(false)}>
            Cancel
          </button>
          <button type="button" className="btn-primary" data-initial-focus onClick={() => answer(true)}>
            Continue
          </button>
        </div>
      </div>
    </div>
  )
}
