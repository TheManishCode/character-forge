/**
 * Hair.
 *
 * Two pieces. A cap is the head field pushed out by a small offset and cut to
 * the scalp, which is what short styles actually are. Strand cards are ribbons
 * grown from the scalp along its normal and bent by gravity, textured with a
 * generated alpha streak so each card reads as a clump rather than a plane.
 * Both are generated per character, so hair follows the head shape parameters.
 */

import { Blob, SDFField, Vec3 } from './sdf';
import { CharacterParams, HairStyleId } from './params';
import { Landmarks } from './anatomy';
import { HeadGeometry } from './head';

export interface HairResult {
  cap: { field: SDFField; bounds: { min: Vec3; max: Vec3 } } | null;
  cards: { positions: Float32Array; normals: Float32Array; uvs: Float32Array; colors: Float32Array; indices: Uint32Array } | null;
  color: string;
}

interface StyleDef {
  cap: number;
  cardLength: number;
  cardCount: number;
  width: number;
  gravity: number;
  volume: number;
  spread: number;
  roots: 'top' | 'crown' | 'all' | 'back';
}

const STYLES: Record<HairStyleId, StyleDef> = {
  bald: { cap: 0, cardLength: 0, cardCount: 0, width: 0, gravity: 0, volume: 0, spread: 0, roots: 'top' },
  buzz: { cap: 0.006, cardLength: 0, cardCount: 0, width: 0, gravity: 0, volume: 0, spread: 0, roots: 'top' },
  'short-crop': { cap: 0.008, cardLength: 0.028, cardCount: 2600, width: 0.009, gravity: 1.15, volume: 0.005, spread: 0.5, roots: 'top' },
  'side-part': { cap: 0.009, cardLength: 0.032, cardCount: 2600, width: 0.009, gravity: 1.15, volume: 0.006, spread: 0.7, roots: 'top' },
  'curly-short': { cap: 0.02, cardLength: 0.055, cardCount: 1200, width: 0.02, gravity: 0.3, volume: 0.024, spread: 0.9, roots: 'top' },
  coils: { cap: 0.028, cardLength: 0.045, cardCount: 1400, width: 0.022, gravity: 0.2, volume: 0.032, spread: 1, roots: 'top' },
  afro: { cap: 0.055, cardLength: 0.05, cardCount: 900, width: 0.024, gravity: 0.1, volume: 0.06, spread: 1, roots: 'all' },
  'long-straight': { cap: 0.014, cardLength: 0.34, cardCount: 1500, width: 0.02, gravity: 1, volume: 0.014, spread: 0.6, roots: 'top' },
  'long-wavy': { cap: 0.018, cardLength: 0.32, cardCount: 1500, width: 0.022, gravity: 1, volume: 0.02, spread: 0.7, roots: 'top' },
  bun: { cap: 0.016, cardLength: 0.09, cardCount: 900, width: 0.018, gravity: 0.6, volume: 0.014, spread: 0.5, roots: 'top' },
  ponytail: { cap: 0.016, cardLength: 0.26, cardCount: 1100, width: 0.018, gravity: 1, volume: 0.014, spread: 0.5, roots: 'crown' },
  braids: { cap: 0.014, cardLength: 0.3, cardCount: 260, width: 0.03, gravity: 1, volume: 0.012, spread: 0.35, roots: 'all' },
};

export function buildHair(p: CharacterParams, L: Landmarks, head: HeadGeometry, cells: number): HairResult {
  const style = STYLES[p.hairStyle] ?? STYLES['short-crop'];
  const hh = L.headHeight;
  const colour = p.hairColor;

  let cap: HairResult['cap'] = null;
  if (style.cap > 0) {
    const bounds = {
      min: [head.bounds.min[0] - style.cap * 2, head.bounds.min[1], head.bounds.min[2] - style.cap * 2] as Vec3,
      max: [head.bounds.max[0] + style.cap * 2, head.bounds.max[1] + style.cap * 2, head.bounds.max[2] + style.cap * 2] as Vec3,
    };
    const field = new SDFField(bounds.min, bounds.max, Math.round(cells * 0.8));
    for (const b of head.blobs) {
      const blob: Blob = { ...b, sdf: (x, y, z) => b.sdf(x, y, z) - style.cap };
      field.add(blob);
    }
    // Scalp mask: a hairline that runs high at the forehead, drops over the
    // temples and sits low at the nape, blended around the head so the cap has
    // no hard vertical edge.
    const frontY = L.chinY + hh * 0.80;
    const sideY = L.chinY + hh * 0.58;
    const backY = L.chinY + hh * 0.34;
    const czHead = L.headCentre[2];
    const mask = (x: number, y: number, z: number) => {
      const ang = Math.atan2(z - czHead, Math.abs(x) + 1e-6);
      const t = Math.max(0, Math.min(1, (ang + Math.PI / 2) / Math.PI));
      const lim = t < 0.5
        ? backY + (sideY - backY) * (t / 0.5)
        : sideY + (frontY - sideY) * ((t - 0.5) / 0.5);
      return lim - y;
    };
    field.intersect(mask, bounds);
    cap = { field, bounds };
  }

  if (style.cardCount === 0) return { cap, cards: null, color: colour };

  const cards = buildCards(p, L, head, style);
  return { cap, cards, color: colour };
}

