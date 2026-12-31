import type { ComponentType } from 'react';
import { redirect, type RouteObject } from 'react-router';
import { loadChunk } from '../lib/chunks';
import { AppLayout } from './AppLayout';
import { AuthGate } from './AuthGate';
import { RouteError } from './RouteError';

/** Every page is a download of its own, so the start only loads the one that is open. */
const PAGES: { path?: string; index?: true; load: () => Promise<ComponentType> }[] = [
  { index: true, load: async () => (await import('../pages/GaragePage')).GaragePage },
  { path: 'vehicles/new', load: async () => (await import('../pages/VehicleFormPage')).VehicleFormPage },
  { path: 'vehicles/:id', load: async () => (await import('../pages/VehiclePage')).VehiclePage },
  { path: 'vehicles/:id/edit', load: async () => (await import('../pages/VehicleFormPage')).VehicleFormPage },
  { path: 'vehicles/:id/compare', load: async () => (await import('../pages/ComparePage')).ComparePage },
  { path: 'vehicles/:id/dossier', load: async () => (await import('../pages/DossierPage')).DossierPage },
  { path: 'vehicles/:id/codings/:scanId', load: async () => (await import('../pages/CodingPage')).CodingPage },
  { path: 'logs/:id', load: async () => (await import('../pages/LogPage')).LogPage },
  { path: 'projects', load: async () => (await import('../pages/ProjectsPage')).ProjectsPage },
  { path: 'projects/new', load: async () => (await import('../pages/ProjectFormPage')).ProjectFormPage },
  { path: 'projects/:id', load: async () => (await import('../pages/ProjectPage')).ProjectPage },
  { path: 'parts', load: async () => (await import('../pages/PartsPage')).PartsPage },
  { path: 'live', load: async () => (await import('../pages/LivePage')).LivePage },
  { path: 'costs', load: async () => (await import('../pages/CostsPage')).CostsPage },
  { path: 'settings', load: async () => (await import('../pages/SettingsPage')).SettingsPage },
  { path: 'notifications', load: async () => (await import('../pages/NotificationsPage')).NotificationsPage },
  { path: 'integrations', load: async () => (await import('../pages/IntegrationsPage')).IntegrationsPage },
  { path: 'access', load: async () => (await import('../pages/AccessPage')).AccessPage },
  { path: '*', load: async () => (await import('../pages/NotFoundPage')).NotFoundPage },
];

/** Maintenance and costs of all vehicles used to be one page; it may still be bookmarked. */
const FORMER_SERVICE_PAGE: RouteObject = { path: 'service', loader: () => redirect('/costs') };

const pageRoute = ({ path, index, load }: (typeof PAGES)[number]): RouteObject => {
  const lazy = async () => ({ Component: await loadChunk(load) });
  return index ? { index, lazy } : { path, lazy };
};

export const routes: RouteObject[] = [
  {
    Component: AuthGate,
    ErrorBoundary: RouteError,
    children: [
      {
        Component: AppLayout,
        children: [
          {
            // Inside the layout, so the navigation stays usable when a page fails.
            ErrorBoundary: RouteError,
            HydrateFallback: () => <p className="muted">Lade …</p>,
            children: [...PAGES.map(pageRoute), FORMER_SERVICE_PAGE],
          },
        ],
      },
    ],
  },
];

/** Fetches the other pages ahead, so opening them does not wait for the network. */
export async function preloadPages(): Promise<void> {
  // A failure is not worth a message here: opening the page tries again and reports it.
  await Promise.allSettled(PAGES.map(({ load }) => load()));
}
