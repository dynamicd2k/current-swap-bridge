import { FIAT_CODES, FIAT_LIST } from '../lib/fiat'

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
          Pick assets and amount — every swap and bridge is ranked before you sign.
        </p>
      </div>
      <ul className="landing-networks" aria-label="Supported networks">
        {NETWORKS.map((name) => (
          <li key={name}>{name}</li>
        ))}
      </ul>
      <p className="landing-fiat" aria-label={`Cash-out to ${FIAT_LIST} coming soon`}>
        <span className="landing-fiat-label">Soon</span>
        {FIAT_CODES.map((code) => (
          <span key={code} className="landing-fiat-code">
            {code}
          </span>
        ))}
        <span className="landing-fiat-hint">to bank</span>
      </p>
    </aside>
  )
}