import { formatNumber } from './format';
import type { Reminder, ReminderCreate, ServiceType } from './types';

export interface ReminderPreset {
  type: ServiceType;
  title: string;
  intervalMonths: number | null;
  intervalKm: number | null;
}

/**
 * Typical VW group intervals as a starting point. They differ by engine, gearbox and service regime
 * (fixed vs. LongLife), so the form shows them as editable suggestions.
 */
export const REMINDER_PRESETS: ReminderPreset[] = [
  { type: 'oil', title: 'Ölwechsel (Festintervall)', intervalMonths: 12, intervalKm: 15000 },
  { type: 'inspection', title: 'Inspektion', intervalMonths: 24, intervalKm: 30000 },
  { type: 'hu', title: 'HU / AU', intervalMonths: 24, intervalKm: null },
  { type: 'fluids', title: 'Bremsflüssigkeit', intervalMonths: 24, intervalKm: null },
  { type: 'gearbox', title: 'DSG-Ölwechsel', intervalMonths: null, intervalKm: 60000 },
  { type: 'haldex', title: 'Haldex-Ölwechsel', intervalMonths: 36, intervalKm: null },
  { type: 'sparkPlugs', title: 'Zündkerzen', intervalMonths: 72, intervalKm: 60000 },
];

export const presetToInput = (preset: ReminderPreset): Partial<ReminderCreate> => ({ ...preset });

/** Short German description of when a reminder is due, e.g. "in 12 Tagen · noch 800 km". */
export function describeDue(due: Reminder['due']): string {
  if (due.status === 'done') return 'Erledigt';
  if (due.status === 'unknown') return 'Noch kein Fälligkeitsdatum. Trage ein, wann es zuletzt gemacht wurde.';
  const parts: string[] = [];
  if (due.daysLeft !== null) {
    const d = due.daysLeft;
    if (d < 0) parts.push(`seit ${formatNumber(-d)} ${-d === 1 ? 'Tag' : 'Tagen'} überfällig`);
    else if (d === 0) parts.push('heute fällig');
    else if (d === 1) parts.push('morgen fällig');
    else parts.push(`in ${formatNumber(d)} Tagen`);
  }
  if (due.kmLeft !== null) {
    const km = due.kmLeft;
    parts.push(km < 0 ? `${formatNumber(-km)} km drüber` : `noch ${formatNumber(km)} km`);
  } else if (due.nextKm !== null) {
    parts.push(`bei ${formatNumber(due.nextKm)} km`);
  }
  return parts.join(' · ');
}

/** Whether it is overdue or due in the next 30 days or 1,000 km. */
export const needsAttention = ({ due }: { due: { status: string } | null }) => due?.status === 'overdue' || due?.status === 'soon';

export const DUE_LABELS: Record<Reminder['due']['status'], string> = {
  overdue: 'Überfällig',
  soon: 'Bald fällig',
  ok: 'Im Plan',
  done: 'Erledigt',
  unknown: 'Offen',
};

export const isoToday = () => new Date().toISOString().slice(0, 10);
