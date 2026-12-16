import { describe, expect, it } from 'vitest';
import { describeDue } from './maintenance';

const due = (patch: Partial<Parameters<typeof describeDue>[0]>) => ({
  nextDate: null,
  nextKm: null,
  daysLeft: null,
  kmLeft: null,
  status: 'ok' as const,
  ...patch,
});

describe('describeDue', () => {
  it('describes days and kilometres left', () => {
    expect(describeDue(due({ daysLeft: 75, kmLeft: 1500 }))).toBe('in 75 Tagen · noch 1.500 km');
    expect(describeDue(due({ daysLeft: 0 }))).toBe('heute fällig');
    expect(describeDue(due({ daysLeft: 1 }))).toBe('morgen fällig');
  });

  it('describes overdue reminders', () => {
    expect(describeDue(due({ status: 'overdue', daysLeft: -1, kmLeft: -1200 }))).toBe('seit 1 Tag überfällig · 1.200 km drüber');
  });

  it('falls back to the due mileage without a current mileage', () => {
    expect(describeDue(due({ nextKm: 113500 }))).toBe('bei 113.500 km');
  });

  it('handles done and unknown', () => {
    expect(describeDue(due({ status: 'done' }))).toBe('Erledigt');
    expect(describeDue(due({ status: 'unknown' }))).toMatch(/zuletzt/);
  });
});
