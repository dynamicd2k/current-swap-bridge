import { Component, type ErrorInfo, type ReactNode } from 'react'

interface State {
  error?: Error
}

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = {}

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Current crashed', error, info.componentStack)
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <main className="crash">
        <p className="eyebrow">Current</p>
        <h1>Something broke.</h1>
        <p>Reload the page. If you had already signed, the transfer stays in Activity so you can reopen the receipt.</p>
        <button type="button" className="btn-primary" onClick={() => window.location.reload()}>
          Reload
        </button>
      </main>
    )
  }
}
