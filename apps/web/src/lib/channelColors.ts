import { useState } from 'react';

/** Colours in styles/tokens.css, in an order whose neighbours differ for every kind of colour vision. */
const CHANNEL_COLORS = ['--chart-1', '--chart-2', '--chart-3', '--chart-4', '--chart-5', '--chart-6'] as const;
export const COMPARE_COLOR = '--chart-compare';

export type ChartColor = (typeof CHANNEL_COLORS)[number] | typeof COMPARE_COLOR;

export const MAX_CHANNELS = CHANNEL_COLORS.length;

type Slots = Record<string, number>;

/** Channels keep their colour while others come and go; a new one gets the first that is free. */
export function assignSlots(slots: Slots, ids: string[]): Slots {
  const known = Object.keys(slots);
  if (known.length === ids.length && ids.every((id) => id in slots)) return slots;
  const next: Slots = Object.fromEntries(known.filter((id) => ids.includes(id)).map((id) => [id, slots[id]!]));
  for (const id of ids) {
    if (id in next) continue;
    const taken = new Set(Object.values(next));
    next[id] = CHANNEL_COLORS.findIndex((_, slot) => !taken.has(slot));
  }
  return next;
}

/** The colour of every channel that is shown; at most `MAX_CHANNELS`. */
export function useChannelColors(ids: string[]): (id: string) => ChartColor {
  const [slots, setSlots] = useState<Slots>({});
  const current = assignSlots(slots, ids);
  if (current !== slots) setSlots(current);
  return (id) => CHANNEL_COLORS[current[id]!]!;
}
