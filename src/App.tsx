import { ReceiptSheet } from './components/Activity'
import { AssetPicker } from './components/AssetPicker'
import { Flow } from './components/Flow'
import { Header } from './components/Header'
import { LandingBanner } from './components/LandingBanner'
import { LegalPage } from './components/LegalPage'
import { RateConfirm } from './components/RateConfirm'
import { PriceTicker, RouteMap } from './components/RouteMap'
import { Ticket } from './components/Ticket'
import { useLegalPage } from './hooks/useLegalPage'
import { useTransfer } from './hooks/useTransfer'
import { useExecution } from './state/execution'

const COPYRIGHT_YEAR = new Date().getFullYear()

function Footer() {
  return (
    <footer className="footer">
      <span>
        Non-custodial. Routes by{' '}
        <a href="https://li.fi" target="_blank" rel="noreferrer">
          LI.FI
        </a>
        .
      </span>
      <span className="footer-legal">
        © {COPYRIGHT_YEAR} Current · <a href="#/risks">Risks</a> · <a href="#/terms">Terms</a> ·{' '}
        <a href="#/privacy">Privacy</a>
      </span>
      <span>Always verify the recipient before signing.</span>
    </footer>
  )
}

export default function App() {
  const transfer = useTransfer()
  const execStatus = useExecution((s) => s.status)
  const legal = useLegalPage()
  const executing = execStatus !== 'idle'
  const crossChain =
    transfer.from && transfer.to && transfer.from.chainId !== transfer.to.chainId

  const tronInvolved = transfer.fromFamily === 'TVM' || transfer.toFamily === 'TVM'
  const routesReady =
    executing ||
    Boolean(transfer.selected) ||
    transfer.routes.length > 0 ||
    (tronInvolved && Boolean(transfer.amountRaw))

  return (
    <>
      <div className="aurora" aria-hidden />
      <Header />
      {legal ? (
        <LegalPage slug={legal} />
      ) : (
        <>
          <PriceTicker transfer={transfer} />
          <main className="stage">
            <div className={`layout ${routesReady ? 'is-ready' : 'is-landing'}`}>
              {routesReady && (
                <section className="showcase panel-enter" key="showcase">
                  <p className="eyebrow">
                    <span className="live-dot" aria-hidden /> Live across 10 networks
                  </p>
                  <h1>
                    Move money
                    <br />
                    like <em>light.</em>
                  </h1>
                  <p className="lede">
                    One composer for every swap and bridge — Ethereum, Base, Arbitrum, Solana, Bitcoin and Tron, priced
                    and compared before you sign.
                  </p>

                  <RouteMap transfer={transfer} />
                </section>
              )}

              <div className={routesReady ? 'composer' : 'landing-stack panel-enter'}>
                {!routesReady && <LandingBanner />}
                <section className="deck" aria-label="Swap and bridge composer">
                  <div className="deck-head">
                    <div className="deck-tabs" aria-hidden>
                      <span className={!crossChain ? 'is-on' : ''}>Swap</span>
                      <span className={crossChain ? 'is-on' : ''}>Bridge</span>
                    </div>
                    <span className="deck-note">
                      {crossChain ? 'Cross-chain · best route auto-picked' : 'Same-chain · instant settlement'}
                    </span>
                  </div>

                  <Flow transfer={transfer} locked={executing} />
                </section>
              </div>

              {routesReady && <Ticket transfer={transfer} key="ticket" />}
            </div>
          </main>
        </>
      )}
      <Footer />
      <AssetPicker />
      <ReceiptSheet />
      <RateConfirm />
    </>
  )
}
