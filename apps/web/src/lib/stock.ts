import type { StockItem, StockUnit } from './types';

export const STOCK_UNIT_LABELS: Record<StockUnit, string> = { piece: 'Stück', litre: 'Liter', kilogram: 'Kilogramm', metre: 'Meter' };
export const UNIT_SIGNS: Record<StockUnit, string> = { piece: 'Stück', litre: 'l', kilogram: 'kg', metre: 'm' };

const amountFormat = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 3 });

/** Thousandths of a unit, e.g. "4,5 l" or "2 Stück". */
export const formatAmount = (amountMilli: number, unit: StockUnit) => `${amountFormat.format(amountMilli / 1000)} ${UNIT_SIGNS[unit]}`;

/** The amount for an input field. */
export const amountInput = (amountMilli: number | null) => (amountMilli === null ? '' : String(amountMilli / 1000).replace('.', ','));

/** Reads a German amount ("4,5") into thousandths. Returns null for blank input and undefined when it is no amount, or half a piece. */
export function parseAmount(input: string, unit: StockUnit): number | null | undefined {
  const text = input.replace(/\s/g, '').replace(',', '.');
  if (text === '') return null;
  if (!(unit === 'piece' ? /^\d{1,6}$/ : /^\d{1,6}(\.\d{1,3})?$/).test(text)) return undefined;
  return Math.round(Number(text) * 1000);
}

export const isLow = ({ amountMilli, minAmountMilli }: Pick<StockItem, 'amountMilli' | 'minAmountMilli'>) => minAmountMilli !== null && amountMilli < minAmountMilli;
