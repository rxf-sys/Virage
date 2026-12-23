import { describe, expect, it } from 'vitest';
import { compileFormula } from './formula.js';

const run = (formula: string, ...bytes: number[]) => compileFormula(formula)?.evaluate(bytes);

describe('compileFormula', () => {
  it('follows the usual order of operations', () => {
    expect(run('(A*256+B)/4', 0x1a, 0xf8)).toBe(1726);
    expect(run('a - 40', 130)).toBe(90);
    expect(run('100-A-B', 10, 20)).toBe(70);
    expect(run('100/A/B', 2, 5)).toBe(10);
    expect(run('-A*-(2+1)', 4)).toBe(12);
    expect(run('A*0,1', 5)).toBe(0.5);
    expect(run('signed(A)*256+B', 0xff, 0xfe)).toBe(-2);
  });

  it('knows how many bytes it needs', () => {
    expect(compileFormula('A')?.bytes).toBe(1);
    expect(compileFormula('C*2')?.bytes).toBe(3);
  });

  it('refuses everything else', () => {
    for (const text of ['', '5', 'A+', '(A', 'A)', 'A B', 'AB', 'E', 'A**2', 'signed(5)', 'signed A', 'alert(1)', 'A;B', '1.2.3*A', '()A']) {
      expect(compileFormula(text), text).toBeNull();
    }
  });
});
