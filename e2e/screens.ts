import fs from 'node:fs';
import path from 'node:path';
import { expect, type Page } from '@playwright/test';

export const IDS_FILE = path.join(import.meta.dirname, '.output-ids.json');

export interface SeedIds {
  golf: string;
  s3: string;
  project: string;
  log: string;
}

export const readIds = () => JSON.parse(fs.readFileSync(IDS_FILE, 'utf8')) as SeedIds;

interface Screen {
  name: string;
  url: (ids: SeedIds) => string;
  /** Opens a form or dialog before the checks run. */
  open?: (page: Page) => Promise<void>;
}

const golf = (suffix: string) => (ids: SeedIds) => `/vehicles/${ids.golf}${suffix}`;

export const SCREENS: Screen[] = [
  { name: 'garage', url: () => '/' },
  { name: 'vehicle overview', url: golf('') },
  { name: 'vehicle build', url: golf('?tab=build') },
  { name: 'vehicle service', url: golf('?tab=service') },
  { name: 'vehicle fuel', url: golf('?tab=fuel') },
  { name: 'vehicle logs', url: golf('?tab=logs') },
  { name: 'vehicle documents', url: golf('?tab=documents') },
  { name: 'vehicle edit', url: golf('/edit') },
  { name: 'compare', url: golf('/compare') },
  { name: 'dossier', url: golf('/dossier') },
  { name: 'projects', url: () => '/projects' },
  { name: 'project', url: (ids) => `/projects/${ids.project}` },
  { name: 'project new', url: () => '/projects/new' },
  { name: 'log', url: (ids) => `/logs/${ids.log}` },
  { name: 'live', url: () => '/live' },
  { name: 'service', url: () => '/service' },
  { name: 'settings', url: () => '/settings' },
  { name: 'not found', url: () => '/gibt-es-nicht' },
  {
    name: 'project delete confirmation',
    url: (ids) => `/projects/${ids.project}`,
    open: (page) => page.getByRole('button', { name: 'Löschen', exact: true }).first().click(),
  },
  {
    name: 'purchase price form',
    url: golf('?tab=build'),
    open: (page) => page.getByRole('button', { name: 'Kaufpreis bearbeiten' }).click(),
  },
  {
    name: 'document expiry form',
    url: golf('?tab=documents'),
    open: (page) => page.getByRole('button', { name: /^Ablaufdatum/ }).first().click(),
  },
  {
    name: 'live simulator',
    url: () => '/live',
    open: async (page) => {
      await page.getByRole('button', { name: 'Simulator starten' }).click();
      await page.getByRole('button', { name: 'Fehler auslesen' }).click();
      await page.getByRole('list', { name: 'Fehlercodes' }).getByRole('listitem').first().waitFor();
    },
  },
];

export async function openScreen(page: Page, screen: Screen) {
  const blocked: string[] = [];
  page.on('console', (message) => {
    if (message.text().includes('Content Security Policy')) blocked.push(message.text());
  });
  await page.goto(screen.url(readIds()), { waitUntil: 'networkidle' });
  await screen.open?.(page);
  // Colours and sizes are only meaningful once everything has faded in.
  await page.waitForFunction(() => {
    const running = document.getAnimations().some((a) => a.playState === 'running' && a.effect?.getTiming().iterations !== Infinity);
    const fading = [...document.querySelectorAll<HTMLElement>('main [style*="opacity"]:not(svg *)')].some((el) => Number(el.style.opacity) < 1);
    return !running && !fading;
  }, undefined, { timeout: 5_000 });
  expect(blocked, 'blocked by the Content Security Policy').toEqual([]);
}
