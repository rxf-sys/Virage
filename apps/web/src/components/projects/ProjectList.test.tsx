import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '../../lib/queryClient';
import type { ProjectSummary } from '../../lib/types';
import { installMockApi, makeProject, makeVehicle } from '../../test/mockApi';
import { ProjectList } from './ProjectList';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const rowOf = (patch: Partial<ProjectSummary>, showVehicle = false) => {
  installMockApi([makeVehicle()]);
  render(
    <QueryClientProvider client={createQueryClient()}>
      <MemoryRouter>
        <ProjectList projects={[makeProject(patch)]} showVehicle={showVehicle} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return screen.getByRole('link').textContent!.replace(/\s/g, ' ');
};

describe('ProjectList', () => {
  it('begins with what is being worked on', () => {
    const projects = (['done', 'planned', 'active'] as const).map((status) => makeProject({ id: status, title: status, status }));
    render(<ProjectList projects={projects} />, { wrapper: MemoryRouter });
    expect(screen.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual(['/projects/active', '/projects/planned', '/projects/done']);
  });

  it('tells what is spent of the budget and what is still to come', () => {
    const row = rowOf({ partCount: 2, spentCents: 99_900, totalCents: 142_800, budgetCents: 250_000 });
    expect(row).toContain('Stage 1');
    expect(row).toContain('999 € von 2.500 €');
    expect(row).toContain('In Arbeit, 2 Teile, 429 € noch geplant');
    expect(screen.getByRole('link').getAttribute('href')).toBe('/projects/p1');
  });

  it('leaves out what is not known', () => {
    const row = rowOf({ status: 'planned', budgetCents: null });
    expect(row).toContain('0 €');
    expect(row).not.toContain('von');
    expect(row).toContain('Geplant, noch keine Teile');
    expect(row).not.toContain('noch geplant');
  });

  it('warns if the parts cost more than was planned', () => {
    expect(rowOf({ partCount: 1, spentCents: 99_900, totalCents: 142_800, budgetCents: 100_000 })).toContain('1 Teil, 429 € noch geplant428 € über dem Budget');
  });

  it('names the car where projects of all cars come together', () => {
    rowOf({}, true);
    expect(screen.getByRole('img', { name: 'Kennzeichen XX-VG 123' })).toBeTruthy();
  });
});
