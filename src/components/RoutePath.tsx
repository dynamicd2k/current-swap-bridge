import type { Route } from '@lifi/sdk'
import { Fragment, type CSSProperties } from 'react'
import { useChain } from '../hooks/useChains'
import { ChainLogo, Logo } from './Logos'

type Node =
  | { kind: 'chain'; chainId: number }
  | { kind: 'tool'; name: string; logoURI?: string; label: string }

function typeLabel(type: string) {
  return type === 'cross' ? 'bridge' : type === 'swap' ? 'swap' : 'route'
}

function buildNodes(route: Route): Node[] {
  const nodes: Node[] = []
  const first = route.steps[0]
  if (!first) return nodes
  nodes.push({ kind: 'chain', chainId: first.action.fromChainId })

  for (const step of route.steps) {
    const parts = step.includedSteps?.length ? step.includedSteps : [step]
    for (const part of parts) {
      // The integrator fee collection hop is bookkeeping, not part of the journey.
      if (part.type === 'protocol' && /fee/i.test(`${part.tool} ${part.toolDetails?.name ?? ''}`)) continue
      nodes.push({
        kind: 'tool',
        name: part.toolDetails?.name ?? part.tool,
        logoURI: part.toolDetails?.logoURI,
        label: typeLabel(part.type),
      })
      const last = nodes.filter((n) => n.kind === 'chain').at(-1)
      if (part.action.toChainId !== (last && last.kind === 'chain' ? last.chainId : undefined)) {
        nodes.push({ kind: 'chain', chainId: part.action.toChainId })
      }
    }
  }
  return nodes
}

function ChainNode({ chainId }: { chainId: number }) {
  const chain = useChain(chainId)
  return (
    <span className="path-node path-chain" title={chain?.name}>
      <ChainLogo chain={chain} size={24} />
    </span>
  )
}

/** Compact left-to-right picture of how value travels: chains as dots, protocols along the line. */
export function RoutePath({ route }: { route: Route }) {
  const nodes = buildNodes(route)
  return (
    <div className="path path-journey" aria-label="Route path">
      {nodes.map((node, i) => (
        <Fragment key={`${node.kind}-${i}`}>
          {i > 0 && (
            <span className="path-line" style={{ '--hop': i } as CSSProperties} aria-hidden>
              <span className="path-pulse" />
            </span>
          )}
          {node.kind === 'chain' ? (
            <span className="path-pop" style={{ '--hop': i } as CSSProperties}>
              <ChainNode chainId={node.chainId} />
            </span>
          ) : (
            <span
              className="path-node path-tool path-pop"
              style={{ '--hop': i } as CSSProperties}
              title={`${node.name} (${node.label})`}
            >
              <Logo src={node.logoURI} label={node.name} size={20} />
              <span>{node.name}</span>
            </span>
          )}
        </Fragment>
      ))}
    </div>
  )
}
