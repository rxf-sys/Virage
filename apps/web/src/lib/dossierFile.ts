import { IMAGE_WIDTHS } from '@virage/shared';
import { api, ApiError } from './api';

const PHOTO_WIDTH = IMAGE_WIDTHS[1];
/** The file shows pictures, styles and fonts that are inside of it and does nothing else. */
const POLICY = "default-src 'none'; img-src data:; font-src data:; style-src 'unsafe-inline'";

const toDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error ?? new Error('unreadable'));
    reader.readAsDataURL(blob);
  });

async function loadFonts(): Promise<string> {
  const { default: css } = await import('../styles/fonts.css?inline');
  const urls = [...css.matchAll(/url\(["']?([^"')]+)/g)].map(([, url]) => url!);
  const files = await Promise.all(
    urls.map(async (url) => {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`${url}: ${response.status}`);
      return toDataUrl(await response.blob());
    }),
  );
  return urls.reduce((text, url, i) => text.replace(url, files[i]!), css);
}

async function loadStyles(): Promise<string> {
  const [fonts, ...styles] = await Promise.all([
    loadFonts(),
    import('../styles/global.css?inline'),
    import('../styles/components.css?inline'),
    import('../styles/patterns.css?inline'),
    import('../styles/dossier.css?inline'),
  ]);
  return [fonts, ...styles.map((style) => style.default)].join('\n');
}

export interface DossierFile {
  file: File;
  /** Photos that are gone or that the server could not make smaller. They are left out: the original may tell where it was taken. */
  missingPhotos: number;
}

/** Writes the record as it is shown into one page that needs neither the server nor the internet. */
export async function createDossierFile(article: HTMLElement, title: string, fileName: string): Promise<DossierFile> {
  const page = document.implementation.createHTMLDocument(title);
  page.documentElement.lang = 'de';
  const meta = (attributes: Record<string, string>) => {
    const element = page.createElement('meta');
    for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
    return element;
  };
  const style = page.createElement('style');
  const copy = page.importNode(article, true);

  let missingPhotos = 0;
  const embed = async (image: HTMLImageElement) => {
    const photo = await api.getPhoto(image.dataset.file!, PHOTO_WIDTH).catch((error: unknown) => {
      if (error instanceof ApiError && error.status === 404) return undefined;
      throw error;
    });
    if (photo?.type !== 'image/webp') {
      missingPhotos++;
      image.remove();
      return;
    }
    for (const name of ['srcset', 'sizes', 'data-file']) image.removeAttribute(name);
    image.src = await toDataUrl(photo);
  };
  const [styles] = await Promise.all([loadStyles(), ...[...copy.querySelectorAll<HTMLImageElement>('img[data-file]')].map(embed)]);
  style.textContent = styles;

  page.head.prepend(
    meta({ charset: 'utf-8' }),
    meta({ 'http-equiv': 'Content-Security-Policy', content: POLICY }),
    meta({ name: 'viewport', content: 'width=device-width, initial-scale=1' }),
    meta({ name: 'robots', content: 'noindex' }),
  );
  page.head.append(style);
  page.body.append(copy);
  return { file: new File([`<!doctype html>\n${page.documentElement.outerHTML}`], fileName, { type: 'text/html' }), missingPhotos };
}
