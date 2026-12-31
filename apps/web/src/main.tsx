import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { createAppRouter } from './app/createAppRouter';
import { preloadPages } from './app/routes';
import { registerServiceWorker } from './lib/serviceWorker';
import './styles/fonts.css';
import './styles/global.css';
import './styles/layout.css';
import './styles/components.css';
import './styles/cars.css';
import './styles/patterns.css';
import './styles/overlays.css';
import './styles/line.css';
import './styles/projects.css';
import './styles/maintenance.css';
import './styles/charts.css';
import './styles/logs.css';
import './styles/garage3d.css';
import './styles/faults.css';
import './styles/dossier.css';
import './styles/access.css';
import './styles/touch.css';

const root = document.getElementById('root');
if (!root) throw new Error('Root element #root not found');

createRoot(root).render(
  <StrictMode>
    <App router={createAppRouter()} />
  </StrictMode>,
);

registerServiceWorker();

const PRELOAD_DELAY_MS = 2000;
window.addEventListener('load', () => setTimeout(() => void preloadPages(), PRELOAD_DELAY_MS));
