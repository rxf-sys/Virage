import type { VehicleValue } from './types';

export interface ValuePoint {
  date: string;
  valueCents: number;
  source: string | null;
  /** What had been invested by that day. */
  investedCents: number;
}

/** What the car was worth over time, starting with the price it was bought for. Oldest first. */
export function valuePoints({ purchaseDate: date, purchasePriceCents, estimates }: VehicleValue): ValuePoint[] {
  const points = estimates.map(({ date, valueCents, source, investedCents }) => ({ date, valueCents, source, investedCents }));
  const first = points[0];
  if (date === null || purchasePriceCents === null || (first && first.date <= date)) return points;
  return [{ date, valueCents: purchasePriceCents, source: 'Kaufpreis', investedCents: purchasePriceCents }, ...points];
}

/** What had been invested after each expense and is invested today. An expense may also still lie ahead. */
export function investedSteps({ investedByDay, invested }: VehicleValue, today: string): VehicleValue['investedByDay'] {
  const last = investedByDay.at(-1);
  return last && last.date < today ? [...investedByDay, { date: today, totalCents: invested.totalCents }] : investedByDay;
}
