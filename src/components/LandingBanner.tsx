const NETWORKS = ['Ethereum', 'Base', 'Arbitrum', 'Optimism', 'Polygon', 'BNB', 'Avalanche', 'Solana', 'Bitcoin', 'Tron']

/** Brand strip that sits attached above the composer on the empty landing state. */
export function LandingBanner() {
  return (
    <aside className="landing-banner" aria-label="Welcome">
      <div className="landing-banner-copy">
        <p className="landing-kicker">
          <span className="live-dot" aria-hidden />
          Live across {NETWORKS.length} networks
        </p>
        <h1>
          Move money{' '}
          <br />
          like <em>light.</em>
        </h1>
        <p className="landing-lede">
          Pick assets, enter an amount, and we’ll rank every swap and bridge before you sign.
        </p>
      </div>
      <ul className="landing-networks" aria-label="Supported networks">
        {NETWORKS.map((name) => (
          <li key={name}>{name}</li>
        ))}
      </ul>
    </aside>
  )
}
