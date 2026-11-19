// Trims and compresses the sample photographs: it cuts the black letterbox bars the image model sometimes adds,
// scales every picture down to what a cover panel can use and re-encodes it as a small JPEG.
//
//   node tools/trim-samples.mjs
//
// The trims are listed per file: the model returns 16:9 frames with black bars on some of them.

import { readdirSync, renameSync, statSync, unlinkSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const samples = join(here, '..', 'app', 'samples');

/**
 * The bars to cut, per file: the height to keep, the width to keep and the offset of the kept band from the top.
 *
 * The image model sometimes returns a frame with black bars, or writes a mark in the corner; both are cut off
 * here rather than shipped.
 */
const TRIMS = {
  'neon-trio.jpg': { height: 600, width: 1280, top: 60 },
  'tunnel-lights.jpg': { height: 620, width: 1280, top: 50 },
  'boardwalk-dusk.jpg': { height: 1110, width: 840, top: 0 },
};

for (const name of readdirSync(samples)) {
  if (!/\.(jpg|jpeg|png)$/i.test(name)) continue;
  const file = join(samples, name);
  const trim = TRIMS[name];
  if (trim) {
    const cropped = join(samples, `.trim-${name}`);
    execFileSync('sips', [
      '--cropToHeightWidth', String(trim.height), String(trim.width),
      '--cropOffset', String(trim.top), '0',
      file, '--out', cropped,
    ]);
    renameSync(cropped, file);
  }
  const out = join(samples, `.out-${name.replace(/\.(jpg|jpeg|png)$/i, '.jpg')}`);
  execFileSync('sips', [
    '-s', 'format', 'jpeg',
    '-s', 'formatOptions', '72',
    '--resampleHeightWidthMax', '1400',
    file, '--out', out,
  ]);
  renameSync(out, file);
  console.log(`${name}: ${statSync(file).size} bytes`);
}
