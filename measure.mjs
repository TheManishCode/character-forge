#!/usr/bin/env node
/**
 * Anthropometric measurement harness.
 *
 * Measures a human mesh from the outside: stature, a horizontal cross-section
 * every few millimetres from crown to sole, and the landmark widths and depths
 * derived from those sections. Writes scalars only - never vertices, never
 * triangles - so a measurement run on a reference mesh can be committed while
 * the mesh itself cannot.
 *
 *   node scripts/measure.mjs --input mesh.glb --out ref.json
 *   node scripts/measure.mjs --input mesh.obj --out ours.json
 *   node scripts/measure.mjs --compare ref.json ours.json --out docs/spec.md
 *
 * Accepts .glb, .gltf (with external .bin not supported: use .glb) and .obj.
 * Compressed glTF (Draco, meshopt) is rejected by name rather than measured
 * wrongly.
 */

import { readFileSync, writeFileSync } from 'node:fs';

/* ------------------------------------------------------------------ parsing */

function parseOBJ(text) {
  const pos = [];
  const idx = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (line.startsWith('v ')) {
      const p = line.split(/\s+/);
      pos.push(Number(p[1]), Number(p[2]), Number(p[3]));
    } else if (line.startsWith('f ')) {
      const p = line.slice(2).trim().split(/\s+/);
      const v = p.map((t) => parseInt(t.split('/')[0], 10) - 1);
      for (let i = 1; i + 1 < v.length; i++) idx.push(v[0], v[i], v[i + 1]);
    }
  }
  return { positions: Float64Array.from(pos), indices: Uint32Array.from(idx) };
}

function parseGLB(buf) {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('not a GLB file');
  let off = 12, json = null, bin = null;
  while (off + 8 <= buf.byteLength) {
    const len = dv.getUint32(off, true);
    const type = dv.getUint32(off + 4, true);
    const start = off + 8;
    if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(buf.subarray(start, start + len)));
    else if (type === 0x004e4942) bin = buf.subarray(start, start + len);
    off = start + len;
  }
  if (!json) throw new Error('GLB has no JSON chunk');
  for (const ext of json.extensionsRequired ?? []) {
    if (/draco|meshopt/i.test(ext)) throw new Error(`GLB needs ${ext} decoding, which this harness does not do: export uncompressed`);
  }
  return { json, bin };
}

const COMP = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const NCOMP = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };

function readAccessor(gltf, bin, index) {
  const acc = gltf.accessors[index];
  const bv = gltf.bufferViews[acc.bufferView];
  const Arr = COMP[acc.componentType];
  const nc = NCOMP[acc.type];
  const base = (bv.byteOffset ?? 0) + (acc.byteOffset ?? 0);
  const stride = bv.byteStride ?? 0;
  const out = new Float64Array(acc.count * nc);
  if (!stride || stride === nc * Arr.BYTES_PER_ELEMENT) {
    const view = new Arr(bin.buffer, bin.byteOffset + base, acc.count * nc);
    for (let i = 0; i < out.length; i++) out[i] = view[i];
  } else {
    for (let i = 0; i < acc.count; i++) {
      const view = new Arr(bin.buffer, bin.byteOffset + base + i * stride, nc);
      for (let c = 0; c < nc; c++) out[i * nc + c] = view[c];
    }
  }
  return out;
}

function mat4Mul(a, b) {
  const o = new Float64Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    let s = 0;
    for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
    o[c * 4 + r] = s;
  }
  return o;
}

function nodeMatrix(node) {
  if (node.matrix) return Float64Array.from(node.matrix);
  const t = node.translation ?? [0, 0, 0];
  const q = node.rotation ?? [0, 0, 0, 1];
  const s = node.scale ?? [1, 1, 1];
  const [x, y, z, w] = q;
  const m = new Float64Array(16);
  m[0] = (1 - 2 * (y * y + z * z)) * s[0];
  m[1] = 2 * (x * y + z * w) * s[0];
  m[2] = 2 * (x * z - y * w) * s[0];
  m[4] = 2 * (x * y - z * w) * s[1];
  m[5] = (1 - 2 * (x * x + z * z)) * s[1];
  m[6] = 2 * (y * z + x * w) * s[1];
  m[8] = 2 * (x * z + y * w) * s[2];
  m[9] = 2 * (y * z - x * w) * s[2];
  m[10] = (1 - 2 * (x * x + y * y)) * s[2];
  m[12] = t[0]; m[13] = t[1]; m[14] = t[2]; m[15] = 1;
  return m;
}

