import fs from 'node:fs/promises';
import type { FileHandle } from 'node:fs/promises';
import { pipeline, Readable, Transform } from 'node:stream';
import { constants, crc32, createDeflateRaw, createInflateRaw } from 'node:zlib';

export interface ZipEntry {
  /** Path inside the archive, with forward slashes. */
  name: string;
  modified: Date;
  /** Expected size in bytes; decides whether the entry is announced as ZIP64. */
  size: number;
  content: AsyncIterable<Buffer> | Iterable<Buffer>;
}

/** Fields holding these values are looked up in the ZIP64 records instead. */
const MAX_UINT32 = 0xffffffff;
const MAX_UINT16 = 0xffff;

const LOCAL_HEADER = 0x04034b50;
const DATA_DESCRIPTOR = 0x08074b50;
const CENTRAL_HEADER = 0x02014b50;
const ZIP64_END = 0x06064b50;
const ZIP64_LOCATOR = 0x07064b50;
const END = 0x06054b50;

const VERSION_DEFAULT = 20;
const VERSION_ZIP64 = 45;
/** UTF-8 names; checksum and sizes follow the data because they are unknown up front. */
const FLAGS = 0x0800 | 0x0008;
const STORED = 0;
const DEFLATED = 8;

function dosDateTime(date: Date): { time: number; date: number } {
  const year = Math.max(date.getFullYear(), 1980);
  return {
    time: (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2),
    date: ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate(),
  };
}

/** ZIP64 extra field with the given 64-bit values. */
function zip64Extra(values: number[]): Buffer {
  const extra = Buffer.alloc(4 + values.length * 8);
  extra.writeUInt16LE(1, 0);
  extra.writeUInt16LE(values.length * 8, 2);
  values.forEach((value, i) => extra.writeBigUInt64LE(BigInt(value), 4 + i * 8));
  return extra;
}

interface Totals {
  crc: number;
  size: number;
  compressedSize: number;
}

/** Compresses the content chunk by chunk and fills in `totals` along the way. */
async function* deflate(content: ZipEntry['content'], totals: Totals): AsyncGenerator<Buffer> {
  async function* measured() {
    for await (const chunk of content) {
      totals.crc = crc32(chunk, totals.crc);
      totals.size += chunk.length;
      yield chunk;
    }
  }
  // Errors reach the reader through the destroyed deflate stream.
  const deflated = pipeline(Readable.from(measured()), createDeflateRaw({ level: constants.Z_BEST_SPEED }), () => {});
  for await (const chunk of deflated as AsyncIterable<Buffer>) {
    totals.compressedSize += chunk.length;
    yield chunk;
  }
}

