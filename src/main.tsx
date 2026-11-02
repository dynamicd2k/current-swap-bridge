import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { ErrorBoundary } from './components/ErrorBoundary'
import { Web3Providers } from './providers/Web3Providers'
import './styles/tokens.css'
import './styles/base.css'
import './styles/flow.css'
import './styles/ticket.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <Web3Providers>
        <App />
      </Web3Providers>
    </ErrorBoundary>
  </StrictMode>,
)