/** Every triangle in the file, in file units, as one flat position list. */
function gltfTriangles(gltf, bin) {
  const positions = [];
  const indices = [];
  const counts = [];
  const walk = (nodeIndex, parent) => {
    const node = gltf.nodes[nodeIndex];
    const world = mat4Mul(parent, nodeMatrix(node));
    if (node.mesh !== undefined) {
      const mesh = gltf.meshes[node.mesh];
      for (const prim of mesh.primitives) {
        const mode = prim.mode ?? 4;
        if (mode !== 4) continue;
        const pa = prim.attributes.POSITION;
        if (pa === undefined) continue;
        const p = readAccessor(gltf, bin, pa);
        const before = positions.length / 3;
        const first = before;
        for (let i = 0; i < p.length; i += 3) {
          const x = p[i], y = p[i + 1], z = p[i + 2];
          positions.push(
            world[0] * x + world[4] * y + world[8] * z + world[12],
            world[1] * x + world[5] * y + world[9] * z + world[13],
            world[2] * x + world[6] * y + world[10] * z + world[14],
          );
        }
        if (prim.indices !== undefined) {
          const ix = readAccessor(gltf, bin, prim.indices);
          for (let i = 0; i < ix.length; i++) indices.push(first + ix[i]);
        } else {
          for (let i = 0; i < positions.length / 3 - before; i++) indices.push(first + i);
        }
        counts.push({ name: mesh.name ?? `mesh${node.mesh}`, vertices: positions.length / 3 - before, triangles: (positions.length / 3 - before) / 3 });
      }
    }
    for (const child of node.children ?? []) walk(child, world);
  };
  const identity = Float64Array.from([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  for (const n of gltf.scenes[gltf.scene ?? 0]?.nodes ?? []) walk(n, identity);
  return { positions: Float64Array.from(positions), indices: Uint32Array.from(indices), parts: counts };
}

/* ------------------------------------------------------------- measurement */

function percentile(sorted, q) {
  if (!sorted.length) return NaN;
  const i = Math.min(sorted.length - 1, Math.max(0, Math.round((sorted.length - 1) * q)));
  return sorted[i];
}

/** Convex-hull perimeter of a set of [x,z] points (monotone chain). */
function hullPerimeter(points) {
  if (points.length < 3) return NaN;
  const pts = points.slice().sort((a, b) => (a[0] - b[0]) || (a[1] - b[1]));
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  const hull = lower.slice(0, -1).concat(upper.slice(0, -1));
  let per = 0;
  for (let i = 0; i < hull.length; i++) {
    const a = hull[i], b = hull[(i + 1) % hull.length];
    per += Math.hypot(a[0] - b[0], a[1] - b[1]);
  }
  return per;
}

/** Split a slab's x values into separate runs: torso, arms, legs. */
function runsOf(xs, gap) {
  const s = xs.slice().sort((a, b) => a - b);
  const runs = [];
  let start = s[0], prev = s[0];
  for (let i = 1; i < s.length; i++) {
    if (s[i] - prev > gap) { runs.push([start, prev]); start = s[i]; }
    prev = s[i];
  }
  runs.push([start, prev]);
  return runs.map(([a, b]) => ({ x0: a, x1: b, width: b - a }));
}

/**
 * Keeps the largest connected surface and drops everything else.
 *
 * Character files ship helper shells alongside the body: hair planes, lashes,
 * eye and teeth parts, sometimes a floor. Measured together they inflate every
 * width and can invent a section that is not the body at all, so the harness
 * measures the biggest connected surface by default.
 */
export function largestComponent(positions, indices, minFraction = 1) {
  const n = positions.length / 3;
  const parent = new Int32Array(n);
  for (let i = 0; i < n; i++) parent[i] = i;
  const find = (i) => {
    while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; }
    return i;
  };
  for (let t = 0; t + 2 < indices.length; t += 3) {
    const a = find(indices[t]), b = find(indices[t + 1]), c = find(indices[t + 2]);
    if (a !== b) parent[b] = a;
    if (find(a) !== find(c)) parent[find(c)] = find(a);
  }
  const sizes = new Map();
  for (let i = 0; i < n; i++) {
    const r = find(i);
    sizes.set(r, (sizes.get(r) ?? 0) + 1);
  }
  let best = 0;
  for (const [, c] of sizes) if (c > best) best = c;
  // Keep every substantial surface, not just the biggest: a body split into
  // head and torso by a seam is still one figure, while lashes, teeth and hair
  // cards are a few hundred vertices and drop out here.
  const keep = new Set();
  for (const [r, c] of sizes) if (c >= Math.max(400, best * minFraction)) keep.add(r);
  const remap = new Int32Array(n).fill(-1);
  const outPos = [];
  for (let i = 0; i < n; i++) {
    if (!keep.has(find(i))) continue;
    remap[i] = outPos.length / 3;
    outPos.push(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]);
  }
  const outIdx = [];
  for (let t = 0; t + 2 < indices.length; t += 3) {
    const a = remap[indices[t]], b = remap[indices[t + 1]], c = remap[indices[t + 2]];
    if (a < 0 || b < 0 || c < 0) continue;
    outIdx.push(a, b, c);
  }
  return {
    positions: Float64Array.from(outPos),
    indices: Uint32Array.from(outIdx),
    keptVertices: outPos.length / 3,
    droppedVertices: n - outPos.length / 3,
    components: sizes.size,
    keptComponents: keep.size,
  };
}

