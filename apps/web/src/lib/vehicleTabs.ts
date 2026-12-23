export const VEHICLE_TABS = [
  ['overview', 'Übersicht'],
  ['build', 'Umbau'],
  ['service', 'Wartung'],
  ['data', 'Daten'],
] as const;

export type VehicleTab = (typeof VEHICLE_TABS)[number][0];

/** Tabs that are now part of another one; links to them may be bookmarked. */
const MOVED = new Map<string | null, VehicleTab>([
  ['fuel', 'service'],
  ['logs', 'data'],
  ['documents', 'data'],
]);

/** The tab for `?tab=…`; anything unknown opens the overview. */
export function resolveTab(param: string | null): VehicleTab {
  const known = VEHICLE_TABS.find(([key]) => key === param);
  return known?.[0] ?? MOVED.get(param) ?? 'overview';
}
