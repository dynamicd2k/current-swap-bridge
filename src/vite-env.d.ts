/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_APP_URL?: string
  readonly VITE_LIFI_API_KEY?: string
  readonly VITE_LIFI_INTEGRATOR?: string
  readonly VITE_INTEGRATOR_FEE?: string
  readonly VITE_ANALYTICS_URL?: string
  readonly VITE_RPC_ETH?: string
  readonly VITE_RPC_BASE?: string
  readonly VITE_RPC_ARB?: string
  readonly VITE_RPC_SOL?: string
  readonly VITE_RPC_BTC?: string
  readonly VITE_RPC_TRON?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
