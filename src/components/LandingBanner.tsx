import { FIAT_CURRENCIES, FIAT_LIST } from '../lib/fiat'

const NETWORKS = ['Ethereum', 'Base', 'Arbitrum', 'Optimism', 'Polygon', 'BNB', 'Avalanche', 'Solana', 'Bitcoin', 'Tron']

/** Brand strip that sits attached above the composer on the empty landing state. */
export function LandingBanner({ onWhy }: { onWhy: () => void }) {
  return (
    <aside className="landing-banner" aria-label="Welcome">
      <div className="landing-banner-copy">
        <div className="landing-banner-top">
          <p className="landing-kicker">
            <span className="live-dot" aria-hidden />
            Live across {NETWORKS.length} networks
          </p>
          <button type="button" className="landing-why" onClick={onWhy}>
            Why Current
          </button>
        </div>
        <h1>
          Move money{' '}
          <br />
          like <em>light.</em>
        </h1>
        <p className="landing-lede">
          Pick assets, enter an amount, and we’ll rank every swap and bridge before you sign. Cash-out to{' '}
          {FIAT_LIST} is coming soon.
        </p>
      </div>
      <ul className="landing-networks" aria-label="Supported networks">
        {NETWORKS.map((name) => (
          <li key={name}>{name}</li>
        ))}
      </ul>
      <div className="landing-fiat" aria-label={`Fiat cash-out coming soon: ${FIAT_LIST}`}>
        <span className="landing-fiat-label">Coming soon</span>
        <ul className="landing-fiat-list">
          {FIAT_CURRENCIES.map((fiat) => (
            <li key={fiat.code} title={`${fiat.name} · ${fiat.region}`}>
              <span className="landing-fiat-code">{fiat.code}</span>
              <span className="landing-fiat-name">{fiat.name}</span>
            </li>
          ))}
        </ul>
      </div>
    </aside>
  )
}
