import fs from 'node:fs/promises';
import path from 'node:path';
import type { ImageWidth } from '@virage/shared';

export interface ThumbnailSource {
  id: string;
  vehicleId: string;
  /** The uploaded photo. */
  file: string;
}

const QUALITY = 80;

const exists = (file: string) =>
  fs.access(file).then(
    () => true,
    () => false,
  );

/**
 * Smaller WebP versions of photos without their metadata, made when they are first asked for. They are kept outside
 * of the uploads: a backup does not need them, and the folder can be deleted at any time.
 */
export function createThumbnails(cacheDir: string) {
  const running = new Map<string, Promise<string>>();
  const folder = (vehicleId: string) => path.join(cacheDir, 'thumbnails', vehicleId);

  async function create(source: ThumbnailSource, width: ImageWidth, target: string): Promise<string> {
    if (await exists(target)) return target;
    // Loaded here because it needs a processor from about 2009 on; without it, photos are delivered as uploaded.
    const { default: sharp } = await import('sharp');
    await fs.mkdir(path.dirname(target), { recursive: true });
    const partial = `${target}.part`;
    try {
      await sharp(source.file).autoOrient().resize({ width: Number(width), withoutEnlargement: true }).webp({ quality: QUALITY }).toFile(partial);
      await fs.rename(partial, target);
    } catch (error) {
      await fs.rm(partial, { force: true });
      throw error;
    }
    return target;
  }

  return {
    /** Path of the thumbnail. Fails for images that cannot be read, such as HEIC. */
    get(source: ThumbnailSource, width: ImageWidth): Promise<string> {
      const target = path.join(folder(source.vehicleId), `${source.id}-${width}.webp`);
      let job = running.get(target);
      if (!job) {
        job = create(source, width, target).finally(() => running.delete(target));
        running.set(target, job);
      }
      return job;
    },
    async remove({ id, vehicleId }: Pick<ThumbnailSource, 'id' | 'vehicleId'>): Promise<void> {
      const dir = folder(vehicleId);
      const names = (await exists(dir)) ? await fs.readdir(dir) : [];
      await Promise.all(names.filter((name) => name.startsWith(`${id}-`)).map((name) => fs.rm(path.join(dir, name), { force: true })));
    },
    removeVehicle: (vehicleId: string): Promise<void> => fs.rm(folder(vehicleId), { recursive: true, force: true }),
  };
}

export type Thumbnails = ReturnType<typeof createThumbnails>;
