import { describe, expect, it } from 'vitest';
import { addMonths, compareDue, computeDue, daysBetween } from './maintenance.js';

const timing = (patch: Partial<Parameters<typeof computeDue>[0]> = {}) => ({
  intervalMonths: null,
  intervalKm: null,
  lastDoneDate: null,
  lastDoneKm: null,
  dueDate: null,
  dueKm: null,
  ...patch,
});

describe('date helpers', () => {
  it('adds months and clamps to the month end', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2028-01-31', 1)).toBe('2028-02-29');
    expect(addMonths('2026-11-15', 24)).toBe('2028-11-15');
    expect(addMonths('2026-12-01', 1)).toBe('2027-01-01');
  });

  it('counts days across DST and years', () => {
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2);
    expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1);
    expect(daysBetween('2026-12-16', '2026-12-01')).toBe(-15);
  });
});

describe('computeDue', () => {
  const today = '2026-12-16';

  it('counts the time interval from the last service', () => {
    const due = computeDue(timing({ intervalMonths: 12, lastDoneDate: '2026-03-01' }), null, today);
    expect(due).toMatchObject({ nextDate: '2027-03-01', status: 'ok' });
    expect(due.daysLeft).toBe(75);
  });

  it('is overdue when either date or mileage has passed', () => {
    const r = timing({ intervalMonths: 24, intervalKm: 15000, lastDoneDate: '2026-01-01', lastDoneKm: 80000 });
    expect(computeDue(r, 96000, today)).toMatchObject({ nextKm: 95000, kmLeft: -1000, status: 'overdue' });
    expect(computeDue(r, 90000, today).status).toBe('ok');
  });

  it('is due soon within 30 days or 1.000 km', () => {
    expect(computeDue(timing({ dueDate: '2027-01-10' }), null, today).status).toBe('soon');
    expect(computeDue(timing({ dueKm: 100500 }), 99600, today).status).toBe('soon');
    expect(computeDue(timing({ dueDate: today }), null, today).status).toBe('soon');
  });

  it('uses fixed due values until done once, then the interval', () => {
    const hu = timing({ intervalMonths: 24, dueDate: '2026-11-30' });
    expect(computeDue(hu, null, today)).toMatchObject({ nextDate: '2026-11-30', status: 'overdue' });
    expect(computeDue({ ...hu, lastDoneDate: '2026-12-10' }, null, today)).toMatchObject({ nextDate: '2028-12-10', status: 'ok' });
  });

  it('marks one-off tasks done and unknown ones as unknown', () => {
    expect(computeDue(timing({ dueDate: '2026-12-01', lastDoneDate: '2026-12-02' }), null, today).status).toBe('done');
    expect(computeDue(timing({ intervalKm: 10000 }), 50000, today).status).toBe('unknown');
  });

  it('ignores mileage when the current mileage is unknown', () => {
    expect(computeDue(timing({ dueKm: 1000 }), null, today)).toMatchObject({ nextKm: 1000, kmLeft: null, status: 'ok' });
  });

  it('sorts by urgency, then by nearest date', () => {
    const list = [
      computeDue(timing({ dueDate: '2027-06-01' }), null, today),
      computeDue(timing({ dueDate: '2026-12-01' }), null, today),
      computeDue(timing({ dueDate: '2027-03-01' }), null, today),
    ].sort(compareDue);
    expect(list.map((d) => d.nextDate)).toEqual(['2026-12-01', '2027-03-01', '2027-06-01']);
  });
});
