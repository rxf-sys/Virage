import { describe, expect, it } from 'vitest';
import { NAV_ITEMS, ownsPath, SETTINGS_ITEM } from './navigation';

const owner = (pathname: string) => [...NAV_ITEMS, SETTINGS_ITEM].filter((item) => ownsPath(item, pathname)).map((item) => item.label);

describe('ownsPath', () => {
  it('assigns every page to exactly one tab', () => {
    expect(owner('/')).toEqual(['Garage']);
    expect(owner('/vehicles/v1/edit')).toEqual(['Garage']);
    expect(owner('/logs/l1')).toEqual(['Garage']);
    expect(owner('/projects/p1')).toEqual(['Projekte']);
    expect(owner('/service')).toEqual(['Wartung & Kosten']);
    expect(owner('/live')).toEqual(['Live-Daten']);
    expect(owner('/access')).toEqual(['Einstellungen']);
  });

  it('assigns unknown pages to none', () => {
    expect(owner('/servicex')).toEqual([]);
  });
});
