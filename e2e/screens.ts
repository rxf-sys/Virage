import fs from 'node:fs';
import path from 'node:path';
import { expect, type Page } from '@playwright/test';

export const IDS_FILE = path.join(import.meta.dirname, '.output-ids.json');

export interface SeedIds {
  golf: string;
  s3: string;
  project: string;
  log: string;
  coding: string;
}

export const readIds = () => JSON.parse(fs.readFileSync(IDS_FILE, 'utf8')) as SeedIds;

interface Screen {
  name: string;
  url: (ids: SeedIds) => string;
  /** Opens a form or dialog before the checks run. */
  open?: (page: Page) => Promise<void>;
}

const golf = (suffix: string) => (ids: SeedIds) => `/vehicles/${ids.golf}${suffix}`;

async function choose(page: Page, menu: string, entry: string) {
  await page.getByRole('button', { name: menu }).click();
  await page.getByRole('menuitem', { name: entry }).click();
}

export const SCREENS: Screen[] = [
  { name: 'garage', url: () => '/' },
  { name: 'vehicle overview', url: golf('') },
  { name: 'vehicle build', url: golf('?tab=build') },
  { name: 'vehicle service', url: golf('?tab=service') },
  { name: 'vehicle data', url: golf('?tab=data') },
  { name: 'vehicle edit', url: golf('/edit') },
  { name: 'compare', url: golf('/compare') },
  { name: 'dossier', url: golf('/dossier') },
  { name: 'projects', url: () => '/projects' },
  { name: 'project', url: (ids) => `/projects/${ids.project}` },
  { name: 'project new', url: () => '/projects/new' },
  { name: 'parts', url: () => '/parts' },
  { name: 'log', url: (ids) => `/logs/${ids.log}` },
  { name: 'coding', url: (ids) => `/vehicles/${ids.golf}/codings/${ids.coding}` },
  { name: 'live', url: () => '/live' },
  { name: 'service', url: () => '/service' },
  { name: 'settings', url: () => '/settings' },
  { name: 'notifications', url: () => '/notifications' },
  { name: 'integrations', url: () => '/integrations' },
  { name: 'not found', url: () => '/gibt-es-nicht' },
  {
    name: 'search',
    url: () => '/projects',
    open: async (page) => {
      await page.keyboard.press('Control+k');
      await page.getByRole('menuitem', { name: 'Garage' }).waitFor();
    },
  },
  {
    name: 'search without results',
    url: () => '/projects',
    open: async (page) => {
      await page.keyboard.press('Control+k');
      await page.getByRole('searchbox', { name: 'Suchen' }).fill('xyz');
    },
  },
  {
    name: 'project delete confirmation',
    url: (ids) => `/projects/${ids.project}`,
    open: (page) => choose(page, 'Aktionen für das Projekt', 'Projekt löschen'),
  },
  {
    name: 'part menu',
    url: (ids) => `/projects/${ids.project}`,
    open: (page) => page.getByRole('button', { name: /^Aktionen für (?!das)/ }).first().click(),
  },
  {
    name: 'part form',
    url: (ids) => `/projects/${ids.project}`,
    open: (page) => page.getByRole('button', { name: 'Teil hinzufügen' }).click(),
  },
  {
    name: 'live dashboard',
    url: () => '/live',
    open: async (page) => {
      await page.getByRole('button', { name: 'Simulator starten' }).click();
      await page.getByRole('combobox', { name: 'Dashboard' }).selectOption('Rennstrecke');
    },
  },
  {
    name: 'full screen gauges',
    url: () => '/live',
    open: async (page) => {
      await page.getByRole('button', { name: 'Simulator starten' }).click();
      await page.getByRole('combobox', { name: 'Dashboard' }).selectOption('Rennstrecke');
      await page.getByRole('button', { name: 'Vollbild' }).click();
    },
  },
  {
    name: 'dashboard form',
    url: () => '/live',
    open: (page) => page.getByRole('button', { name: 'Dashboard anlegen' }).click(),
  },
  {
    name: 'own value form',
    url: () => '/live',
    open: (page) => page.getByRole('button', { name: 'Messwert anlegen' }).click(),
  },
  {
    name: 'webhook form',
    url: () => '/integrations',
    open: (page) => page.getByRole('button', { name: 'Webhook anlegen' }).click(),
  },
  {
    name: 'stock form',
    url: () => '/parts',
    open: (page) => page.getByRole('button', { name: 'Artikel hinzufügen' }).click(),
  },
  {
    name: 'service form',
    url: golf('?tab=service'),
    open: (page) => page.getByRole('button', { name: 'Wartung eintragen' }).click(),
  },
  {
    name: 'purchase price form',
    url: golf('?tab=build'),
    open: (page) => choose(page, 'Weitere Aktionen zur Wertentwicklung', 'Kaufpreis bearbeiten'),
  },
  {
    name: 'document form with an error',
    url: golf('?tab=data'),
    open: async (page) => {
      await page.getByRole('button', { name: 'Dokument hochladen' }).click();
      await page.getByRole('button', { name: 'Hochladen', exact: true }).click();
    },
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
