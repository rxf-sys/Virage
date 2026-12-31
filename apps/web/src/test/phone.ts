import { vi } from 'vitest';

/** Shows the layout for phones until `vi.unstubAllGlobals`. */
export const pretendPhone = () => vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
