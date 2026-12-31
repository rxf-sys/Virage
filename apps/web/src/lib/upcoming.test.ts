import { describe, expect, it } from 'vitest';
import { makeReminder, makeVehicle } from '../test/mockApi';
import type { ExpiringDocument, Reminder } from './types';
import { describeAll, describeBriefly, describeUpcoming, expiringOf, isNear, summarizeUpcoming, upcomingOf } from './upcoming';

const NO_DUE = { nextDate: null, nextKm: null, daysLeft: null, kmLeft: null };
const reminder = (title: string, due: Partial<Reminder['due']> & Pick<Reminder['due'], 'status'>, patch: Partial<Reminder> = {}) =>
  makeReminder({ id: title, title, due: { ...NO_DUE, ...due }, ...patch });

const makeDocument = (patch: Partial<ExpiringDocument> = {}): ExpiringDocument => ({
  id: 'd1',
  vehicleId: 'v1',
  vehicleLabel: 'Volkswagen Golf VII GTI Performance',
  vehiclePlate: 'XX-VG 123',
  kind: 'document',
  category: 'insurance',
  originalName: 'Police 2026.pdf',
  mimeType: 'application/pdf',
  sizeBytes: 1000,
  expiresOn: '2027-01-04',
  createdAt: '2026-01-01T10:00:00.000Z',
  url: '/api/files/d1',
  due: { nextDate: '2027-01-04', nextKm: null, daysLeft: 9, kmLeft: null, status: 'soon' },
  ...patch,
});

describe('upcomingOf', () => {
  it('puts reminders and documents of all vehicles in the order in which they come up', () => {
    const reminders = [
      reminder('Erledigt', { status: 'done' }),
      reminder('Ohne Angaben', { status: 'unknown' }),
      reminder('In 6.000 km, ohne Prognose', { status: 'ok', nextKm: 90_000, kmLeft: 6000 }),
      reminder('Nach Kilometern im Oktober', { status: 'ok', nextKm: 90_000, kmLeft: 6000 }, { expectedDate: '2027-10-14' }),
      reminder('In 600 km, ohne Prognose', { status: 'soon', nextKm: 84_600, kmLeft: 600 }),
      reminder('Im Mai', { status: 'ok', nextDate: '2027-05-02', daysLeft: 127 }),
      reminder('Seit 1.200 km', { status: 'overdue', nextKm: 78_000, kmLeft: -1200 }),
      reminder('Seit 5 Tagen', { status: 'overdue', nextDate: '2026-12-21', daysLeft: -5 }),
      reminder('Seit 60 Tagen', { status: 'overdue', nextDate: '2026-10-27', daysLeft: -60 }),
    ];
    expect(upcomingOf(reminders, [makeDocument()]).map(({ title }) => title)).toEqual([
      'Seit 60 Tagen',
      'Seit 5 Tagen',
      'Seit 1.200 km',
      'In 600 km, ohne Prognose',
      'Versicherung endet',
      'Im Mai',
      'Nach Kilometern im Oktober',
      'In 6.000 km, ohne Prognose',
      'Ohne Angaben',
      'Erledigt',
    ]);
  });

  it('tells when something was done last, and the name of a document', () => {
    const notes = (patch: Partial<Reminder>) => upcomingOf([makeReminder(patch)], [])[0]!.note;
    expect(notes({ lastDoneDate: '2026-01-05', lastDoneKm: 70_735 })).toBe('zuletzt 05.01.2026 bei 70.735\u00a0km');
    expect(notes({ lastDoneDate: '2026-01-05', lastDoneKm: null })).toBe('zuletzt 05.01.2026');
    expect(notes({ lastDoneDate: null, lastDoneKm: 70_735 })).toBe('zuletzt bei 70.735\u00a0km');
    expect(notes({ lastDoneDate: null, lastDoneKm: null })).toBeNull();
    expect(upcomingOf([], [makeDocument()])[0]).toMatchObject({ key: 'document-d1', note: 'Police 2026.pdf' });
  });
});

describe('expiringOf', () => {
  it('finds the documents of a car that run out some day', () => {
    const { vehicleLabel, vehiclePlate, ...file } = makeDocument();
    const invoice = { ...file, id: 'd2', expiresOn: null, due: null };
    expect(expiringOf(makeVehicle(), [invoice, file])).toEqual([{ ...file, vehicleLabel, vehiclePlate }]);
  });
});

describe('describeUpcoming', () => {
  const when = (daysLeft: number, status: 'overdue' | 'soon') =>
    describeUpcoming(upcomingOf([], [makeDocument({ due: { nextDate: '2027-01-04', nextKm: null, daysLeft, kmLeft: null, status } })])[0]!);

  it('says that a document ran out instead of being overdue', () => {
    expect(when(9, 'soon')).toBe('in 9 Tagen, 04.01.2027');
    expect(when(1, 'soon')).toBe('morgen');
    expect(when(0, 'soon')).toBe('heute');
    expect(when(-3, 'overdue')).toBe('seit 3 Tagen abgelaufen');
  });

  it('uses the words of the reminders for everything else', () => {
    expect(describeUpcoming(upcomingOf([reminder('HU', { status: 'overdue', nextDate: '2026-10-27', daysLeft: -60 })], [])[0]!)).toBe('seit 60 Tagen überfällig');
  });
});

