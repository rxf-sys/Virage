import { type ReceiptStatus, receiptParams, type Receipts } from '@virage/shared';
import { badRequest, notFound } from '../errors.js';
import { detectType } from '../fileType.js';
import type { ReceiptReader } from '../receipts.js';
import type { App } from '../validation.js';

const MAX_BYTES = 25 * 1024 * 1024;
/** Enough for small print, and no more than the models look at. */
const MAX_EDGE = 2000;
const READABLE = ['image/jpeg', 'image/png', 'image/webp'];

/** Smaller, upright and without metadata: nobody needs to know where the photo was taken. */
async function prepare(photo: Buffer): Promise<Buffer> {
  const { default: sharp } = await import('sharp');
  try {
    return await sharp(photo).autoOrient().resize({ width: MAX_EDGE, height: MAX_EDGE, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer();
  } catch (error) {
    throw Object.assign(badRequest('Das Bild ist beschädigt.'), { cause: error });
  }
}

/** Reads photos of receipts to fill in a form. Neither photo nor values are kept; saving is up to the form. */
export async function receiptRoutes(app: App, { readReceipt }: { readReceipt: ReceiptReader | undefined }) {
  app.get('/api/receipts', async (): Promise<ReceiptStatus> => ({ enabled: readReceipt !== undefined }));

  app.post('/api/receipts/:kind', { schema: { params: receiptParams } }, async (request): Promise<Receipts[keyof Receipts]> => {
    if (!readReceipt) throw notFound('receipt reader');
    if (!request.isMultipart()) throw badRequest('expected multipart/form-data');
    const upload = await request.file({ limits: { fileSize: MAX_BYTES } });
    if (!upload) throw badRequest('no file uploaded');
    const photo = await upload.toBuffer();
    if (!READABLE.includes(detectType(photo) ?? '')) throw badRequest('Bitte ein Foto als JPEG, PNG oder WebP wählen.');
    return readReceipt(request.params.kind, await prepare(photo));
  });
}
