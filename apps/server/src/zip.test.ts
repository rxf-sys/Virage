import { describe, expect, it } from 'vitest';
import { readZip } from './test/zip.js';
import { createZip } from './zip.js';

describe('createZip', () => {
  it('writes deflated and stored entries that read back unchanged', () => {
    const text = Buffer.from('Golf VII GTI '.repeat(200));
    const random = Buffer.from(Array.from({ length: 64 }, (_, i) => (i * 97) % 251));
    const zip = createZip([
      { name: 'virage.db', data: text, modified: new Date('2026-12-16T10:00:00') },
      { name: 'uploads/fotos/Bild ä.jpg', data: random, modified: new Date('2026-12-16T10:00:00') },
      { name: 'empty.txt', data: Buffer.alloc(0), modified: new Date('1970-01-01T00:00:00') },
    ]);
    expect(zip.length).toBeLessThan(text.length);
    const files = readZip(zip);
    expect([...files.keys()]).toEqual(['virage.db', 'uploads/fotos/Bild ä.jpg', 'empty.txt']);
    expect(files.get('virage.db')?.equals(text)).toBe(true);
    expect(files.get('uploads/fotos/Bild ä.jpg')?.equals(random)).toBe(true);
    expect(files.get('empty.txt')?.length).toBe(0);
  });

  it('writes an empty archive', () => {
    expect(readZip(createZip([])).size).toBe(0);
  });
});
