import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../app/App';
import type { PerformanceRun } from '../../lib/types';
import { installMockApi, makeLog, makePart, makeProject, makeVehicle, makeVersion, type MockData } from '../../test/mockApi';
import { pretendPhone } from '../../test/phone';
import { VehicleProjects } from './VehicleProjects';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const projects = [
  makeProject({ id: 'p1', title: 'Fahrwerk', status: 'done', partCount: 1, spentCents: 189_000, totalCents: 189_000, budgetCents: null }),
  makeProject({ id: 'p2', title: 'Stage 2', partCount: 2, totalCents: 268_900, budgetCents: 250_000 }),
];
const parts = [
  makePart({ id: 'a', projectId: 'p1', name: 'Gewindefahrwerk', brand: 'KW', partNumber: '35280127', priceCents: 189_000, installedAt: '2025-04-05', needsApproval: true }),
  makePart({ id: 'b', projectId: 'p2', name: 'Downpipe', brand: 'HJS', category: 'exhaust', status: 'ordered', priceCents: 89_900 }),
  makePart({ id: 'c', projectId: 'p2', name: 'Zündkerzen', partNumber: 'PFR7S8EG', category: 'engine', status: 'planned', priceCents: 2_500, quantity: 4 }),
];

function renderBuild({ phone = false, ...data }: MockData & { phone?: boolean } = {}) {
  if (phone) pretendPhone();
  const { calls } = installMockApi([makeVehicle()], { projects, parts, ...data });
  render(<App router={createMemoryRouter([{ path: '/', element: <VehicleProjects vehicleId="v1" /> }])} />);
  return { calls };
}

const press = (element: HTMLElement) => act(async () => void fireEvent.click(element));
const plain = (element: HTMLElement) => element.textContent!.replaceAll('\u00a0', ' ');
const cells = (row: HTMLElement) => within(row).getAllByRole('cell').map(plain);

describe('VehicleProjects', () => {
  it('has a section for every project, what is being worked on first', async () => {
    renderBuild();
    expect((await screen.findAllByRole('heading', { level: 2 })).map(plain)).toEqual(['Stage 2', 'Fahrwerk']);
    expect(screen.getByRole('link', { name: 'Stage 2' }).getAttribute('href')).toBe('/projects/p2');
    expect(plain(screen.getByText(/^In Arbeit\./))).toBe('In Arbeit. 2.689,00 € von 2.500,00 € eingeplant. 189,00 € über dem Budget');
    expect(screen.getByRole('link', { name: 'Neues Projekt' }).getAttribute('href')).toBe('/projects/new?vehicle=v1');
  });

  it('shows the parts of a project with maker, number, state and price', async () => {
    renderBuild();
    const stage = within(await screen.findByRole('region', { name: 'Teile von Stage 2' }));
    const [head, downpipe, plugs] = stage.getAllByRole('row');
    expect(within(head!).getAllByRole('columnheader').map(plain)).toEqual(['Teil', 'Kategorie', 'Marke oder Teilenummer', 'Status', 'Preis', 'Aktionen']);
    expect(cells(downpipe!)).toEqual(['Downpipe', 'Abgasanlage', 'HJS', 'Bestellt', '899,00 €', '']);
    expect(cells(plugs!)).toEqual(['Zündkerzen, 4 Stück', 'Motor', 'PFR7S8EG', 'Geplant', '100,00 €', '']);
    const suspension = within(screen.getByRole('region', { name: 'Teile von Fahrwerk' }));
    expect(cells(suspension.getAllByRole('row')[1]!)).toEqual(['GewindefahrwerkEintragung nötig', 'Fahrwerk', 'KW, 35280127', 'Verbaut am 05.04.2025', '1.890,00 €', '']);
  });

  it('adds a part to its project and changes the state of one', async () => {
    const { calls } = renderBuild();
    await press(await screen.findByRole('button', { name: 'Teil hinzufügen: Stage 2' }));
    fireEvent.change(screen.getByLabelText('Name *'), { target: { value: 'Ansaugung' } });
    await press(screen.getByRole('button', { name: 'Hinzufügen' }));
    expect(calls.find(({ method }) => method === 'POST')).toMatchObject({ url: '/api/projects/p2/parts', body: { name: 'Ansaugung' } });

    await press(await screen.findByRole('button', { name: 'Aktionen für Downpipe' }));
    await press(screen.getByRole('menuitem', { name: 'Als „Verbaut“ markieren' }));
    expect(calls.find(({ method }) => method === 'PATCH')).toMatchObject({ url: '/api/parts/b', body: { status: 'installed' } });
  });

  it('shows the first parts of a long project and the rest on request', async () => {
    renderBuild({ parts: Array.from({ length: 12 }, (_, i) => makePart({ id: `x${i}`, projectId: 'p2', name: `Teil ${i + 1}` })) });
    const table = within(await screen.findByRole('region', { name: 'Teile von Stage 2' }));
    expect(table.getAllByRole('row')).toHaveLength(1 + 8);
    await press(screen.getByRole('button', { name: 'Alle 12 anzeigen' }));
    expect(table.getAllByRole('row')).toHaveLength(1 + 12);
  });

  it('is a list on phones, where completed projects are on their own pages', async () => {
    renderBuild({ phone: true });
    expect((await screen.findAllByRole('heading', { level: 2 })).map(plain)).toEqual(['Stage 2', 'Abgeschlossen']);
    expect(screen.queryByRole('table')).toBeNull();
    const [downpipe] = screen.getAllByRole('listitem');
    expect(plain(downpipe!)).toContain('DownpipeAbgasanlage · HJSBestellt899,00 €');
    expect(screen.getByRole('link', { name: /^Fahrwerk/ }).getAttribute('href')).toBe('/projects/p1');
    expect(screen.queryByText('Gewindefahrwerk')).toBeNull();
  });

  it('begins with the times of the last build on phones, where the overview has no room for them', async () => {
    const run = (seconds: number): PerformanceRun => ({ segment: '0-100', seconds, startT: 0, endKmh: 100, maxGapS: 0.1 });
    const measured: MockData = {
      versions: [makeVersion({ id: 'ver2', number: 2, label: 'Stage 1' }), makeVersion()],
      logs: [makeLog({ id: 'l1', versionId: 'ver1', performance: [run(6.3)] }), makeLog({ id: 'l2', versionId: 'ver2', performance: [run(5.6)] })],
    };
    renderBuild(measured);
    await screen.findByRole('heading', { name: 'Stage 2' });
    expect(screen.queryByRole('heading', { name: 'Messfahrten' })).toBeNull();
    cleanup();
    renderBuild({ phone: true, ...measured });
    expect(await screen.findByText('−0,7 s')).toBeTruthy();
    expect(plain(screen.getAllByRole('heading', { level: 2 })[0]!)).toBe('Messfahrten');
  });

  it('leads to the first project', async () => {
    renderBuild({ projects: [], parts: [] });
    expect(await screen.findByText(/^Noch keine Umbauten\./)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Neues Projekt' }).getAttribute('href')).toBe('/projects/new?vehicle=v1');
  });

  it('says so when there are no parts yet', async () => {
    renderBuild({ parts: [], projects: [makeProject()] });
    expect(await screen.findByText('Noch keine Teile. Füge das erste Teil hinzu.')).toBeTruthy();
  });
});
