import { fmtAmount } from '../lib/format'
import { fmtEnergy } from '../lib/tronGas'
import { useUi } from '../state/ui'
import { useTronGasStation } from '../hooks/useTronGasStation'
import type { useTransfer } from '../hooks/useTransfer'

type Transfer = ReturnType<typeof useTransfer>

export function GasStation({ transfer }: { transfer: Transfer }) {
  const gas = useTronGasStation(transfer)
  const openWalletMenu = useUi((s) => s.openWalletMenu)

  if (!gas.involved) return null

  if (!gas.connected) {
    return (
      <section className="gas-station" aria-label="Tron gas station">
        <header className="gas-head">
          <p className="eyebrow">Gas station</p>
          <span className="gas-pill">Tron</span>
        </header>
        <p className="gas-copy">Connect Tron to check Energy, Bandwidth and TRX before you send.</p>
        <button type="button" className="btn-ghost gas-connect" onClick={() => openWalletMenu('TVM')}>
          Connect Tron
        </button>
      </section>
    )
  }

  const resources = gas.resources
  const need = gas.need
  const showActions = gas.low && gas.action !== 'running'

  return (
    <section className={`gas-station ${gas.blocked ? 'is-blocked' : gas.low ? 'is-low' : 'is-ok'}`} aria-label="Tron gas station">
      <header className="gas-head">
        <p className="eyebrow">Gas station</p>
        <span className="gas-pill">Tron</span>
      </header>

      {gas.loading || (gas.fromIsTron && !resources) ? (
        <p className="gas-copy">Checking Energy, Bandwidth and TRX…</p>
      ) : gas.blocked ? (
        <p className="gas-copy">This wallet needs Energy or TRX before you can send.</p>
      ) : need && need.energyDeficit > 0 ? (
        <p className="gas-copy">
          This send would burn ~{fmtAmount(need.burnTrx)} TRX for Energy
          {need.wasteful ? '. Renting is cheaper.' : '.'}
        </p>
      ) : gas.destNeedsTrx ? (
        <p className="gas-copy">The Tron destination has little TRX. Add some for fees on arrival, or top up here.</p>
      ) : need ? (
        <p className="gas-copy is-quiet">Energy and TRX look sufficient for this transfer.</p>
      ) : (
        <p className="gas-copy is-quiet">Connect the details above to estimate Energy for this transfer.</p>
      )}

      {resources && (
        <dl className="gas-meters">
          <div>
            <dt>Energy</dt>
            <dd>
              {fmtEnergy(resources.energy)}
              {gas.energyNeeded > 0 && <small> / {fmtEnergy(gas.energyNeeded)}</small>}
            </dd>
          </div>
          <div>
            <dt>Bandwidth</dt>
            <dd>{fmtEnergy(resources.bandwidth)}</dd>
          </div>
          <div>
            <dt>TRX</dt>
            <dd>{fmtAmount(resources.trx)}</dd>
          </div>
        </dl>
      )}

      {gas.destNeedsTrx && !gas.fromIsTron && (
        <label className="gas-refuel">
          <input
            type="checkbox"
            checked={gas.tronRefuel}
            onChange={(event) => gas.setTronRefuel(event.target.checked)}
          />
          <span>Add about $6 of TRX on arrival</span>
        </label>
      )}

      {showActions && (
        <div className="gas-actions">
          <button
            type="button"
            className="btn-primary gas-btn"
            disabled={!gas.canTopUp}
            onClick={() => void gas.topUp()}
          >
            {gas.topUpPay != null && gas.topUpSource
              ? `Top up ~${fmtAmount(gas.topUpOut ?? gas.trxWanted)} TRX · ${fmtAmount(gas.topUpPay)} ${gas.topUpSource.symbol}`
              : gas.topUpError
                ? 'TRX top-up unavailable'
                : gas.topUpLoading || gas.trxWanted >= 1
                  ? 'Finding a TRX top-up…'
                  : 'Need USDT on Tron to top up'}
          </button>
          <button
            type="button"
            className="btn-ghost gas-btn"
            disabled={!gas.canRent}
            onClick={() => void gas.rent()}
          >
            {gas.rental
              ? `Rent ${fmtEnergy(gas.rental.energy)} Energy · ${fmtAmount(gas.rental.estimateTrx)} TRX`
              : gas.rentalError
                ? 'Energy rental unavailable'
                : 'Quote Energy rental…'}
          </button>
        </div>
      )}

      {gas.action === 'running' && <p className="gas-status">Confirm in your Tron wallet…</p>}
      {gas.action === 'done' && <p className="gas-status is-ok">Tron fees are topped up. You can send.</p>}
      {gas.error && <p className="gas-status is-warn">{gas.error}</p>}
      {showActions && !gas.canTopUp && gas.topUpError && !gas.topUpLoading && (
        <p className="gas-status is-warn">{gas.topUpError}</p>
      )}
      {showActions && gas.canRent && (
        <p className="gas-fine">Energy rental is paid to TronSave from your wallet. Current does not custody TRX.</p>
      )}
      {showActions && !gas.canRent && gas.rental && gas.trxWanted >= 1 && (
        <p className="gas-fine">
          You need about {fmtAmount(gas.trxWanted)} more TRX to cover the rental. Top up above, then rent Energy.
        </p>
      )}
    </section>
  )
}
