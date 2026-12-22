import fs from 'node:fs/promises';

export type DetectedType = 'image/jpeg' | 'image/png' | 'image/webp' | 'image/heic' | 'application/pdf' | 'model/gltf-binary';

/** PDF readers accept the header anywhere in the first 1024 bytes. */
const HEAD_BYTES = 1024;
/** Brands of HEIF files with HEVC images, as written by phones. */
const HEIC_BRANDS = new Set(['heic', 'heix', 'heim', 'heis', 'hevc', 'hevx', 'mif1', 'msf1']);
/** AVIF shares the generic HEIF brands but names itself among the compatible ones. */
const AVIF_BRANDS = ['avif', 'avis'];

function isHeic(head: Buffer): boolean {
  if (head.length < 16 || head.toString('latin1', 4, 8) !== 'ftyp') return false;
  if (!HEIC_BRANDS.has(head.toString('latin1', 8, 12))) return false;
  const boxEnd = Math.min(head.readUInt32BE(0), head.length);
  const compatible = head.toString('latin1', 16, Math.max(16, boxEnd));
  return !AVIF_BRANDS.some((brand) => compatible.includes(brand));
}

/** Recognises the supported file types by their leading bytes. */
export function detectType(head: Buffer): DetectedType | undefined {
  const ascii = (start: number, end: number) => head.toString('latin1', start, end);
  if (ascii(0, 3) === '\xff\xd8\xff') return 'image/jpeg';
  if (ascii(0, 8) === '\x89PNG\r\n\x1a\n') return 'image/png';
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp';
  if (ascii(0, 4) === 'glTF') return 'model/gltf-binary';
  if (isHeic(head)) return 'image/heic';
  if (head.subarray(0, HEAD_BYTES).includes('%PDF-')) return 'application/pdf';
  return undefined;
}

export async function detectFileType(file: string): Promise<DetectedType | undefined> {
  const handle = await fs.open(file, 'r');
  try {
    const { buffer, bytesRead } = await handle.read(Buffer.alloc(HEAD_BYTES), 0, HEAD_BYTES, 0);
    return detectType(buffer.subarray(0, bytesRead));
  } finally {
    await handle.close();
  }
}
