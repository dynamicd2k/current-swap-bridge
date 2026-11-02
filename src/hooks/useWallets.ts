import { connect as bigmiConnect, disconnect as bigmiDisconnect } from '@bigmi/client'
import { useAccount as useBtcAccount, useConfig as useBigmiConfig, useConnect as useBtcConnect } from '@bigmi/react'
import { WalletReadyState as SolReadyState } from '@solana/wallet-adapter-base'
import { useWallet as useSolanaWallet } from '@solana/wallet-adapter-react'
import { WalletReadyState } from '@tronweb3/tronwallet-abstract-adapter'
import { useWallet as useTronWallet } from '@tronweb3/tronwallet-adapter-react-hooks'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAccount, useConnect, useDisconnect } from 'wagmi'
import { FAMILIES, type Family } from '../lib/chains'

const METAMASK_ICON = '/wallets/metamask.svg'

function iconFor(name: string, fallback?: string) {
  return /metamask/i.test(name) ? METAMASK_ICON : fallback
}

function hasMetaMaskProvider() {
  if (typeof window === 'undefined') return false
  const eth = (window as Window & {
    ethereum?: { isMetaMask?: boolean; providers?: { isMetaMask?: boolean }[] }
  }).ethereum
  if (!eth) return false
  if (eth.isMetaMask) return true
  return Boolean(eth.providers?.some((provider: { isMetaMask?: boolean }) => provider.isMetaMask))
}

export interface WalletOption {
  id: string
  name: string
  icon?: string
  /** When true, tapping opens the wallet's install page instead of connecting. */
  needsInstall?: boolean
}

export interface FamilyWallet {
  family: Family
  address?: string
  connected: boolean
  connecting: boolean
  /** Name of the wallet that is currently connected. */
  name?: string
  icon?: string
  options: WalletOption[]
  connect: (optionId: string) => Promise<void>
  disconnect: () => Promise<void>
}

type BtcConnector = ReturnType<typeof useBtcConnect>['connectors'][number]

/** Which Bitcoin connectors have a wallet actually injected in this browser. */
function useInstalledBtcConnectors(connectors: readonly BtcConnector[]) {
  const [installed, setInstalled] = useState<BtcConnector[]>([])

  useEffect(() => {
    let cancelled = false
    const probe = async () => {
      const found = await Promise.all(
        connectors.map(async (connector) => {
          try {
            return (await connector.getProvider()) ? connector : undefined
          } catch {
            return undefined
          }
        }),
      )
      if (cancelled) return
      const seen = new Set<string>()
      setInstalled(
        found.filter((c): c is BtcConnector => {
          if (!c) return false
          const key = c.id ?? c.name
          if (seen.has(key)) return false
          seen.add(key)
          return true
        }),
      )
    }
    void probe()
    window.addEventListener('focus', probe)
    window.addEventListener('wallet-standard:register-wallet', probe)
    return () => {
      cancelled = true
      window.removeEventListener('focus', probe)
      window.removeEventListener('wallet-standard:register-wallet', probe)
    }
  }, [connectors])

  return installed
}

