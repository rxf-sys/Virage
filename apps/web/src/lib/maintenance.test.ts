import { describe, expect, it } from 'vitest';
import { describeDue, describeWhen, firstDueOn, summarizeService } from './maintenance';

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

describe('describeWhen', () => {
  const when = (patch: Partial<Parameters<typeof describeDue>[0]>, expectedDate: string | null = null) => describeWhen({ due: due(patch), expectedDate });

  it('says since when something is overdue', () => {
    expect(when({ status: 'overdue', nextDate: '2026-10-27', daysLeft: -60 })).toBe('seit 60 Tagen überfällig');
    expect(when({ status: 'overdue', nextDate: '2026-12-25', daysLeft: -1 })).toBe('seit 1 Tag überfällig');
    expect(when({ status: 'overdue', nextKm: 78_000, kmLeft: -1200 })).toBe('seit 1.200\u00a0km überfällig');
    expect(when({ status: 'overdue', nextDate: '2026-12-25', daysLeft: -1, nextKm: 78_000, kmLeft: -1200 })).toBe('seit 1 Tag und 1.200\u00a0km überfällig');
    expect(when({ status: 'overdue', nextDate: '2027-03-01', daysLeft: 60, nextKm: 78_000, kmLeft: -1200 })).toBe('seit 1.200\u00a0km überfällig');
  });

  it('counts the days of the next weeks and names a later day', () => {
    expect(when({ status: 'soon', nextDate: '2026-12-26', daysLeft: 0 })).toBe('heute fällig');
    expect(when({ status: 'soon', nextDate: '2026-12-27', daysLeft: 1 })).toBe('morgen fällig');
    expect(when({ status: 'soon', nextDate: '2027-01-05', daysLeft: 10 })).toBe('in 10 Tagen, 05.01.2027');
    expect(when({ nextDate: '2027-04-04', daysLeft: 99 })).toBe('in 99 Tagen, 04.04.2027');
    expect(when({ nextDate: '2028-04-19', daysLeft: 480 })).toBe('19.04.2028');
  });

  it('names the mileage and the likely month if that comes first', () => {
    expect(when({ nextKm: 85_524, kmLeft: 6926 }, '2027-10-14')).toBe('bei 85.524\u00a0km, etwa Oktober 2027');
    expect(when({ nextDate: '2028-04-19', daysLeft: 480, nextKm: 85_524, kmLeft: 6926 }, '2027-10-14')).toBe('bei 85.524\u00a0km, etwa Oktober 2027');
    expect(when({ nextDate: '2027-01-05', daysLeft: 10, nextKm: 85_524, kmLeft: 6926 }, '2027-10-14')).toBe('in 10 Tagen, 05.01.2027');
  });

  it('counts the last kilometres', () => {
    expect(when({ status: 'soon', nextKm: 79_200, kmLeft: 602 }, '2027-03-08')).toBe('noch 602\u00a0km, etwa März 2027');
    expect(when({ status: 'soon', nextDate: '2027-06-01', daysLeft: 157, nextKm: 79_200, kmLeft: 602 })).toBe('noch 602\u00a0km');
  });

  it('does without a forecast', () => {
    expect(when({ nextKm: 85_524, kmLeft: 6926 })).toBe('bei 85.524\u00a0km, noch 6.926\u00a0km');
    expect(when({ nextKm: 85_524 })).toBe('bei 85.524\u00a0km');
    expect(when({ nextDate: '2028-04-19', daysLeft: 480, nextKm: 99_000, kmLeft: 20_402 })).toBe('19.04.2028 oder bei 99.000\u00a0km');
  });

  it('leaves it to the short text if there is nothing to come', () => {
    expect(when({ status: 'done' })).toBe('Erledigt');
    expect(when({ status: 'unknown' })).toMatch(/zuletzt/);
  });
});

describe('firstDueOn', () => {
  it('takes the date or the forecast, whichever is earlier', () => {
    expect(firstDueOn({ due: due({ nextDate: '2027-01-05' }), expectedDate: '2027-10-14' })).toBe('2027-01-05');
    expect(firstDueOn({ due: due({ nextDate: '2028-01-05' }), expectedDate: '2027-10-14' })).toBe('2027-10-14');
    expect(firstDueOn({ due: due({}), expectedDate: '2027-10-14' })).toBe('2027-10-14');
    expect(firstDueOn({ due: due({}), expectedDate: null })).toBeNull();
  });
});

describe('summarizeService', () => {
  it('counts the entries and adds up what is known of their prices', () => {
    expect(summarizeService([{ costCents: 42_000 }, { costCents: null }, { costCents: 81_900 }])).toBe('3 Einträge, zusammen 1.239,00\u00a0€.');
    expect(summarizeService([{ costCents: 42_000 }])).toBe('1 Eintrag, 420,00\u00a0€.');
    expect(summarizeService([{ costCents: null }, { costCents: null }])).toBe('2 Einträge.');
  });
});
