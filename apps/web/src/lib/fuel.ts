const litres = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const threeDecimals = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const oneDecimal = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Millilitres to "45,20 l". */
export const formatLitres = (ml: number) => `${litres.format(ml / 1000)} l`;

/** Consumption to "6,4 l/100 km", or "–" when unknown. */
export const formatConsumption = (litresPer100Km: number | null) =>
  litresPer100Km === null ? '–' : `${oneDecimal.format(litresPer100Km)} l/100 km`;

/** Cost per kilometre in cents to "0,11 €/km", or "–" when unknown. */
export const formatCentsPerKm = (centsPerKm: number | null) =>
  centsPerKm === null ? '–' : `${litres.format(centsPerKm / 100)} €/km`;

/** Price per litre in cents to "1,799 €/l" (fuel prices carry three decimals). */
export const formatPricePerLitre = (centsPerLitre: number | null) =>
  centsPerLitre === null ? '–' : `${threeDecimals.format(centsPerLitre / 100)} €/l`;

/**
 * Parses a German litre amount ("45,2", "45.20", "45 l") into millilitres.
 * Returns null for blank input and undefined when the input is not a positive amount.
 */
export function parseLitres(input: string): number | null | undefined {
  const text = input.replace(/l$/i, '').replace(/\s/g, '').replace(',', '.');
  if (text === '') return null;
  if (!/^\d+(\.\d{1,3})?$/.test(text)) return undefined;
  const ml = Math.round(Number(text) * 1000);
  return ml > 0 ? ml : undefined;
}
