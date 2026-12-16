import { describe, expect, it } from 'vitest';
import { changeDetails, describeChange, formatFieldValue } from './describe';
import type { Change } from './types';

const nbsp = (s: string) => s.replace(/\u00a0/g, ' ');

const change = (patch: Partial<Change>): Change => ({
  id: 'c1',
  vehicleId: 'v1',
  entity: 'part',
  entityId: 'p1',
  action: 'update',
  label: 'Downpipe',
  diff: {},
  createdAt: '2026-12-16T10:00:00.000Z',
  ...patch,
});

describe('formatFieldValue', () => {
  it('formats by field type', () => {
    expect(formatFieldValue('powerKw', 221)).toBe('221 kW');
    expect(formatFieldValue('mileageKm', 98420)).toBe('98.420 km');
    expect(nbsp(formatFieldValue('priceCents', 89_900))).toBe('899,00 €');
    expect(formatFieldValue('installedAt', '2026-05-01')).toBe('01.05.2026');
    expect(formatFieldValue('category', 'exhaust')).toBe('Abgasanlage');
    expect(formatFieldValue('status', 'done', 'project')).toBe('Abgeschlossen');
    expect(formatFieldValue('status', 'installed', 'part')).toBe('Verbaut');
    expect(formatFieldValue('notes', null)).toBe('–');
  });
});

describe('describeChange', () => {
  it('summarises create, delete, status and other updates', () => {
    expect(describeChange(change({ action: 'create' }))).toBe('Teil angelegt: Downpipe');
    expect(describeChange(change({ action: 'delete' }))).toBe('Teil gelöscht: Downpipe');
    expect(describeChange(change({ diff: { status: ['ordered', 'installed'] } }))).toBe('Downpipe: Verbaut');
    expect(describeChange(change({ diff: { priceCents: [1, 2] } }))).toBe('Teil geändert: Downpipe');
    expect(describeChange(change({ entity: 'version', action: 'create', label: 'V2 · Stage 1' }))).toBe(
      'Version gespeichert: V2 · Stage 1',
    );
  });

  it('lists field details for updates only', () => {
    expect(changeDetails(change({ diff: { priceCents: [89_900, 84_900] } })).map(nbsp)).toEqual([
      'Preis: 899,00 € → 849,00 €',
    ]);
    expect(changeDetails(change({ action: 'create', diff: { name: [null, 'X'] } }))).toEqual([]);
  });
});
