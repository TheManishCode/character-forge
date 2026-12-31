/**
 * Writes our generated body to an OBJ so the measurement harness can run on it.
 *
 *   node scripts/bundle-ours.mjs            # bundles this file to /tmp/ours.mjs
 *   node /tmp/ours.mjs /tmp/ours.obj        # writes the mesh
 *   node scripts/measure.mjs --input /tmp/ours.obj --out /tmp/ours.json
 *
 * The point of going through a file rather than measuring in-process is that
 * the reference mesh arrives as a file: both sides are measured by the same
 * code on the same representation, so a difference in the table is a difference
 * in the shape, not in how the two were read.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { buildCc0BodyGeometry, parseObj } from '../src/core/cc0Head';
import { computeLandmarks } from '../src/core/anatomy';
import { DEFAULT_PARAMS } from '../src/core/params';

const outPath = process.argv[2] ?? '/tmp/ours.obj';
const basePath = process.argv[3] ?? 'public/base/makehuman-base.obj';
const parsed = parseObj(readFileSync(basePath, 'utf8'));
const params = { ...DEFAULT_PARAMS, height: 1.75 };
const L = computeLandmarks(params);
const geo = buildCc0BodyGeometry(parsed, L);
const pos = geo.getAttribute('position');
const idx = geo.getIndex();

const lines: string[] = [`# character-forge generated body, ${pos.count} vertices`];
for (let i = 0; i < pos.count; i++) {
  lines.push(`v ${pos.getX(i).toFixed(5)} ${pos.getY(i).toFixed(5)} ${pos.getZ(i).toFixed(5)}`);
}
if (idx) {
  for (let i = 0; i < idx.count; i += 3) {
    lines.push(`f ${idx.getX(i) + 1} ${idx.getX(i + 1) + 1} ${idx.getX(i + 2) + 1}`);
  }
}
writeFileSync(outPath, lines.join('\n') + '\n');
process.stderr.write(`wrote ${outPath}: ${pos.count} vertices, ${idx ? idx.count / 3 : 0} triangles\n`);
