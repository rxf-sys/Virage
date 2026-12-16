import { describe, expect, it } from 'vitest';
import { makeVersion } from '../test/mockApi';
import { CURRENT, resolvePair } from './compare';

const versions = [makeVersion({ id: 'v3', number: 3 }), makeVersion({ id: 'v2', number: 2 }), makeVersion({ id: 'v1' })];

describe('resolvePair', () => {
  it('uses explicit values and defaults `to` to the current state', () => {
    expect(resolvePair(versions, 'v1', 'v2')).toEqual({ from: 'v1', to: 'v2' });
    expect(resolvePair(versions, 'v1', null)).toEqual({ from: 'v1', to: CURRENT });
  });

  it('compares the latest version with today when nothing is given', () => {
    expect(resolvePair(versions, null, null)).toEqual({ from: 'v3', to: CURRENT });
  });

  it('compares a version with its predecessor', () => {
    expect(resolvePair(versions, null, 'v3')).toEqual({ from: 'v2', to: 'v3' });
    expect(resolvePair(versions, null, 'v1')).toEqual({ from: undefined, to: 'v1' });
  });

  it('has nothing to compare without versions', () => {
    expect(resolvePair([], null, null)).toEqual({ from: undefined, to: CURRENT });
  });
});
