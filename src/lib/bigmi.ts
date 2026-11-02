import {
  binance,
  bitget,
  createConfig,
  ctrl,
  leather,
  magicEden,
  metamask,
  okx,
  onekey,
  oyl,
  unhosted,
  unisat,
  xverse,
} from '@bigmi/client'
import { bitcoin, createClient, http } from '@bigmi/core'
import { env } from './env'

export const bigmiConfig = createConfig({
  chains: [bitcoin],
  connectors: [
    xverse(),
    unisat(),
    ctrl(),
    okx(),
    leather(),
    onekey(),
    binance(),
    bitget(),
    oyl(),
    magicEden(),
    metamask(),
    unhosted(),
  ],
  multiInjectedProviderDiscovery: false,
  client({ chain }) {
    return createClient({ chain, transport: http(env.rpc.btc) })
  },
})
