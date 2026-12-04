// news-image-20261203 entrypoint (Node 22, standard library only).
// The image is entry.png beside this file; the program copies it to the
// output directory the grader provides. Run locally with:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// The broadsheet itself is built by build/render.mjs from build/facts.json
// (single source of truth) via headless Chrome; main.ts does zero network
// calls and only copies bytes, so both runs write identical output.
import { closeSync, copyFileSync, existsSync, openSync, readSync, statSync } from 'node:fs';
import { join } from 'node:path';

const src = new URL('./entry.png', import.meta.url);
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const dest = join(outDir, 'entry.png');

if (!existsSync(src)) {
  console.error('main.ts: entry.png is missing from the repository');
  process.exit(1);
}
copyFileSync(src, dest);

const size = statSync(dest).size;
const dims = pngDims(dest);
if (size > 1048576) console.error(`main.ts: entry.png is ${size} bytes (gate max 1048576)`);
if (dims && (dims.w > 1024 || dims.h > 1024)) {
  console.error(`main.ts: entry.png is ${dims.w}x${dims.h} (gate max 1024x1024)`);
}

function pngDims(file) {
  const fd = openSync(file, 'r');
  const head = Buffer.alloc(24);
  try {
    if (readSync(fd, head, 0, 24, 0) < 24) return null;
  } finally {
    closeSync(fd);
  }
  if (head.readUInt32BE(12) !== 0x49484452) return null; // 'IHDR'
  return { w: head.readUInt32BE(16), h: head.readUInt32BE(20) };
}
