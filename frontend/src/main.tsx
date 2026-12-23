import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MascotPlayback } from './components/Mascot';
import { AuthGate } from './components/AuthGate';
import { ErrorBoundary } from './components/ErrorBoundary';
import './index.css';

// Lazy screens reload once if a code file from an older build is missing (see AuthGate).
// Clear the one-shot guard once the page has loaded successfully.
window.addEventListener('load', () => setTimeout(() => sessionStorage.removeItem('pm-chunk-reload'), 10000));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <MascotPlayback><AuthGate /></MascotPlayback>
    </ErrorBoundary>
  </StrictMode>,
);
