import { describe, expect, it } from 'vitest';
import { makeProject } from '../test/mockApi';
import type { ProjectSummary } from './types';
import { describeProject, sortProjects } from './projects';

const text = (patch: Partial<ProjectSummary>) => describeProject(makeProject(patch)).replaceAll('\u00a0', ' ');

describe('sortProjects', () => {
  it('begins with what is being worked on and ends with what is completed', () => {
    const projects = [
      { id: 'a', status: 'done' },
      { id: 'b', status: 'planned' },
      { id: 'c', status: 'active' },
      { id: 'd', status: 'planned' },
    ] as const;
    expect(sortProjects([...projects]).map(({ id }) => id)).toEqual(['c', 'b', 'd', 'a']);
  });
});

describe('describeProject', () => {
  it('tells how much of the budget is planned', () => {
    expect(text({ partCount: 3, totalCents: 368_780, budgetCents: 450_000 })).toBe('In Arbeit. 3.687,80 € von 4.500,00 € eingeplant.');
    expect(text({ partCount: 3, totalCents: 368_780, budgetCents: null })).toBe('In Arbeit. 3.687,80 € eingeplant.');
  });

  it('tells what a completed project has cost and since when it is done', () => {
    const done = { status: 'done', completedAt: '2025-04-05T10:00:00.000Z', partCount: 2, spentCents: 231_000, totalCents: 231_000 } as const;
    expect(text({ ...done, budgetCents: 250_000 })).toBe('Abgeschlossen am 05.04.2025. 2.310,00 € von 2.500,00 € ausgegeben.');
    expect(text({ ...done, completedAt: null, budgetCents: null })).toBe('Abgeschlossen. 2.310,00 € ausgegeben.');
  });

  it('has no sum without parts', () => {
    expect(text({ status: 'planned', budgetCents: 450_000 })).toBe('Geplant. Budget 4.500,00 €.');
    expect(text({ status: 'planned', budgetCents: null })).toBe('Geplant.');
  });
});