export function useWallets(): Record<Family, FamilyWallet> {
  // ── EVM ────────────────────────────────────────────────────────────────
  const evm = useAccount()
  const { connectors: evmConnectors, connectAsync: evmConnect } = useConnect()
  const { disconnectAsync: evmDisconnect } = useDisconnect()

  const evmOptions = useMemo<WalletOption[]>(() => {
    const metamaskReady = hasMetaMaskProvider()
    const named = evmConnectors.filter((c) => c.id !== 'injected')
    const list = named.length ? named : evmConnectors
    const seen = new Set<string>()
    const options: WalletOption[] = []
    for (const c of list) {
      const key = c.name.toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      const isMetaMask = /metamask/i.test(c.name)
      options.push({
        id: c.uid,
        name: c.name,
        icon: iconFor(c.name, c.icon),
        needsInstall: isMetaMask ? !metamaskReady : false,
      })
    }
    if (!options.some((o) => /metamask/i.test(o.name))) {
      options.unshift({
        id: 'install:metamask',
        name: 'MetaMask',
        icon: METAMASK_ICON,
        needsInstall: true,
      })
    }
    return options.sort((a, b) => Number(/metamask/i.test(b.name)) - Number(/metamask/i.test(a.name)))
  }, [evmConnectors])

  // ── Solana ─────────────────────────────────────────────────────────────
  const sol = useSolanaWallet()
  const [solConnecting, setSolConnecting] = useState(false)

  const solOptions = useMemo<WalletOption[]>(
    () =>
      // Always surface Phantom + Solflare so the dropdown has Connect buttons even before install.
      sol.wallets
        .filter((w) => w.readyState !== SolReadyState.Unsupported)
        .map((w) => ({
        id: w.adapter.name,
        name: w.adapter.name,
        icon: w.adapter.icon,
        needsInstall: w.readyState === SolReadyState.NotDetected,
      })),
    [sol.wallets],
  )

  // ── Bitcoin ────────────────────────────────────────────────────────────
  const bigmiConfig = useBigmiConfig()
  const btc = useBtcAccount()
  const { connectors: btcConnectors } = useBtcConnect()
  const btcInstalled = useInstalledBtcConnectors(btcConnectors)
  const [btcConnecting, setBtcConnecting] = useState(false)

  const btcOptions = useMemo<WalletOption[]>(
    () =>
      btcInstalled.map((c) => ({
        id: c.id ?? c.name,
        name: c.name,
        icon: c.icon,
      })),
    [btcInstalled],
  )

  // ── Tron ───────────────────────────────────────────────────────────────
  const tron = useTronWallet()

  const tronOptions = useMemo<WalletOption[]>(
    () =>
      // Always surface Tron wallets (MetaMask, TronLink, OKX, …) even before install.
      tron.wallets
        .map((w) => ({
          id: w.adapter.name,
          name: w.adapter.name,
          icon: iconFor(w.adapter.name, w.adapter.icon),
          needsInstall: w.adapter.readyState === WalletReadyState.NotFound,
        }))
        .sort((a, b) => {
          const rank = (name: string) =>
            /metamask/i.test(name) ? 2 : /tronlink/i.test(name) ? 1 : 0
          return rank(b.name) - rank(a.name)
        }),
    [tron.wallets],
  )

  const connectEvm = useCallback(
    async (id: string) => {
      if (id === 'install:metamask' || (id && !hasMetaMaskProvider() && /metamask/i.test(evmConnectors.find((c) => c.uid === id)?.name ?? ''))) {
        window.open('https://metamask.io/download', '_blank', 'noopener,noreferrer')
        throw new Error('Install MetaMask to continue')
      }
      const connector = evmConnectors.find((c) => c.uid === id)
      if (!connector) throw new Error('Wallet connector not found')
      await evmConnect({ connector })
    },
    [evmConnect, evmConnectors],
  )

  const connectSol = useCallback(
    async (name: string) => {
      const wallet = sol.wallets.find((w) => w.adapter.name === name)
      if (!wallet) throw new Error(`${name} not found`)
      if (wallet.readyState === SolReadyState.NotDetected) {
        const url = wallet.adapter.url
        if (url) window.open(url, '_blank', 'noopener,noreferrer')
        throw new Error(`Install ${name} to continue`)
      }
      setSolConnecting(true)
      try {
        sol.select(wallet.adapter.name)
        // Prefer the in-flight autoConnect when present; otherwise connect explicitly once.
        if (!wallet.adapter.connected && !wallet.adapter.connecting) {
          await wallet.adapter.connect()
        } else if (wallet.adapter.connecting) {
          await new Promise<void>((resolve, reject) => {
            const started = Date.now()
            const tick = () => {
              if (wallet.adapter.connected) return resolve()
              if (!wallet.adapter.connecting) return reject(new Error('Connection cancelled'))
              if (Date.now() - started > 60_000) return reject(new Error('Connection timed out'))
              window.setTimeout(tick, 120)
            }
            tick()
          })
        }
        if (!wallet.adapter.publicKey) throw new Error('Connection cancelled')
      } finally {
        setSolConnecting(false)
      }
    },
    [sol],
  )

  const connectBtc = useCallback(
    async (id: string) => {
      const connector = btcConnectors.find((c) => (c.id ?? c.name) === id)
      if (!connector) throw new Error('Bitcoin wallet connector not found')
      setBtcConnecting(true)
      try {
        await bigmiConnect(bigmiConfig, { connector })
      } finally {
        setBtcConnecting(false)
      }
    },
    [bigmiConfig, btcConnectors],
  )

  const disconnectBtc = useCallback(async () => {
    const connections = [...bigmiConfig.state.connections.values()]
    await Promise.all(connections.map((c) => bigmiDisconnect(bigmiConfig, { connector: c.connector })))
  }, [bigmiConfig])

  const connectTron = useCallback(
    async (name: string) => {
      const wallet = tron.wallets.find((w) => w.adapter.name === name)
      if (!wallet) throw new Error(`${name} not found`)
      if (wallet.adapter.readyState === WalletReadyState.NotFound) {
        const url = wallet.adapter.url
        if (url) window.open(url, '_blank', 'noopener,noreferrer')
        throw new Error(`Install ${name} to continue`)
      }
      if (wallet.adapter.readyState !== WalletReadyState.Found) {
        throw new Error(`${name} is still starting. Try again in a moment.`)
      }
      // Disconnect first when switching wallets so provider cleanup cannot race connect().
      if (tron.connected && tron.wallet?.adapter.name !== name) {
        await tron.disconnect()
      }
      tron.select(wallet.adapter.name)
      if (!wallet.adapter.connected && !wallet.adapter.connecting) {
        await wallet.adapter.connect()
      } else if (wallet.adapter.connecting) {
        await new Promise<void>((resolve, reject) => {
          const started = Date.now()
          const tick = () => {
            if (wallet.adapter.connected) return resolve()
            if (!wallet.adapter.connecting) return reject(new Error('Connection cancelled'))
            if (Date.now() - started > 60_000) return reject(new Error('Connection timed out'))
            window.setTimeout(tick, 120)
          }
          tick()
        })
      }
      // MetaMask Tron can resolve without an address if the user closes the account picker.
      if (!wallet.adapter.address) throw new Error('Connection cancelled')
    },
    [tron],
  )

  return useMemo(
    () => ({
      EVM: {
        family: 'EVM',
        address: evm.address,
        connected: evm.isConnected,
        connecting: evm.isConnecting || evm.isReconnecting,
        name: evm.connector?.name,
        icon: iconFor(evm.connector?.name ?? '', evm.connector?.icon),
        options: evmOptions,
        connect: connectEvm,
        disconnect: async () => {
          await evmDisconnect()
        },
      },
      SVM: {
        family: 'SVM',
        address: sol.publicKey?.toBase58(),
        connected: sol.connected,
        connecting: solConnecting || sol.connecting,
        name: sol.wallet?.adapter.name,
        icon: sol.wallet?.adapter.icon,
        options: solOptions,
        connect: connectSol,
        disconnect: async () => {
          await sol.disconnect()
        },
      },
      UTXO: {
        family: 'UTXO',
        address: btc.account?.address,
        connected: btc.isConnected,
        // bigmi's initial store status reads "connecting" until a wallet is chosen, so rely on our own flag.
        connecting: btcConnecting || btc.isReconnecting,
        name: btc.connector?.name,
        icon: btc.connector?.icon,
        options: btcOptions,
        connect: connectBtc,
        disconnect: disconnectBtc,
      },
      TVM: {
        family: 'TVM',
        address: tron.connected ? tron.address ?? undefined : undefined,
        connected: tron.connected,
        connecting: tron.connecting,
        name: tron.wallet?.adapter.name,
        icon: iconFor(tron.wallet?.adapter.name ?? '', tron.wallet?.adapter.icon),
        options: tronOptions,
        connect: connectTron,
        disconnect: async () => {
          await tron.disconnect()
        },
      },
    }),
    [
      evm.address,
      evm.isConnected,
      evm.isConnecting,
      evm.isReconnecting,
      evm.connector,
      evmOptions,
      connectEvm,
      evmDisconnect,
      sol.publicKey,
      sol.connected,
      sol.connecting,
      sol.wallet,
      solConnecting,
      solOptions,
      connectSol,
      sol,
      btc.account?.address,
      btc.isConnected,
      btc.isReconnecting,
      btc.connector,
      btcConnecting,
      btcOptions,
      connectBtc,
      disconnectBtc,
      tron,
      tronOptions,
      connectTron,
    ],
  )
}

export { FAMILIES }
