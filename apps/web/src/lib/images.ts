import { IMAGE_WIDTHS } from '@virage/shared';
import { fileUrl } from './api';

/** Attributes of an <img> that let the browser choose the size it needs. `sizes` is the width of the picture on the page. */
export const photoSources = (fileId: string, sizes: string) => ({
  src: `${fileUrl(fileId)}?w=${IMAGE_WIDTHS[1]}`,
  srcSet: IMAGE_WIDTHS.map((width) => `${fileUrl(fileId)}?w=${width} ${width}w`).join(', '),
  sizes,
});
