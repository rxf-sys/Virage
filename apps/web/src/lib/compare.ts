import type { VersionSummary } from './types';

export const CURRENT = 'current';

/** Default pair: explicit query values, else the version before `to`, else latest version vs. today. */
export function resolvePair(versions: VersionSummary[], from: string | null, to: string | null) {
  const target = to ?? CURRENT;
  if (from) return { from, to: target };
  if (target === CURRENT) return { from: versions[0]?.id, to: target };
  const index = versions.findIndex((v) => v.id === target);
  return { from: index >= 0 ? versions[index + 1]?.id : undefined, to: target };
}