function buildCards(p: CharacterParams, L: Landmarks, head: HeadGeometry, style: StyleDef) {
  const hh = L.headHeight;
  const centre: Vec3 = L.headCentre;
  const halfW = hh * 0.72 * (0.92 + 0.17 * p.faceWidth) * 0.5;
  const depth = hh * 0.88;

  // Deterministic pseudo-random so the same parameters give the same hair.
  let seed = 1337;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const SEGMENTS = 5;

  const baseColor = hexToRgb(p.hairColor);
  const partX = style.roots === 'top' ? 0.12 : 0;

  for (let i = 0; i < style.cardCount; i++) {
    // Root on the scalp, in spherical coordinates biased to the top.
    let theta: number, phi: number;
    const u = rnd(), v = rnd();
    if (style.roots === 'crown') {
      theta = Math.PI * (0.28 + 0.34 * u);
      phi = Math.PI * 2 * v;
    } else if (style.roots === 'all') {
      theta = Math.PI * (0.16 + 0.62 * u);
      phi = Math.PI * 2 * v;
    } else {
      theta = Math.PI * (0.02 + 0.30 * Math.pow(u, 0.7));
      phi = Math.PI * 2 * v;
    }
    // Never root a strand on the face: skip anything below the hairline and in
    // front of the skull, which is what made the first pass look like a curtain.
    const probeY = centre[1] + hh * 0.42 * Math.cos(theta);
    const probeZ = centre[2] - hh * 0.03 + depth * 0.47 * Math.sin(theta) * Math.sin(phi);
    if (probeY < L.chinY + hh * 0.62 && probeZ > centre[2] + hh * 0.02) continue;
    const sinT = Math.sin(theta), cosT = Math.cos(theta);
    const rx = halfW * (0.99 + 0.02 * rnd());
    const ry = hh * 0.42;
    const rz = depth * 0.47;
    const root: Vec3 = [
      centre[0] + rx * sinT * Math.cos(phi),
      centre[1] + ry * cosT,
      centre[2] - hh * 0.03 + rz * sinT * Math.sin(phi),
    ];
    const normal: Vec3 = [
      (root[0] - centre[0]) / (rx * rx),
      (root[1] - centre[1]) / (ry * ry),
      (root[2] - centre[2] + hh * 0.03) / (rz * rz),
    ];
    const nLen = Math.hypot(normal[0], normal[1], normal[2]) || 1;
    normal[0] /= nLen; normal[1] /= nLen; normal[2] /= nLen;

    // Part: strands near the front sweep away from the parting line.
    const partBias = (root[0] - partX * halfW) * 0.6;

    const length = style.cardLength * (0.75 + 0.5 * rnd());
    const width = style.width * (0.7 + 0.6 * rnd());
    const pts: Vec3[] = [];
    const gravity = style.gravity;
    for (let s = 0; s <= SEGMENTS; s++) {
      const t = s / SEGMENTS;
      const lift = style.volume * Math.sin(Math.PI * Math.min(1, t * 1.15));
      const outward = Math.sin(t * Math.PI * 0.85);
      const fall = gravity * t * t * length;
      const sway = Math.sin(t * Math.PI * 2.2 + i) * length * 0.05 * (style.gravity > 0.5 ? 1 : 0.3);
      pts.push([
        root[0] + normal[0] * (length * outward * 0.30 + lift) + partBias * t * 0.2 + sway * 0.5,
        root[1] + normal[1] * (length * outward * 0.30) + lift - fall * 1.35,
        root[2] + normal[2] * (length * outward * 0.30 + lift) - fall * 0.5,
      ]);
    }

    const shade = 0.82 + 0.36 * rnd();
    const startIndex = positions.length / 3;
    for (let s = 0; s <= SEGMENTS; s++) {
      const t = s / SEGMENTS;
      const a = pts[Math.max(0, s - 1)];
      const b = pts[Math.min(SEGMENTS, s + 1)];
      const tangent: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const tl = Math.hypot(tangent[0], tangent[1], tangent[2]) || 1;
      const tx = tangent[0] / tl, ty = tangent[1] / tl, tz = tangent[2] / tl;
      // Binormal perpendicular to the strand and to its normal.
      let bx = ty * normal[2] - tz * normal[1];
      let by = tz * normal[0] - tx * normal[2];
      let bz = tx * normal[1] - ty * normal[0];
      const bl = Math.hypot(bx, by, bz) || 1;
      bx /= bl; by /= bl; bz /= bl;
      const w = width * (1 - t * 0.72) * 0.5;
      const pnt = pts[s];
      positions.push(pnt[0] - bx * w, pnt[1] - by * w, pnt[2] - bz * w);
      positions.push(pnt[0] + bx * w, pnt[1] + by * w, pnt[2] + bz * w);
      normals.push(normal[0], normal[1], normal[2], normal[0], normal[1], normal[2]);
      uvs.push(0, t, 1, t);
      colors.push(baseColor[0] * shade, baseColor[1] * shade, baseColor[2] * shade);
      colors.push(baseColor[0] * shade, baseColor[1] * shade, baseColor[2] * shade);
      if (s > 0) {
        const a0 = startIndex + (s - 1) * 2;
        indices.push(a0, a0 + 1, a0 + 2, a0 + 1, a0 + 3, a0 + 2);
      }
    }
  }

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    uvs: new Float32Array(uvs),
    colors: new Float32Array(colors),
    indices: new Uint32Array(indices),
  };
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export const HAIR_STYLE_LABELS: { id: HairStyleId; label: string }[] = [
  { id: 'bald', label: 'Bald' },
  { id: 'buzz', label: 'Buzz' },
  { id: 'short-crop', label: 'Short crop' },
  { id: 'side-part', label: 'Side part' },
  { id: 'curly-short', label: 'Curly short' },
  { id: 'coils', label: 'Coils' },
  { id: 'afro', label: 'Afro' },
  { id: 'long-straight', label: 'Long straight' },
  { id: 'long-wavy', label: 'Long wavy' },
  { id: 'bun', label: 'Bun' },
  { id: 'ponytail', label: 'Ponytail' },
  { id: 'braids', label: 'Braids' },
];
