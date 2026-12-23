import fs from 'node:fs';
import { expect, it } from 'vitest';
import { DURATION, EASE_OUT } from './motion';

it('uses the values of the design tokens', () => {
  const tokens = fs.readFileSync('src/styles/tokens.css', 'utf8');
  for (const [name, seconds] of Object.entries(DURATION)) expect(tokens).toContain(`--duration-${name}: ${seconds * 1000}ms;`);
  expect(tokens).toContain(`--ease-out: cubic-bezier(${EASE_OUT.join(', ')});`);
});
