import { formatDate } from './format';
import { formatEuro } from './money';
import { PROJECT_STATUS_LABELS, type ProjectStatus, type ProjectSummary } from './types';

const ORDER: ProjectStatus[] = ['active', 'planned', 'done'];

/** What is being worked on comes first, what is completed last. */
export const sortProjects = <T extends { status: ProjectStatus }>(projects: T[]): T[] =>
  projects.toSorted((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status));

/** Its state and its money in two short sentences. */
export function describeProject({ status, completedAt, partCount, spentCents, totalCents, budgetCents }: ProjectSummary): string {
  const done = status === 'done';
  const state = `${PROJECT_STATUS_LABELS[status]}${done && completedAt ? ` am ${formatDate(completedAt)}` : ''}.`;
  if (partCount === 0) return budgetCents === null ? state : `${state} Budget ${formatEuro(budgetCents)}.`;
  const budget = budgetCents === null ? '' : ` von ${formatEuro(budgetCents)}`;
  return `${state} ${formatEuro(done ? spentCents : totalCents)}${budget} ${done ? 'ausgegeben' : 'eingeplant'}.`;
}
