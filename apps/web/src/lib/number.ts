/** Reads a German number ("1.234,5" or "-0,3"). Null for blank input, undefined when it is none. */
export function parseNumber(input: string): number | null | undefined {
  const text = input.replace(/\s/g, '');
  if (text === '') return null;
  if (!/^-?(\d+|\d{1,3}(\.\d{3})+)(,\d+)?$/.test(text)) return undefined;
  return Number(text.replaceAll('.', '').replace(',', '.'));
}

export const numberInput = (value: number | null | undefined) => (value == null ? '' : String(value).replace('.', ','));
