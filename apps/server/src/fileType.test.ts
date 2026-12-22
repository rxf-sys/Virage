import { describe, expect, it } from 'vitest';
import { detectType } from './fileType.js';

const ftyp = (major: string, ...compatible: string[]) => {
  const brands = Buffer.from(`ftyp${major}\0\0\0\0${compatible.join('')}`, 'latin1');
  const size = Buffer.alloc(4);
  size.writeUInt32BE(brands.length + 4);
  return Buffer.concat([size, brands, Buffer.from('rest of the file')]);
};

describe('detectType', () => {
  it.each([
    ['image/jpeg', Buffer.from('ffd8ffe000104a464946', 'hex')],
    ['image/png', Buffer.from('89504e470d0a1a0a0000000d', 'hex')],
    ['image/webp', Buffer.from('RIFF\x10\0\0\0WEBPVP8 ', 'latin1')],
    ['image/heic', ftyp('heic', 'mif1', 'heic')],
    ['image/heic', ftyp('mif1', 'mif1', 'heic')],
    ['application/pdf', Buffer.from('%PDF-1.7\n')],
    ['application/pdf', Buffer.from('\n\n%PDF-1.4\n')],
    ['model/gltf-binary', Buffer.from('glTF\x02\0\0\0', 'latin1')],
  ])('recognises %s', (type, head) => {
    expect(detectType(head)).toBe(type);
  });

  it.each([
    ['nothing', Buffer.alloc(0)],
    ['a truncated PNG header', Buffer.from('89504e47', 'hex')],
    ['SVG', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')],
    ['a WAV file', Buffer.from('RIFF\x10\0\0\0WAVEfmt ', 'latin1')],
    ['AVIF', ftyp('mif1', 'mif1', 'avif')],
    ['MP4 video', ftyp('isom', 'isom', 'mp42')],
  ])('rejects %s', (_name, head) => {
    expect(detectType(head)).toBeUndefined();
  });
});
