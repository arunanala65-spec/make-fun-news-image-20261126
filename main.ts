// news-image-20261126 entry (Node 22, standard library only).
// Copies the entry.png beside this file to the output directory after
// checking the competition gate: a whole PNG or JPEG of at most 1 MiB
// and at most 1024 by 1024 pixels. The grader runs it twice and both
// runs must write the same bytes, so the copy is byte-for-byte.

import { existsSync, readFileSync, copyFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const MAX_BYTES = 1048576; // 1 MiB
const MAX_DIMENSION = 1024;

const here = dirname(fileURLToPath(import.meta.url));
const sourcePath = join(here, 'entry.png');
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const outputPath = join(outputDir, 'entry.png');

if (!existsSync(sourcePath)) {
  throw new Error(`entry.png not found beside main.ts: ${sourcePath}`);
}

const bytes = readFileSync(sourcePath);
if (bytes.length === 0) {
  throw new Error('entry.png is empty');
}
if (bytes.length > MAX_BYTES) {
  throw new Error(`entry.png is ${bytes.length} bytes, over the 1 MiB gate limit`);
}

// The gate tells PNG and JPEG apart by their first bytes and takes
// either, as long as the image is whole and within the size limits.
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const isPng = PNG_SIGNATURE.every((b, i) => bytes[i] === b);
const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8;

let width: number;
let height: number;
let format: string;

if (isPng) {
  // IHDR is the first chunk: width and height sit at offsets 16 and 20.
  width = bytes.readUInt32BE(16);
  height = bytes.readUInt32BE(20);
  format = 'PNG';
  // A whole PNG ends with the 12-byte IEND chunk.
  const tail = bytes.subarray(bytes.length - 12);
  const iend = [0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82];
  if (!iend.every((b, i) => tail[i] === b)) {
    throw new Error('entry.png is not a whole PNG (missing IEND chunk)');
  }
} else if (isJpeg) {
  // Walk the JPEG segments to the start-of-frame marker (SOF0/SOF2),
  // which carries height then width as big-endian uint16.
  let offset = 2;
  let found = false;
  width = 0;
  height = 0;
  while (offset + 9 < bytes.length) {
    if (bytes[offset] !== 0xff) break;
    const marker = bytes[offset + 1];
    if (marker === 0xc0 || marker === 0xc2) {
      height = bytes.readUInt16BE(offset + 5);
      width = bytes.readUInt16BE(offset + 7);
      found = true;
      break;
    }
    offset += 2 + bytes.readUInt16BE(offset + 2);
  }
  if (!found) {
    throw new Error('entry.png is not a whole JPEG (no start-of-frame marker)');
  }
  format = 'JPEG';
} else {
  throw new Error('entry.png is neither PNG nor JPEG (bad first bytes)');
}

if (width > MAX_DIMENSION || height > MAX_DIMENSION) {
  throw new Error(`entry.png is ${width}x${height}, over the 1024x1024 gate limit`);
}

mkdirSync(outputDir, { recursive: true });
copyFileSync(sourcePath, outputPath);
console.log(`wrote ${outputPath} (${bytes.length} bytes, ${width}x${height} ${format})`);