/** Writes a ZIP archive as a stream of chunks; memory use does not depend on the archive size. */
export async function* createZip(entries: AsyncIterable<ZipEntry> | Iterable<ZipEntry>): AsyncGenerator<Buffer> {
  const centrals: Buffer[] = [];
  let count = 0;
  let offset = 0;

  for await (const entry of entries) {
    const name = Buffer.from(entry.name, 'utf8');
    const { time, date } = dosDateTime(entry.modified);
    const start = offset;
    // Deflate can grow incompressible data slightly, so switch a bit before the limit.
    const large = entry.size > MAX_UINT32 * 0.99;

    const local = Buffer.alloc(30);
    const localExtra = large ? zip64Extra([0, 0]) : Buffer.alloc(0);
    local.writeUInt32LE(LOCAL_HEADER, 0);
    local.writeUInt16LE(large ? VERSION_ZIP64 : VERSION_DEFAULT, 4);
    local.writeUInt16LE(FLAGS, 6);
    local.writeUInt16LE(DEFLATED, 8);
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(date, 12);
    if (large) {
      local.writeUInt32LE(MAX_UINT32, 18);
      local.writeUInt32LE(MAX_UINT32, 22);
    }
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(localExtra.length, 28);
    const head = Buffer.concat([local, name, localExtra]);
    yield head;

    const totals: Totals = { crc: 0, size: 0, compressedSize: 0 };
    yield* deflate(entry.content, totals);
    if (!large && Math.max(totals.size, totals.compressedSize) >= MAX_UINT32) {
      throw new Error(`zip: ${entry.name} is larger than announced`);
    }

    const descriptor = Buffer.alloc(large ? 24 : 16);
    descriptor.writeUInt32LE(DATA_DESCRIPTOR, 0);
    descriptor.writeUInt32LE(totals.crc, 4);
    if (large) {
      descriptor.writeBigUInt64LE(BigInt(totals.compressedSize), 8);
      descriptor.writeBigUInt64LE(BigInt(totals.size), 16);
    } else {
      descriptor.writeUInt32LE(totals.compressedSize, 8);
      descriptor.writeUInt32LE(totals.size, 12);
    }
    yield descriptor;
    offset += head.length + totals.compressedSize + descriptor.length;

    const oversized = [totals.size, totals.compressedSize, start].filter((value) => value >= MAX_UINT32);
    const extra = oversized.length > 0 ? zip64Extra(oversized) : Buffer.alloc(0);
    const version = large || oversized.length > 0 ? VERSION_ZIP64 : VERSION_DEFAULT;
    const central = Buffer.alloc(46);
    central.writeUInt32LE(CENTRAL_HEADER, 0);
    central.writeUInt16LE(version, 4);
    central.writeUInt16LE(version, 6);
    central.writeUInt16LE(FLAGS, 8);
    central.writeUInt16LE(DEFLATED, 10);
    central.writeUInt16LE(time, 12);
    central.writeUInt16LE(date, 14);
    central.writeUInt32LE(totals.crc, 16);
    central.writeUInt32LE(Math.min(totals.compressedSize, MAX_UINT32), 20);
    central.writeUInt32LE(Math.min(totals.size, MAX_UINT32), 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt16LE(extra.length, 30);
    central.writeUInt32LE(Math.min(start, MAX_UINT32), 42);
    centrals.push(central, name, extra);
    count += 1;
  }

  const directory = Buffer.concat(centrals);
  yield directory;

  if (count >= MAX_UINT16 || offset >= MAX_UINT32 || directory.length >= MAX_UINT32) {
    const record = Buffer.alloc(56);
    record.writeUInt32LE(ZIP64_END, 0);
    record.writeBigUInt64LE(44n, 4);
    record.writeUInt16LE(VERSION_ZIP64, 12);
    record.writeUInt16LE(VERSION_ZIP64, 14);
    record.writeBigUInt64LE(BigInt(count), 24);
    record.writeBigUInt64LE(BigInt(count), 32);
    record.writeBigUInt64LE(BigInt(directory.length), 40);
    record.writeBigUInt64LE(BigInt(offset), 48);
    const locator = Buffer.alloc(20);
    locator.writeUInt32LE(ZIP64_LOCATOR, 0);
    locator.writeBigUInt64LE(BigInt(offset + directory.length), 8);
    locator.writeUInt32LE(1, 16);
    yield Buffer.concat([record, locator]);
  }

  const end = Buffer.alloc(22);
  end.writeUInt32LE(END, 0);
  end.writeUInt16LE(Math.min(count, MAX_UINT16), 8);
  end.writeUInt16LE(Math.min(count, MAX_UINT16), 10);
  end.writeUInt32LE(Math.min(directory.length, MAX_UINT32), 12);
  end.writeUInt32LE(Math.min(offset, MAX_UINT32), 16);
  yield end;
}

export interface ZipFileEntry {
  name: string;
  size: number;
  compressedSize: number;
  crc: number;
  method: number;
  offset: number;
}

/** Random access to a ZIP archive on disk, including ZIP64. */
export class ZipFile {
  private constructor(
    private readonly handle: FileHandle,
    readonly entries: ZipFileEntry[],
  ) {}

  static async open(file: string): Promise<ZipFile> {
    const handle = await fs.open(file, 'r');
    try {
      return new ZipFile(handle, await readDirectory(handle));
    } catch (error) {
      await handle.close();
      throw error;
    }
  }

  async close(): Promise<void> {
    await this.handle.close();
  }

  /** Content of an entry; the stream fails when size or checksum do not match the directory. */
  async read(entry: ZipFileEntry): Promise<Readable> {
    if (entry.method !== STORED && entry.method !== DEFLATED) throw new Error(`zip: unsupported compression in ${entry.name}`);
    const local = await readExactly(this.handle, entry.offset, 30);
    if (local.readUInt32LE(0) !== LOCAL_HEADER) throw new Error(`zip: damaged entry ${entry.name}`);
    const start = entry.offset + 30 + local.readUInt16LE(26) + local.readUInt16LE(28);
    const totals = { crc: 0, size: 0 };
    const verify = new Transform({
      transform(chunk: Buffer, _encoding, done) {
        totals.crc = crc32(chunk, totals.crc);
        totals.size += chunk.length;
        if (totals.size > entry.size) done(new Error(`zip: ${entry.name} is larger than announced`));
        else done(null, chunk);
      },
      flush(done) {
        const intact = totals.size === entry.size && totals.crc === entry.crc;
        done(intact ? null : new Error(`zip: checksum mismatch in ${entry.name}`));
      },
    });
    const source = Readable.from(readRange(this.handle, start, entry.compressedSize));
    // Errors reach the reader through the destroyed verify stream.
    return entry.method === DEFLATED ? pipeline(source, createInflateRaw(), verify, () => {}) : pipeline(source, verify, () => {});
  }
}

async function readExactly(handle: FileHandle, position: number, length: number): Promise<Buffer> {
  const buffer = Buffer.alloc(length);
  let filled = 0;
  while (filled < length) {
    const { bytesRead } = await handle.read(buffer, filled, length - filled, position + filled);
    if (bytesRead === 0) throw new Error('zip: unexpected end of file');
    filled += bytesRead;
  }
  return buffer;
}

async function* readRange(handle: FileHandle, start: number, length: number): AsyncGenerator<Buffer> {
  const chunkSize = 256 * 1024;
  for (let done = 0; done < length; done += chunkSize) {
    yield await readExactly(handle, start + done, Math.min(chunkSize, length - done));
  }
}

async function readDirectory(handle: FileHandle): Promise<ZipFileEntry[]> {
  const { size: fileSize } = await handle.stat();
  // The end record is followed by a comment of at most 64 KB.
  const tailLength = Math.min(fileSize, 22 + MAX_UINT16);
  const tail = await readExactly(handle, fileSize - tailLength, tailLength);
  let end = tail.length - 22;
  while (end >= 0 && tail.readUInt32LE(end) !== END) end -= 1;
  if (end < 0) throw new Error('zip: not a ZIP archive or incomplete');

  let count = tail.readUInt16LE(end + 10);
  let length = tail.readUInt32LE(end + 12);
  let offset = tail.readUInt32LE(end + 16);
  if (count === MAX_UINT16 || length === MAX_UINT32 || offset === MAX_UINT32) {
    const locatorAt = end - 20;
    if (locatorAt >= 0 && tail.readUInt32LE(locatorAt) === ZIP64_LOCATOR) {
      const record = await readExactly(handle, Number(tail.readBigUInt64LE(locatorAt + 8)), 56);
      if (record.readUInt32LE(0) !== ZIP64_END) throw new Error('zip: damaged ZIP64 record');
      count = Number(record.readBigUInt64LE(32));
      length = Number(record.readBigUInt64LE(40));
      offset = Number(record.readBigUInt64LE(48));
    }
  }
  if (offset + length > fileSize) throw new Error('zip: damaged directory');

  const directory = await readExactly(handle, offset, length);
  const entries: ZipFileEntry[] = [];
  let pos = 0;
  for (let i = 0; i < count; i++) {
    if (pos + 46 > directory.length || directory.readUInt32LE(pos) !== CENTRAL_HEADER) throw new Error('zip: damaged directory');
    const nameLength = directory.readUInt16LE(pos + 28);
    const extraLength = directory.readUInt16LE(pos + 30);
    const extraStart = pos + 46 + nameLength;
    const next = extraStart + extraLength + directory.readUInt16LE(pos + 32);
    if (next > directory.length) throw new Error('zip: damaged directory');
    const large = zip64Values(directory.subarray(extraStart, extraStart + extraLength));
    // Only the fields that overflowed are present, in this order.
    const field = (value: number) => (value === MAX_UINT32 ? (large.shift() ?? value) : value);
    const size = field(directory.readUInt32LE(pos + 24));
    const compressedSize = field(directory.readUInt32LE(pos + 20));
    const localOffset = field(directory.readUInt32LE(pos + 42));
    entries.push({
      name: directory.toString('utf8', pos + 46, extraStart),
      size,
      compressedSize,
      crc: directory.readUInt32LE(pos + 16),
      method: directory.readUInt16LE(pos + 10),
      offset: localOffset,
    });
    pos = next;
  }
  return entries;
}

function zip64Values(extra: Buffer): number[] {
  let pos = 0;
  while (pos + 4 <= extra.length) {
    const id = extra.readUInt16LE(pos);
    const length = extra.readUInt16LE(pos + 2);
    if (id === 1) {
      const values: number[] = [];
      for (let at = pos + 4; at + 8 <= Math.min(pos + 4 + length, extra.length); at += 8) values.push(Number(extra.readBigUInt64LE(at)));
      return values;
    }
    pos += 4 + length;
  }
  return [];
}
