import { formatUnits } from '@lifi/sdk'

export function toNumber(raw: string | bigint | undefined, decimals: number): number {
  if (raw === undefined) return 0
  try {
    return Number(formatUnits(BigInt(raw), decimals))
  } catch {
    return 0
  }
}

/** Human-friendly token amount: tighter for large values, longer tail for small ones. */
export function fmtAmount(value: number): string {
  if (!Number.isFinite(value) || value === 0) return '0'
  const abs = Math.abs(value)
  if (abs < 0.000001) return '<0.000001'
  if (abs >= 1_000_000) {
    return new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 }).format(value)
  }
  if (abs >= 1000) return value.toLocaleString('en-US', { maximumFractionDigits: 2 })
  if (abs >= 1) return value.toLocaleString('en-US', { maximumFractionDigits: 4 })
  return value.toLocaleString('en-US', { maximumSignificantDigits: 4 })
}

export function fmtUnits(raw: string | bigint | undefined, decimals: number): string {
  return fmtAmount(toNumber(raw, decimals))
}

export function fmtUSD(value: number | string | undefined | null): string {
  const n = typeof value === 'string' ? Number(value) : value
  if (n === undefined || n === null || !Number.isFinite(n)) return '—'
  if (n === 0) return '$0.00'
  if (Math.abs(n) < 0.01) return '<$0.01'
  return n.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: n >= 1000 ? 0 : 2,
  })
}

export function fmtPercent(value: number): string {
  if (!Number.isFinite(value) || value === 0) return '0%'
  const pct = Math.abs(value) * 100
  if (pct < 0.05) return '<0.05%'
  return `${pct.toLocaleString('en-US', { maximumFractionDigits: pct < 1 ? 2 : 1 })}%`
}

export function fmtDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '—'
  if (seconds < 60) return `~${Math.max(1, Math.round(seconds))}s`
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `~${minutes} min`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return rest ? `~${hours}h ${rest}m` : `~${hours}h`
}

export function shortAddress(address: string | undefined, lead = 5, tail = 4): string {
  if (!address) return ''
  if (address.length <= lead + tail + 1) return address
  return `${address.slice(0, lead)}…${address.slice(-tail)}`
}

/** Accept only a plain decimal number, truncated to the token's precision. */
export function sanitizeAmount(input: string, decimals: number): string {
  let value = input.replace(/,/g, '.').replace(/[^\d.]/g, '')
  const firstDot = value.indexOf('.')
  if (firstDot !== -1) {
    value = value.slice(0, firstDot + 1) + value.slice(firstDot + 1).replace(/\./g, '')
    const [whole, frac = ''] = value.split('.')
    value = `${whole}.${frac.slice(0, decimals)}`
  }
  if (value.length > 1 && value.startsWith('0') && value[1] !== '.') {
    value = value.replace(/^0+/, '') || '0'
  }
  return value
}

export function parseAmount(input: string, decimals: number): bigint | undefined {
  // Avoid Number() — tiny decimals can underflow to 0 in IEEE double and look empty.
  if (!input || input === '.') return undefined
  if (!/^\d*\.?\d*$/.test(input)) return undefined
  const [whole = '0', frac = ''] = input.split('.')
  const padded = (frac + '0'.repeat(decimals)).slice(0, decimals)
  try {
    const value = BigInt(whole || '0') * 10n ** BigInt(decimals) + BigInt(padded || '0')
    return value > 0n ? value : undefined
  } catch {
    return undefined
  }
}
