import { describe, expect, it } from 'vitest';
import { buildCalendar } from './calendar.js';
import type { DueItem } from './due.js';
import { computeDue } from './maintenance.js';

const TIMING = { intervalMonths: null, intervalKm: null, lastDoneDate: null, lastDoneKm: null, dueDate: null, dueKm: null };
const item = (patch: Partial<DueItem> = {}): DueItem => ({
  id: 'r1',
  kind: 'reminder',
  title: 'HU / AU',
  vehicleId: 'v1',
  vehicleLabel: 'Audi S3',
  due: computeDue({ ...TIMING, dueDate: '2026-12-31' }, null, '2026-12-01'),
  path: '/vehicles/v1?tab=service',
  updatedAt: '2026-11-02T10:20:30.123Z',
  ...patch,
});
const unfold = (calendar: string) => calendar.replaceAll('\r\n ', '').split('\r\n');

describe('buildCalendar', () => {
  it('writes an all-day event that ends on the next day', () => {
    expect(unfold(buildCalendar([item()], 'https://virage.example')).slice(7, -2)).toEqual([
      'BEGIN:VEVENT',
      'UID:r1@virage',
      'DTSTAMP:20261102T102030Z',
      'DTSTART;VALUE=DATE:20261231',
      'DTEND;VALUE=DATE:20270101',
      'SUMMARY:HU / AU · Audi S3',
      'URL:https://virage.example/vehicles/v1?tab=service',
      'TRANSP:TRANSPARENT',
      'END:VEVENT',
    ]);
  });

  it('mentions the mileage and leaves out what is only due by mileage', () => {
    const both = item({ due: computeDue({ ...TIMING, dueDate: '2026-12-31', dueKm: 90_000 }, 80_000, '2026-12-01') });
    const mileageOnly = item({ id: 'r2', due: computeDue({ ...TIMING, dueKm: 90_000 }, 80_000, '2026-12-01') });
    const lines = unfold(buildCalendar([both, mileageOnly]));
    expect(lines).toContain('DESCRIPTION:oder bei 90.000 km');
    expect(lines.filter((line) => line === 'BEGIN:VEVENT')).toHaveLength(1);
  });

  it('escapes text and folds long lines between characters', () => {
    const title = `Öl; Filter, und\nmehr \\ ${'ü'.repeat(80)}`;
    const calendar = buildCalendar([item({ title })]);
    expect(calendar.split('\r\n').every((line) => Buffer.byteLength(line) <= 75)).toBe(true);
    expect(unfold(calendar)).toContain(`SUMMARY:Öl\\; Filter\\, und\\nmehr \\\\ ${'ü'.repeat(80)} · Audi S3`);
  });
});
