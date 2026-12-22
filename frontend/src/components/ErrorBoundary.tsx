import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Mascot } from './Mascot';

interface State {
  error: Error | null;
}

/** Shows a recoverable screen instead of a blank page when rendering fails. */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('ProjectMind render error', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return <main className="pm-loading" role="alert">
      <Mascot size={150} mood="sad" className="floating" />
      <h1>Something went wrong</h1>
      <p className="pm-loading-text">ProjectMind hit an unexpected error. Your projects and chats are safe; reload to continue.</p>
      <div className="pm-loading-actions">
        <button className="pm-btn pm-btn-primary" onClick={() => location.reload()}>Reload</button>
      </div>
    </main>;
  }
}