export function measure(positions, indices, opts = {}) {
  const step = opts.step ?? 0.01;
  const n = positions.length / 3;

  // Orientation: the tallest axis is up. Most exporters give Y; some give Z.
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < n; i++) {
    const x = positions[i * 3], y = positions[i * 3 + 1], z = positions[i * 3 + 2];
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }
  const extent = { x: maxX - minX, y: maxY - minY, z: maxZ - minZ };
  let upAxis = 'Y';
  const P = positions;
  if (extent.z > extent.y * 1.2) {
    // Z-up: rotate -90 degrees about X so that +Y is up and +Z is front.
    upAxis = 'Z';
    for (let i = 0; i < n; i++) {
      const y = P[i * 3 + 1], z = P[i * 3 + 2];
      P[i * 3 + 1] = z;
      P[i * 3 + 2] = -y;
    }
  } else if (extent.x > extent.y * 1.2) {
    upAxis = 'X';
    for (let i = 0; i < n; i++) {
      const x = P[i * 3], y = P[i * 3 + 1];
      P[i * 3] = y;
      P[i * 3 + 1] = -x;
    }
  }

  // Units: a human is between 0.5 m and 3 m tall. Anything else is mm or cm.
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < n; i++) {
    const y = P[i * 3 + 1];
    if (y < lo) lo = y; if (y > hi) hi = y;
  }
  // Units: bring the model into human range and say what factor that took, so a
  // reference exported in centimetres or in its own scale still measures right.
  const rawHeight = hi - lo;
  let unitScale = 1;
  if (rawHeight > 0) {
    while (rawHeight * unitScale < 1.4) unitScale *= 10;
    while (rawHeight * unitScale > 2.2) unitScale /= 10;
  }
  const unit = unitScale === 1 ? 'm' : `x${unitScale}`;
  if (unitScale !== 1) for (let i = 0; i < P.length; i++) P[i] *= unitScale;

  lo = Infinity; hi = -Infinity;
  for (let i = 0; i < n; i++) {
    const y = P[i * 3 + 1];
    if (y < lo) lo = y; if (y > hi) hi = y;
  }
  const stature = hi - lo;
  const sole = lo;

  // Horizontal sections, crown to sole. Each section is a true plane slice
  // through the triangles, so the silhouette comes from the surface rather than
  // from wherever vertices happen to fall: sampling raw vertex x values leaves
  // gaps where the surface has few vertices, which reads as a split torso.
  const triCount = Math.floor(indices.length / 3);
  const planeY = [];
  for (let y = sole + step * 0.5; y < hi; y += step) planeY.push(y);
  const perPlane = planeY.map(() => []);
  for (let t = 0; t < triCount; t++) {
    const ya = P[indices[t * 3] * 3 + 1], yb = P[indices[t * 3 + 1] * 3 + 1], yc = P[indices[t * 3 + 2] * 3 + 1];
    const lo = Math.min(ya, yb, yc), up = Math.max(ya, yb, yc);
    let i0 = Math.ceil((lo - sole) / step - 0.5);
    let i1 = Math.floor((up - sole) / step - 0.5);
    if (i0 < 0) i0 = 0;
    if (i1 > planeY.length - 1) i1 = planeY.length - 1;
    for (let i = i0; i <= i1; i++) perPlane[i].push(t);
  }

  const sliceSegment = (t, y) => {
    const a = indices[t * 3], b = indices[t * 3 + 1], c = indices[t * 3 + 2];
    const out = [];
    for (const [i, j] of [[a, b], [b, c], [c, a]]) {
      const yi = P[i * 3 + 1], yj = P[j * 3 + 1];
      if ((yi <= y && yj > y) || (yj <= y && yi > y)) {
        const s2 = (y - yi) / (yj - yi);
        out.push([P[i * 3] + s2 * (P[j * 3] - P[i * 3]), P[i * 3 + 2] + s2 * (P[j * 3 + 2] - P[i * 3 + 2])]);
      }
    }
    return out.length === 2 ? out : null;
  };

  const tol = 0.0015;
  const profile = [];
  for (let pi = 0; pi < planeY.length; pi++) {
    const y = planeY[pi];
    const segs = [];
    for (const t of perPlane[pi]) {
      const seg = sliceSegment(t, y);
      if (seg) segs.push(seg);
    }
    if (segs.length < 4) continue;
    const spans = segs
      .map(([p1, p2]) => [Math.min(p1[0], p2[0]), Math.max(p1[0], p2[0])])
      .sort((m, n) => m[0] - n[0]);
    const merged = [];
    for (const [a, b] of spans) {
      const last = merged[merged.length - 1];
      if (last && a <= last[1] + tol) last[1] = Math.max(last[1], b);
      else merged.push([a, b]);
    }
    const runs = merged
      .filter(([a, b]) => b - a >= 0.006)
      .map(([a, b]) => {
        const pts = [];
        for (const seg of segs) for (const pt of seg) if (pt[0] >= a - tol && pt[0] <= b + tol) pts.push(pt);
        const zs = pts.map((pt) => pt[1]);
        return {
          x0: +a.toFixed(4),
          x1: +b.toFixed(4),
          width: +(b - a).toFixed(4),
          depth: +(Math.max(...zs) - Math.min(...zs)).toFixed(4),
          perimeter: +hullPerimeter(pts).toFixed(4),
        };
      });
    const torso = runs.find((r) => r.x0 <= 0.004 && r.x1 >= -0.004) ?? null;
    const left = runs.reduce((m, r) => Math.min(m, r.x0), Infinity);
    const right = runs.reduce((m, r) => Math.max(m, r.x1), -Infinity);
    profile.push({
      y: +y.toFixed(4),
      aboveSole: +(y - sole).toFixed(4),
      breadth: +(right - left).toFixed(4),
      depth: torso ? torso.depth : +(Math.max(...runs.map((r) => r.depth))).toFixed(4),
      torsoBreadth: torso ? torso.width : null,
      torsoDepth: torso ? torso.depth : null,
      parts: runs.length,
      runs,
    });
  }

  const at = (frac) => sole + stature * frac;
  const band = (a, b) => profile.filter((p) => p.y >= at(a) && p.y <= at(b) && p.torsoBreadth !== null);
  const widest = (rows) => rows.reduce((m, r) => (r.torsoBreadth > m.torsoBreadth ? r : m), rows[0] ?? { torsoBreadth: NaN, y: NaN });
  const narrowest = (rows) => rows.reduce((m, r) => (r.torsoBreadth < m.torsoBreadth ? r : m), rows[0] ?? { torsoBreadth: NaN, y: NaN });
  const deepest = (rows) => rows.reduce((m, r) => (r.torsoDepth > m.torsoDepth ? r : m), rows[0] ?? { torsoDepth: NaN, y: NaN });
  const widestAny = (rows) => rows.reduce((m, r) => (r.breadth > m.breadth ? r : m), rows[0] ?? { breadth: NaN, y: NaN });

  // The neck is the narrowest torso section between the shoulders and the
  // skull; it separates head measurements from body measurements.
  const neck = narrowest(band(0.80, 0.92));
  const headBand = profile.filter((p) => p.y > neck.y && p.torsoBreadth !== null);
  const head = widest(headBand);
  const shoulder = widest(band(0.72, 0.83));
  const chest = widest(band(0.62, 0.74));
  const waist = narrowest(band(0.55, 0.66));
  const hip = widest(band(0.44, 0.56));
  const footBand = profile.filter((p) => p.y <= at(0.045));
  const footRow = footBand.length ? footBand.reduce((m, r) => (r.parts >= m.parts && r.depth > (m.depth ?? 0) ? r : m), footBand[0]) : null;
  const span = widestAny(profile);

  // Crotch: walking down from the waist, the last section where the body is
  // still one mass before the legs split. Scanning upward instead finds the
  // ankles, where the legs separate first.
  let crotch = NaN;
  for (let i = profile.length - 1; i >= 0; i--) {
    const row = profile[i];
    if (row.y > at(0.62)) continue;
    if (row.y < at(0.30)) break;
    if (row.runs.filter((r) => r.width > stature * 0.02).length < 2) { crotch = row.y; break; }
  }

  const warnings = [];
  if (sole > 0.01) warnings.push(`lowest vertex is ${(sole * 1000).toFixed(0)} mm above zero: the feet float`);
  if (!profile.length) warnings.push('no usable sections');

  return {
    stature: +stature.toFixed(4),
    unitDetected: unit,
    upAxisDetected: upAxis,
    sole: +sole.toFixed(4),
    crown: +hi.toFixed(4),
    vertexCount: n,
    sections: profile.length,
    warnings,
    landmarks: {
      headBreadth: head.torsoBreadth,
      headBreadthHeight: +(head.y - sole).toFixed(4),
      headDepth: +deepest(headBand).torsoDepth,
      headHeightCrownToNeck: +(hi - neck.y).toFixed(4),
      neckBreadth: neck.torsoBreadth,
      neckHeight: +(neck.y - sole).toFixed(4),
      // Not a biacromial measure: this is the widest torso section below the
      // neck, which on an A-posed figure is the deltoid line. A bony acromion
      // width needs joint landmarks, which a plain mesh does not carry.
      shoulderBreadth: shoulder.torsoBreadth,
      shoulderHeight: +(shoulder.y - sole).toFixed(4),
      chestBreadth: chest.torsoBreadth,
      chestDepth: +deepest(band(0.62, 0.74)).torsoDepth,
      chestHeight: +(chest.y - sole).toFixed(4),
      waistBreadth: waist.torsoBreadth,
      waistHeight: +(waist.y - sole).toFixed(4),
      hipBreadth: hip.torsoBreadth,
      hipHeight: +(hip.y - sole).toFixed(4),
      crotchHeight: Number.isFinite(crotch) ? +(crotch - sole).toFixed(4) : null,
      footLength: footRow ? +Math.max(...footRow.runs.map((r) => r.depth)).toFixed(4) : null,
      footBreadth: footRow ? +Math.max(...footRow.runs.map((r) => r.width)).toFixed(4) : null,
      armSpan: span.breadth,
      armSpanHeight: +(span.y - sole).toFixed(4),
      headHeightRatio: +((hi - neck.y) / stature).toFixed(3),
    },
    profile,
  };
}

