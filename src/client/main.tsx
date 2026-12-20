import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { App } from './App';
import { FirebaseAuthProvider } from './components/FirebaseAuthProvider';
import { ThemeProvider } from './components/ThemeProvider';
import { registerAppServiceWorker } from './hooks/usePWAInstall';

registerAppServiceWorker();

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Elemento #root não encontrado.');
}

createRoot(rootElement).render(
  <StrictMode>
    <ThemeProvider>
      <FirebaseAuthProvider>
        <App />
      </FirebaseAuthProvider>
    </ThemeProvider>
  </StrictMode>,
);
