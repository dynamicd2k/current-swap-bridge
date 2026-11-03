import { useState } from 'react'
import type { useTransfer } from '../hooks/useTransfer'
import { EXPLORER_HINT, FAMILY_LABEL, isValidAddress } from '../lib/chains'
import { shortAddress } from '../lib/format'
import { useSwap } from '../state/swap'
import { useUi } from '../state/ui'

type Transfer = ReturnType<typeof useTransfer>

export function RecipientField({ transfer }: { transfer: Transfer }) {
  const { toFamily, walletRecipient, usingCustomRecipient } = transfer
  const customRecipient = useSwap((s) => s.customRecipient)
  const setCustomRecipient = useSwap((s) => s.setCustomRecipient)
  const openWalletMenu = useUi((s) => s.openWalletMenu)
  const [editing, setEditing] = useState(false)

  if (!toFamily) return null

  const showInput = usingCustomRecipient || editing || !walletRecipient
  // Store and validate the same string — addresses never need surrounding whitespace.
  const invalid = customRecipient.length > 0 && !isValidAddress(toFamily, customRecipient)

  return (
    <div className={`recipient ${invalid ? 'is-invalid' : ''}`}>
      <span className="recipient-label">Recipient</span>

      {showInput ? (
        <div className="recipient-input">
          <input
            value={customRecipient}
            onChange={(e) => setCustomRecipient(e.target.value.trim())}
            placeholder={EXPLORER_HINT[toFamily]}
            spellCheck={false}
            autoComplete="off"
            aria-label={`${FAMILY_LABEL[toFamily]} recipient address`}
            aria-invalid={invalid}
          />
          {walletRecipient ? (
            <button
              type="button"
              className="link-btn"
              onClick={() => {
                setCustomRecipient('')
                setEditing(false)
              }}
            >
              Use my wallet
            </button>
          ) : (
            <button type="button" className="link-btn" onClick={() => openWalletMenu(toFamily)}>
              Connect {FAMILY_LABEL[toFamily]}
            </button>
          )}
        </div>
      ) : (
        <div className="recipient-wallet">
          <span className="recipient-dot" aria-hidden />
          <span>
            My {FAMILY_LABEL[toFamily]} wallet <code>{shortAddress(walletRecipient, 6, 5)}</code>
          </span>
          <button type="button" className="link-btn" onClick={() => setEditing(true)}>
            Change
          </button>
        </div>
      )}

      {invalid && (
        <p className="callout is-danger" role="alert">
          <span className="callout-mark" aria-hidden>
            !
          </span>
          <span>
            <strong>Invalid address.</strong> That isn’t a valid {FAMILY_LABEL[toFamily]} recipient.
          </span>
        </p>
      )}
    </div>
  )
}