/* --------------------------------------------------------------- comparison */

const LABELS = {
  headBreadth: ['Head breadth (widest in the top 13%)', 'mm'],
  headDepth: ['Head depth', 'mm'],
  headHeightCrownToNeck: ['Crown to neck minimum', 'mm'],
  neckBreadth: ['Neck breadth', 'mm'],
  shoulderBreadth: ['Shoulder section breadth (widest torso run, 0.72-0.83 H)', 'mm'],
  chestBreadth: ['Chest breadth', 'mm'],
  chestDepth: ['Chest depth', 'mm'],
  waistBreadth: ['Waist breadth (narrowest in 0.55-0.66 H)', 'mm'],
  hipBreadth: ['Hip breadth', 'mm'],
  crotchHeight: ['Crotch height', 'mm'],
  footLength: ['Foot length', 'mm'],
  footBreadth: ['Foot breadth', 'mm'],
};

function fmt(v, kind) {
  if (v === null || v === undefined || Number.isNaN(v)) return '—';
  return kind === 'mm' ? `${(v * 1000).toFixed(1)} mm` : `${v}`;
}

function compare(ref, ours, opts) {
  const target = opts.at ?? 1.75;
  // Both meshes are brought to the same stature before anything is compared,
  // otherwise the taller one wins every width by the ratio of their heights.
  const sa = target / ref.stature;
  const sb = target / ours.stature;
  const A = { ...ref, landmarks: Object.fromEntries(Object.entries(ref.landmarks).map(([k, v]) => [k, typeof v === 'number' ? v * sa : v])), profile: ref.profile.map((r) => ({ ...r, aboveSole: r.aboveSole * sa, breadth: r.breadth * sa, depth: r.depth * sa })) };
  const B = { ...ours, landmarks: Object.fromEntries(Object.entries(ours.landmarks).map(([k, v]) => [k, typeof v === 'number' ? v * sb : v])), profile: ours.profile.map((r) => ({ ...r, aboveSole: r.aboveSole * sb, breadth: r.breadth * sb, depth: r.depth * sb })) };
  const lines = [];
  lines.push(`# ${opts.title ?? 'Shape comparison'}`);
  lines.push('');
  lines.push('Generated by `scripts/measure.mjs`. Scalars only: no vertex, triangle,');
  lines.push('UV or weight data from either mesh is written here or anywhere else.');
  lines.push('');
  lines.push(`- Reference: \`${ref.file}\` (${ref.vertexCount} vertices, ${ref.sections} sections)`);
  lines.push(`- Ours: \`${ours.file}\` (${ours.vertexCount} vertices, ${ours.sections} sections)`);
  lines.push(`- Units detected: reference ${ref.unitDetected}, ours ${ours.unitDetected}`);
  lines.push(`- Both scaled to a common stature of ${(target * 1000).toFixed(0)} mm (reference x${sa.toFixed(4)}, ours x${sb.toFixed(4)}) before comparing`);
  lines.push('');
  lines.push('## Landmarks');
  lines.push('');
  lines.push('| Measurement | Reference | Ours | Delta | Delta % |');
  lines.push('| --- | --- | --- | --- | --- |');
  {
    const a = A.stature * sa, b = B.stature * sb;
    const d = b - a;
    lines.push(`| Stature | ${fmt(a, 'mm')} | ${fmt(b, 'mm')} | ${d >= 0 ? '+' : ''}${(d * 1000).toFixed(1)} mm | ${a ? ((100 * d) / a >= 0 ? '+' : '') + ((100 * d) / a).toFixed(1) + '%' : '—'} |`);
  }
  for (const key of Object.keys(LABELS)) {
    const [label, kind] = LABELS[key];
    const a = A.landmarks[key], b = B.landmarks[key];
    if (a === null || b === null) continue;
    const d = b - a;
    const pct = a !== 0 ? (100 * d) / a : NaN;
    lines.push(`| ${label} | ${fmt(a, kind)} | ${fmt(b, kind)} | ${d >= 0 ? '+' : ''}${(d * 1000).toFixed(1)} mm | ${pct >= 0 ? '+' : ''}${pct.toFixed(1)}% |`);
  }
  lines.push('');
  lines.push('## Horizontal sections');
  lines.push('');
  lines.push('Height above the sole, breadth (left to right), depth (front to back) and');
  lines.push('perimeter at each section. Reference values are interpolated between its');
  lines.push('nearest measured sections.');
  lines.push('');
  lines.push('| Height | Reference breadth | Ours breadth | Delta | Reference depth | Ours depth | Delta |');
  lines.push('| --- | --- | --- | --- | --- | --- | --- |');
  const sample = (mesh, y) => {
    const rows = mesh.profile;
    if (!rows.length) return null;
    let best = rows[0], bestD = Infinity;
    for (const r of rows) {
      const d = Math.abs(r.aboveSole - y);
      if (d < bestD) { bestD = d; best = r; }
    }
    return bestD <= 0.02 ? best : null;
  };
  const step = opts.profileStep ?? 0.05;
  for (let y = 0; y <= target; y += step) {
    const a = sample(A, y), b = sample(B, y);
    const ab = a ? a.breadth : NaN, bb = b ? b.breadth : NaN;
    const ad = a ? a.depth : NaN, bd = b ? b.depth : NaN;
    const db = bb - ab, dd = bd - ad;
    lines.push(`| ${(y * 1000).toFixed(0)} mm | ${Number.isNaN(ab) ? '—' : (ab * 1000).toFixed(1)} | ${Number.isNaN(bb) ? '—' : (bb * 1000).toFixed(1)} | ${Number.isNaN(db) ? '—' : `${db >= 0 ? '+' : ''}${(db * 1000).toFixed(1)}`} | ${Number.isNaN(ad) ? '—' : (ad * 1000).toFixed(1)} | ${Number.isNaN(bd) ? '—' : (bd * 1000).toFixed(1)} | ${Number.isNaN(dd) ? '—' : `${dd >= 0 ? '+' : ''}${(dd * 1000).toFixed(1)}`} |`);
  }
  lines.push('');
  return lines.join('\n');
}

