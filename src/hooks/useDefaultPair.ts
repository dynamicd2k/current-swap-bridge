import { ChainId, getToken } from '@lifi/sdk'
import { useEffect, useState } from 'react'
import { sdk } from '../lib/sdk'
import { useSwap } from '../state/swap'

/** USDC on Base → USDC on Arbitrum. Only applied when the user has no saved pair. */
const USDC_BASE = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913'
const USDC_ARB = '0xaf88d065e77c8cC2239327C5EDb3A432268e5831'

export function useDefaultPair() {
  const [hydrated, setHydrated] = useState(() => useSwap.persist.hasHydrated())

  useEffect(() => {
    if (useSwap.persist.hasHydrated()) setHydrated(true)
    return useSwap.persist.onFinishHydration(() => setHydrated(true))
  }, [])

  useEffect(() => {
    if (!hydrated) return
    const { from, to, setFrom, setTo } = useSwap.getState()
    if (from || to) return
    let cancel = false
    void (async () => {
      try {
        const [base, arb] = await Promise.all([
          getToken(sdk, ChainId.BAS, USDC_BASE),
          getToken(sdk, ChainId.ARB, USDC_ARB),
        ])
        if (cancel) return
        const current = useSwap.getState()
        if (current.from || current.to) return
        setFrom(base)
        setTo(arb)
      } catch {
        // The composer stays empty if the token lookup fails; the user can still pick assets.
      }
    })()
    return () => {
      cancel = true
    }
  }, [hydrated])
}
