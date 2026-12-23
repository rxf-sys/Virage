import { expect, it } from 'vitest';
import { resolveTab } from './vehicleTabs';

it('opens the requested tab, follows links to former tabs and falls back to the overview', () => {
  expect(['build', 'service', 'data'].map(resolveTab)).toEqual(['build', 'service', 'data']);
  expect(['fuel', 'logs', 'documents'].map(resolveTab)).toEqual(['service', 'data', 'data']);
  expect([null, '', 'constructor', 'unbekannt'].map(resolveTab)).toEqual(['overview', 'overview', 'overview', 'overview']);
});