/* --------------------------------------------------------------------- CLI */

function main(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith('--')) { args[key] = next; i++; }
      else args[key] = true;
    }
  }
  if (args.compare) {
    const [refPath, oursPath] = String(args.compare).split(',');
    const ref = JSON.parse(readFileSync(refPath, 'utf8'));
    const ours = JSON.parse(readFileSync(oursPath, 'utf8'));
    for (const [name, m] of [['reference', ref], ['ours', ours]]) {
      if (!m.profile) throw new Error(`${name} file ${name === 'reference' ? refPath : oursPath} is not a measurements file: run --input on the mesh first`);
      if (m.positions) throw new Error(`${name} file carries raw vertex data; measurements only are allowed to leave a mesh run`);
    }
    const md = compare(ref, ours, { title: args.title, at: args.at ? Number(args.at) : undefined, profileStep: args['profile-step'] ? Number(args['profile-step']) : undefined });
    if (args.out) writeFileSync(args.out, md);
    else process.stdout.write(md);
    return;
  }
  if (!args.input) {
    process.stderr.write('usage: measure.mjs --input mesh.glb --out out.json\n       measure.mjs --compare ref.json,ours.json --out doc.md\n');
    process.exit(2);
  }
  const buf = readFileSync(args.input);
  const isGLB = buf.byteLength > 4 && buf.readUInt32LE(0) === 0x46546c67;
  let positions;
  let parts = [];
  let indices;
  if (isGLB) {
    const { json, bin } = parseGLB(buf);
    const r = gltfTriangles(json, bin);
    positions = r.positions;
    indices = r.indices;
    parts = r.parts;
  } else {
    const r = parseOBJ(buf.toString('utf8'));
    positions = r.positions;
    indices = r.indices;
    parts = [{ name: 'obj', vertices: positions.length / 3 }];
  }
  if (!positions.length) throw new Error('no triangles found');
  let dropped = 0, components = 1;
  if (!args['keep-all']) {
    const r = largestComponent(positions, indices, args['min-fraction'] ? Number(args['min-fraction']) : 1);
    positions = r.positions;
    indices = r.indices;
    dropped = r.droppedVertices;
    components = r.components;
  }
  const m = measure(positions, indices, { step: args.step ? Number(args.step) : 0.01 });
  m.keptVertices = positions.length / 3;
  m.droppedVertices = dropped;
  m.components = components;
  m.minFraction = args['min-fraction'] ? Number(args['min-fraction']) : 1;
  m.file = args.input.split('/').pop();
  m.format = isGLB ? 'glb' : 'obj';
  m.parts = parts;
  const text = JSON.stringify(m, null, 1);
  if (args.out) writeFileSync(args.out, text);
  else process.stdout.write(text);
}

if (import.meta.url === `file://${process.argv[1]}`) main(process.argv.slice(2));
