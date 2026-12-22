import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter } from 'react-router';
import { App } from './app/App';
import { preloadPages, routes } from './app/routes';
import './styles/global.css';
import './styles/layout.css';
import './styles/components.css';
import './styles/patterns.css';
import './styles/projects.css';
import './styles/maintenance.css';
import './styles/logs.css';
import './styles/garage3d.css';
import './styles/fuel.css';
import './styles/performance.css';
import './styles/faults.css';
import './styles/wishlist.css';
import './styles/value.css';
import './styles/dossier.css';
import './styles/access.css';
import './styles/touch.css';

const root = document.getElementById('root');
if (!root) throw new Error('Root element #root not found');

createRoot(root).render(
  <StrictMode>
    <App router={createBrowserRouter(routes)} />
  </StrictMode>,
);

const PRELOAD_DELAY_MS = 2000;
window.addEventListener('load', () => setTimeout(() => void preloadPages(), PRELOAD_DELAY_MS));
