import { env } from './env'

export type AnalyticsEvent =
  | 'quote_requested'
  | 'route_selected'
  | 'wallet_connected'
  | 'transfer_submitted'
  | 'transfer_completed'
  | 'transfer_failed'

type Props = Record<string, string | number | boolean | undefined>

/** Fire-and-forget funnel events. Never throws; never blocks the transfer. */
export function track(name: AnalyticsEvent, props?: Props) {
  const payload = {
    name,
    ts: Date.now(),
    integrator: env.integrator,
    props: compact(props),
  }
  const url = env.analyticsUrl
  if (!url || typeof navigator === 'undefined') return
  try {
    const body = JSON.stringify(payload)
    const blob = new Blob([body], { type: 'application/json' })
    if (navigator.sendBeacon?.(url, blob)) return
    void fetch(url, {
      method: 'POST',
      body,
      headers: { 'content-type': 'application/json' },
      keepalive: true,
      mode: 'no-cors',
    })
  } catch {
    // Swallow — analytics must never affect quotes or signing.
  }
}

function compact(props?: Props) {
  if (!props) return undefined
  const next: Record<string, string | number | boolean> = {}
  for (const [key, value] of Object.entries(props)) {
    if (value !== undefined) next[key] = value
  }
  return Object.keys(next).length ? next : undefined
}
