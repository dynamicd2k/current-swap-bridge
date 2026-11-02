/** Coming-soon fiat corridors. Not live — display and product copy only. */
export const FIAT_CURRENCIES = [
  { code: 'USD', name: 'US Dollar', region: 'United States' },
  { code: 'AED', name: 'UAE Dirham', region: 'United Arab Emirates' },
  { code: 'INR', name: 'Indian Rupee', region: 'India' },
] as const

export type FiatCode = (typeof FIAT_CURRENCIES)[number]['code']

export const FIAT_CODES = FIAT_CURRENCIES.map((c) => c.code)

/** Short line for UI / legal: "USD, AED and INR". */
export const FIAT_LIST = 'USD, AED and INR'

export const FIAT_SOON_LABEL = `Cash out to ${FIAT_LIST} — coming soon`
