import { describe, expect, it } from 'vitest';
import { makeEntry } from '../test/mockApi';
import { describeEntries, describePace, describePlace } from './timeline';

describe('describePlace', () => {
  it('names the day and the mileage as far as it is known', () => {
    expect(describePlace(makeEntry({ date: '2025-04-05', mileageKm: 70_012 }))).toBe('05.04.2025, 70.012\u00a0km');
    expect(describePlace(makeEntry({ date: '2025-04-05', mileageKm: 70_012, estimated: true }))).toBe('05.04.2025, etwa 70.000\u00a0km');
    expect(describePlace(makeEntry({ date: '2025-04-05', mileageKm: null }))).toBe('05.04.2025');
  });
});

describe('describePace', () => {
  it('tells about how much is driven', () => {
    expect(describePace(684.2)).toBe('680\u00a0km im Monat');
    expect(describePace(1_236)).toBe('1.240\u00a0km im Monat');
  });

  it('is silent about a car that is not moved', () => {
    expect(describePace(3)).toBeNull();
    expect(describePace(null)).toBeNull();
  });
});

describe('describeEntries', () => {
  it('tells one entry with its price', () => {
    expect(describeEntries([makeEntry({ title: 'Inspektion', date: '2025-04-05', mileageKm: 70_012, costCents: 42_000 })])).toBe(
      '05.04.2025, 70.012\u00a0km: Inspektion, 420\u00a0€',
    );
    expect(describeEntries([makeEntry({ title: 'Auto-Scan', date: '2025-04-05', mileageKm: null, costCents: null })])).toBe('05.04.2025: Auto-Scan');
  });

  it('tells several entries from when to when, and names only some of them', () => {
    const entries = ['Fahrwerk', 'Felgen', 'Reifen', 'Bremsen', 'Spoiler'].map((title, i) =>
      makeEntry({ id: title, title, date: `2025-04-0${i + 1}`, costCents: 10_000 }),
    );
    expect(describeEntries(entries)).toBe('01.04.2025 bis 05.04.2025: Fahrwerk, Felgen, Reifen und 2 mehr, 500\u00a0€');
    expect(describeEntries(entries.slice(0, 2).map((entry) => ({ ...entry, date: '2025-04-01', mileageKm: 70_000 })))).toBe(
      '01.04.2025, 70.000\u00a0km: Fahrwerk, Felgen, 200\u00a0€',
    );
  });
});
