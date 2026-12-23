/** The bytes a formula may use: what fits into one CAN frame behind service and identifier. */
const LETTERS = 'ABCD';

export interface Formula {
  /** How many bytes the answer has to have. */
  bytes: number;
  evaluate: (bytes: number[]) => number;
}

type Term = (bytes: number[]) => number;

/**
 * Reads a formula like `(A*256+B)/10`: numbers, the answer bytes A to D, `signed(A)` for a byte with a sign,
 * + - * / and brackets. Null when it is none.
 */
export function compileFormula(text: string): Formula | null {
  const source = text.replace(/\s/g, '').replace(/,/g, '.').toUpperCase();
  const tokens = source.match(/SIGNED|\d+(?:\.\d+)?|[A-D()+\-*/]/g) ?? [];
  if (tokens.length === 0 || tokens.join('') !== source) return null;
  let at = 0;
  let bytes = 0;

  const take = (...wanted: string[]) => (at < tokens.length && wanted.includes(tokens[at]!) ? tokens[at++] : undefined);

  function letter(): number | null {
    const index = LETTERS.indexOf(tokens[at] ?? '?');
    if (index < 0) return null;
    at++;
    bytes = Math.max(bytes, index + 1);
    return index;
  }

  function factor(): Term | null {
    if (take('-')) {
      const value = factor();
      return value && ((b) => -value(b));
    }
    if (take('(')) {
      const value = sum();
      return value && take(')') ? value : null;
    }
    if (take('SIGNED')) {
      if (!take('(')) return null;
      const index = letter();
      if (index === null || !take(')')) return null;
      return (b) => (b[index]! > 127 ? b[index]! - 256 : b[index]!);
    }
    const index = letter();
    if (index !== null) return (b) => b[index]!;
    const number = Number(tokens[at++]);
    return Number.isNaN(number) ? null : () => number;
  }

  /** A chain of operators of the same rank, from left to right. */
  function chain(operand: () => Term | null, operators: Record<string, (a: number, b: number) => number>): Term | null {
    let left = operand();
    for (let sign = take(...Object.keys(operators)); left && sign; sign = take(...Object.keys(operators))) {
      const [before, right, apply] = [left, operand(), operators[sign]!];
      left = right && ((b) => apply(before(b), right(b)));
    }
    return left;
  }

  const product = () => chain(factor, { '*': (a, b) => a * b, '/': (a, b) => a / b });
  const sum = (): Term | null => chain(product, { '+': (a, b) => a + b, '-': (a, b) => a - b });

  const evaluate = sum();
  // Without a byte it would always show the same.
  return evaluate && at === tokens.length && bytes > 0 ? { bytes, evaluate } : null;
}