describe('isNear', () => {
  const near = (due: Parameters<typeof reminder>[1], patch?: Partial<Reminder>) => isNear(upcomingOf([reminder('x', due, patch)], [])[0]!, '2027-03-31');

  it('covers everything up to a day, and what is due soon by mileage', () => {
    expect(near({ status: 'overdue', nextDate: '2026-10-27', daysLeft: -60 })).toBe(true);
    expect(near({ status: 'soon', nextKm: 84_600, kmLeft: 600 })).toBe(true);
    expect(near({ status: 'ok', nextDate: '2027-03-31', daysLeft: 90 })).toBe(true);
    expect(near({ status: 'ok', nextDate: '2027-04-01', daysLeft: 91 })).toBe(false);
    expect(near({ status: 'ok', nextKm: 90_000, kmLeft: 6000 }, { expectedDate: '2027-03-14' })).toBe(true);
    expect(near({ status: 'ok', nextKm: 90_000, kmLeft: 6000 })).toBe(false);
    expect(near({ status: 'unknown' })).toBe(false);
    expect(near({ status: 'done' })).toBe(false);
  });
});

describe('summarizeUpcoming', () => {
  const summary = (...reminders: Reminder[]) => summarizeUpcoming(upcomingOf(reminders, []));
  const overdue = reminder('a', { status: 'overdue', nextDate: '2026-10-27', daysLeft: -60 });
  const inDays = reminder('b', { status: 'soon', nextDate: '2027-01-05', daysLeft: 10 });
  const inKm = reminder('c', { status: 'soon', nextKm: 84_600, kmLeft: 600 }, { expectedDate: '2027-03-08' });
  const later = reminder('d', { status: 'ok', nextDate: '2027-05-02', daysLeft: 127 });

  it('counts what is overdue and what comes next', () => {
    expect(summary(overdue, inDays, { ...inDays, id: 'e' }, later)).toEqual({ overdue: '1 Termin überfällig', soon: '2 in den nächsten 30 Tagen' });
    expect(summary(overdue, { ...overdue, id: 'f' })).toEqual({ overdue: '2 Termine überfällig', soon: null });
    expect(summary(inDays, later)).toEqual({ overdue: null, soon: '1 Termin in den nächsten 30 Tagen' });
    expect(summary(inDays, inKm)).toEqual({ overdue: null, soon: '2 Termine in den nächsten 30 Tagen oder 1.000\u00a0km' });
    expect(summary(later)).toEqual({ overdue: null, soon: 'Nichts in den nächsten 30 Tagen oder 1.000\u00a0km' });
  });
});

describe('describeBriefly', () => {
  const brief = (due: Partial<Reminder['due']>, expectedDate: string | null = null) =>
    describeBriefly(upcomingOf([makeReminder({ due: { nextDate: null, nextKm: null, daysLeft: null, kmLeft: null, status: 'ok', ...due }, expectedDate })], [])[0]!);

  it('names the day, or what is expected instead of the mileage', () => {
    expect(brief({ nextDate: '2028-04-30', daysLeft: 480 })).toBe('30.04.2028');
    expect(brief({ nextDate: '2028-04-30', daysLeft: 480, nextKm: 90_000, kmLeft: 15_000 }, '2027-10-12')).toBe('etwa Oktober 2027');
    expect(brief({ nextKm: 90_000, kmLeft: 15_000 })).toBe('bei 90.000\u00a0km');
  });

  it('says all of it as soon as it matters', () => {
    expect(brief({ nextKm: 99_000, kmLeft: 602, status: 'soon' }, '2027-03-08')).toBe('noch 602\u00a0km, etwa März 2027');
  });
});

describe('describeAll', () => {
  const all = (...reminders: Reminder[]) => describeAll(upcomingOf(reminders, []));
  const inApril = reminder('HU', { status: 'ok', nextDate: '2028-04-30', daysLeft: 486 });
  const byMileage = reminder('Haldex', { status: 'ok', nextKm: 90_000, kmLeft: 6000 });

  it('counts the appointments and says how far they reach', () => {
    expect(all(inApril, reminder('Ölwechsel', { status: 'soon', nextDate: '2027-01-05', daysLeft: 5 }), byMileage)).toBe('Alle 3 Termine bis April 2028');
    expect(all({ ...byMileage, expectedDate: '2028-06-01' }, inApril)).toBe('Alle 2 Termine bis Juni 2028');
    expect(all(byMileage, reminder('DSG', { status: 'unknown' }))).toBe('Alle 2 Termine');
  });

  it('says when the only one is', () => {
    expect(all(inApril)).toBe('Ein Termin im April 2028');
    expect(all(byMileage)).toBe('Ein Termin ohne Datum');
  });
});
