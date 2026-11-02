import type { LegalSlug } from '../hooks/useLegalPage'

const PAGES: Record<LegalSlug, { title: string; kicker: string; body: { heading: string; text: string }[] }> = {
  risks: {
    title: 'Risks',
    kicker: 'Read this before you sign.',
    body: [
      {
        heading: 'Current does not hold your funds',
        text: 'This interface never takes custody of tokens. You sign in your own wallet. If you send to the wrong address, or a bridge fails after you sign, Current cannot reverse, recover, or reimburse the transfer.',
      },
      {
        heading: 'Routing runs through LI.FI',
        text: 'Quotes, pathfinding and execution are provided by the LI.FI SDK and the DEXs, bridges and solvers it calls. Those protocols can delay, fail, or return less than quoted if the market moves beyond your slippage. Current has not audited LI.FI or every venue it routes through.',
      },
      {
        heading: 'Bridges are not instant',
        text: 'A cross-chain transfer can take minutes or longer. Destination funds may arrive later than the estimate on the ticket. Keep this tab open until every wallet prompt finishes, and verify the recipient on the destination chain.',
      },
      {
        heading: 'Quotes expire',
        text: 'Rates, gas and fees change while you wait. The amount you receive is not guaranteed above the minimum shown on the ticket. If the rate moves, your wallet will ask you to confirm again.',
      },
      {
        heading: 'Not financial advice',
        text: 'Current is software, not a broker, custodian or advisor. Supported networks, tokens and routes can change. Use only funds you can afford to put at on-chain risk.',
      },
      {
        heading: 'Fiat cash-out is not live',
        text: 'USD, AED and INR bank payouts are product direction only. Current cannot convert crypto to those currencies or deposit to a bank account in this build. If that ships later, it will run through licensed partners with their own risks, KYC and fees.',
      },
    ],
  },
  terms: {
    title: 'Terms',
    kicker: 'Using Current means you accept these terms.',
    body: [
      {
        heading: 'The product',
        text: 'Current is a non-custodial interface for swapping and bridging. It displays routes from LI.FI and lets you sign the transactions those routes require. Current is not a party to those transactions.',
      },
      {
        heading: 'Terms apply as a blanket',
        text: 'These terms cover every use of Current: viewing quotes, connecting a wallet, swapping, bridging, renting Tron Energy, and reading coming-soon product notes. Using the interface means you accept them. If you do not agree, do not use Current.',
      },
      {
        heading: 'Coming soon is not live',
        text: 'Announcements such as cash-out to USD, AED and INR (bank payouts) and additional markets are product direction only. They are not available in this interface, not an offer or solicitation, and not a commitment to launch. USD, AED and INR conversion and bank deposits, if offered later, will be provided only where lawful and may require licensed partners, identity checks and extra terms. Current does not currently transmit fiat or hold bank accounts.',
      },
      {
        heading: 'Your responsibility',
        text: 'You are responsible for your wallets, keys, recipient addresses, network fees and tax reporting. Always verify the destination address and chain before you sign. Current does not guarantee that a route will complete or that you will receive the quoted amount.',
      },
      {
        heading: 'Fees',
        text: 'Network gas, protocol and bridge fees are charged by the venues on the route. Current may take an integrator fee, shown as “Current fee” on the ticket before you sign. That fee is collected through LI.FI when it is configured. Tron Energy rental is paid from your wallet to TronSave. Current never holds TRX or delegates Energy.',
      },
      {
        heading: 'No warranty',
        text: 'The interface is provided as-is. Current, its operators and contributors are not liable for lost funds, failed or delayed bridges, smart-contract bugs, wallet errors, or downtime of third-party networks and APIs.',
      },
      {
        heading: 'Eligibility',
        text: 'Do not use Current if it is not legal for you to do so. These terms cover use of the interface only. Protocols you interact with have their own terms.',
      },
    ],
  },
  privacy: {
    title: 'Privacy',
    kicker: 'No accounts. What leaves this browser is listed here.',
    body: [
      {
        heading: 'What we store here',
        text: 'Activity receipts (pair, amounts, status and explorer links) stay in this browser’s local storage so you can reopen a transfer. Clearing site data deletes them. Current does not have a user account system.',
      },
      {
        heading: 'What LI.FI and RPCs see',
        text: 'When you request a quote or sign, your wallet addresses, token pair, amount and recipient are sent to LI.FI and to the RPC endpoints used to read balances and submit transactions. The Tron gas station also reads Energy, Bandwidth and TRX from TronGrid (or your VITE_RPC_TRON) and, if you rent Energy, sends the receiving address and a signed TRX payment to TronSave. Those services have their own privacy policies.',
      },
      {
        heading: 'Analytics',
        text: 'If an analytics endpoint is configured, Current may send anonymous funnel events (quote requested, route selected, wallet connected, transfer submitted or finished). Those events do not include seed phrases or private keys.',
      },
      {
        heading: 'What we do not collect',
        text: 'Current does not sell personal data, does not see your private keys, and cannot reconstruct a transfer from our side after you close this tab unless you left a receipt in local storage.',
      },
    ],
  },
}

export function LegalPage({ slug }: { slug: LegalSlug }) {
  const page = PAGES[slug]
  return (
    <main className="legal">
      <article>
        <p className="eyebrow">{page.kicker}</p>
        <h1>{page.title}</h1>
        {page.body.map((section) => (
          <section key={section.heading}>
            <h2>{section.heading}</h2>
            <p>{section.text}</p>
          </section>
        ))}
        <p className="legal-foot">
          Current does not custody funds. Routing and execution run through the{' '}
          <a href="https://li.fi" target="_blank" rel="noreferrer">
            LI.FI
          </a>{' '}
          SDK. This page is not an audit of Current, LI.FI, or any DEX or bridge on a route.
        </p>
      </article>
    </main>
  )
}
