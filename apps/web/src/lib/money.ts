const euro = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
const wholeEuro = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });

/** Euro cents to "1.299,90 €". */
export const formatEuro = (cents: number) => euro.format(cents / 100);

/** Where cents would only distract: "1.300 €". */
export const formatWholeEuro = (cents: number) => wholeEuro.format(cents / 100);

const sign = (amount: number) => (amount > 0 ? '+' : amount < 0 ? '−' : '±');

/** Signed amount for deltas: "+1.299,90 €" / "−50,00 €". */
export const formatEuroDelta = (cents: number) => sign(cents) + formatEuro(Math.abs(cents));

/** Difference to an estimate, where cents would only look precise: "−5.787 €". */
export const formatEstimateDelta = (cents: number) => {
  const euros = Math.round(cents / 100);
  return sign(euros) + formatWholeEuro(Math.abs(cents));
};

/**
 * Parses a German euro amount ("1.299,90", "1299.9", "45 €") into cents.
 * Returns null for blank input and undefined when the input is not a valid amount.
 */
export function parseEuro(input: string): number | null | undefined {
  let text = input.replace(/€/g, '').replace(/\s/g, '');
  if (text === '') return null;
  const lastComma = text.lastIndexOf(',');
  const lastDot = text.lastIndexOf('.');
  if (lastComma >= 0) {
    // German format: dots group thousands, the comma separates decimals.
    text = text.replace(/\./g, '').replace(',', '.');
  } else if (lastDot >= 0 && text.length - lastDot - 1 === 3) {
    // "1.299" is a thousands separator, not 1,299 €.
    text = text.replace(/\./g, '');
  }
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return undefined;
  return Math.round(Number(text) * 100);
}

/** Cents to an editable input value ("1299,90"). */
export const centsToInput = (cents: number | null) => (cents === null ? '' : (cents / 100).toFixed(2).replace('.', ','));
