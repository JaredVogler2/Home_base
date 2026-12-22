import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { Recovery } from './app/Recovery';
import { registerServiceWorker } from './app/register-sw';
import './styles/base.css';

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <Recovery>
        <App />
      </Recovery>
    </StrictMode>,
  );
}

registerServiceWorker();
