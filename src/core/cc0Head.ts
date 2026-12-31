/**
 * CC0 head base.
 *
 * The procedural head is a set of blended ellipsoids, and at the size a face is
 * actually looked at it reads as a mask. This module loads the MakeHuman base
 * mesh instead, which is a real modelled human head with eyelids, nose wings and
 * lips, and fits it onto our landmarks.
 *
 * Licence: MakeHuman's bundled assets are released under CC0 1.0 Universal; the
 * asset file itself carries the notice. The source code of MakeHuman is AGPL,
 * but this file does not contain or link any of it: only the CC0 mesh data is
 * used, and it is copied unmodified into public/base/.
 * https://github.com/makehumancommunity/makehuman/blob/master/LICENSE.md
 */

import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Vec3 } from './sdf';
import { Landmarks } from './anatomy';

export interface ParsedObj {
  positions: Float32Array;
  /** Texture coordinates, one pair per position. Present on the MakeHuman base. */
  uvs: Float32Array;
  /** Original OBJ vertex index for each output vertex. Skin weights index this. */
  sourceVertex: Int32Array;
  indices: Uint32Array;
  vertexCount: number;
  triangleCount: number;
}

/**
 * Minimal Wavefront parser: positions, texture coordinates and faces, quads
 * triangulated. Vertices are split per (position, uv) pair, because one position
 * can carry different texture coordinates on different faces.
 */
export function parseObj(text: string): ParsedObj {
  const rawPositions: number[] = [];
  const rawUvs: number[] = [];
  const positions: number[] = [];
  const uvs: number[] = [];
  const sourceVertex: number[] = [];
  const indices: number[] = [];
  const lookup = new Map<string, number>();
  const vertex = (vKey: string, tKey: string): number => {
    const key = vKey + '/' + tKey;
    const hit = lookup.get(key);
    if (hit !== undefined) return hit;
    const vi = Number(vKey);
    const v = vi > 0 ? vi - 1 : rawPositions.length / 3 + vi;
    positions.push(rawPositions[v * 3], rawPositions[v * 3 + 1], rawPositions[v * 3 + 2]);
    sourceVertex.push(v);
    if (tKey.length > 0 && rawUvs.length > 0) {
      const ti = Number(tKey);
      const t = ti > 0 ? ti - 1 : rawUvs.length / 2 + ti;
      uvs.push(rawUvs[t * 2], rawUvs[t * 2 + 1]);
    } else {
      uvs.push(0, 0);
    }
    const next = positions.length / 3 - 1;
    lookup.set(key, next);
    return next;
  };
  const lines = text.split('\n');
  for (const raw of lines) {
    const line = raw.trim();
    if (line.length === 0 || line[0] === '#') continue;
    if (line.startsWith('v ')) {
      const parts = line.split(/\s+/);
      rawPositions.push(Number(parts[1]), Number(parts[2]), Number(parts[3]));
    } else if (line.startsWith('vt ')) {
      const parts = line.split(/\s+/);
      rawUvs.push(Number(parts[1]), Number(parts[2]));
    } else if (line.startsWith('f ')) {
      const parts = line.slice(2).trim().split(/\s+/);
      const idx = parts.map((p) => {
        const [vKey, tKey = ''] = p.split('/');
        return vertex(vKey, tKey);
      });
      for (let i = 1; i + 1 < idx.length; i++) indices.push(idx[0], idx[i], idx[i + 1]);
    }
  }
  return {
    positions: new Float32Array(positions),
    uvs: new Float32Array(uvs),
    sourceVertex: new Int32Array(sourceVertex),
    indices: new Uint32Array(indices),
    vertexCount: positions.length / 3,
    triangleCount: indices.length / 3,
  };
}

/**
 * The MakeHuman base stands along +Y with feet at its lowest Y. Normalise to
 * metres with the feet on the ground at the requested stature.
 */
export function normaliseBase(parsed: ParsedObj, heightMetres: number): ParsedObj {
  const p = parsed.positions;
  // The base stands along +Y with feet at the lowest Y and faces +Z.
  let minY = Infinity, maxY = -Infinity;
  for (let i = 1; i < p.length; i += 3) {
    if (p[i] < minY) minY = p[i];
    if (p[i] > maxY) maxY = p[i];
  }
  const scale = heightMetres / (maxY - minY);
  const out = new Float32Array(p.length);
  for (let i = 0; i < p.length; i += 3) {
    out[i] = p[i] * scale;
    out[i + 1] = (p[i + 1] - minY) * scale;
    out[i + 2] = p[i + 2] * scale;
  }
  return { positions: out, uvs: parsed.uvs, sourceVertex: parsed.sourceVertex, indices: parsed.indices, vertexCount: parsed.vertexCount, triangleCount: parsed.triangleCount };
}

/**
 * Cut the head off the normalised base and fit it to our landmarks: same chin
 * height, same head height, centred on the neck.
 */
export interface Cc0Head {
  geometry: THREE.BufferGeometry;
  bounds: { min: Vec3; max: Vec3 };
  eyes: { centre: Vec3; radius: number; side: -1 | 1 }[];
}

/**
 * The whole MakeHuman body, normalised to our height with feet on the floor:
 * real hands with fingers, real feet, a face with modelled eyelids. It replaces
 * the SDF body outright; the parametric system drives it rather than building it.
 */
/**
 * Eye anchors measured on the full body mesh itself. The cut head is fitted to
 * our landmarks, but the body keeps MakeHuman's own head proportions, so its
 * sockets sit somewhere else. Read them off the surface we actually render.
 */
export interface EyeAperture {
  side: -1 | 1;
  /** Centre of the eyeball, already seated behind the lid opening. */
  centre: Vec3;
  radius: number;
  /** How flat the ball is along the gaze axis. */
  squash: number;
  halfWidth: number;
  halfHeight: number;
}

/**
 * The lid opening, measured on the surface we actually render.
 *
 * The base mesh has no eye holes: its face is continuous skin, and the maximum
 * Z of the eye band is the brow, not the socket. A ball placed against that
 * sample hangs in front of the face, which is exactly why the eyes read as
 * beads stuck on a mask. So the opening is cut out of the body here and the
 * ball seated behind it, and the ball is flattened along the gaze axis so it
 * fills the opening flush instead of bulging out of it.
 */
/**
 * How much the head is narrowed laterally, crown to chin.
 *
 * The eye is sized from head *height*, which this does not change, so the ball
 * and the lid opening have to be narrowed by the same factor or the whites
 * spill out of a face that has become 8% narrower.
 */
export const HEAD_LATERAL = 0.92;

export function eyeApertures(pos: Float32Array | number[], L: Landmarks): EyeAperture[] {
  const n = Math.floor(pos.length / 3);
  let crownY = -Infinity;
  for (let i = 0; i < n; i++) crownY = Math.max(crownY, pos[i * 3 + 1]);
  const headH = L.headHeight;
  const chinY = crownY - headH;
  const eyeY = chinY + headH * 0.47;
  const band = headH * 0.1;
  let minX = Infinity, maxX = -Infinity;
  for (let i = 0; i < n; i++) {
    if (Math.abs(pos[i * 3 + 1] - eyeY) > band) continue;
    minX = Math.min(minX, pos[i * 3]);
    maxX = Math.max(maxX, pos[i * 3]);
  }
  const width = Number.isFinite(minX) ? maxX - minX : headH * 0.62;
  // Measured off the asset's own eye shells, which ship as separate 72-vertex
  // balls in the same file: centres at 0.171 of the head width, 14.5 mm radius.
  const eyeX = width * 0.171;
  // Anatomical sizes, not derived from the head: a 24 mm eyeball with an 11.7 mm
  // iris, behind an opening 23.6 mm wide by 10.4 mm tall. The ball is what the
  // rest is judged against, so it is fixed and scaled only by head size.
  const headScaleRel = headH / (1.75 / 7.45);
  const radius = 0.012 * headScaleRel;
  // The opening is matched to the ball rather than the ball to the opening: the
  // seating below solves for the ball's cross-section at the skin, which only
  // has an answer while the opening is narrower than the ball.
  // The opening sits inside the ball's silhouette, not on it. At 0.98 of the
  // radius the corners of the eye fall where the sphere has already turned
  // away, so the sclera reads as white crescents around a small iris however
  // large the iris is drawn. 0.85 keeps the visible surface facing the camera.
  const halfWidth = radius * 0.85;
  const halfHeight = 0.0046 * headScaleRel;
  const squash = 0.72;
  return ([-1, 1] as const).map((side) => {
    const zs: number[] = [];
    for (let i = 0; i < n; i++) {
      const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
      if (Math.hypot(Math.abs(x) - eyeX, y - eyeY) > radius * 1.5) continue;
      if (z < 0.02) continue;
      zs.push(z);
    }
    zs.sort((a, b) => a - b);
    const surfaceZ = zs.length ? zs[Math.floor(zs.length * 0.5)] : headH * 0.14;
    // Seated so the ball's cross-section at the skin exactly fills the
    // opening. Pulling it further back shrank the iris to a dark dot inside a
    // white almond; pushing it forward stands the eye proud of the lid.
    const depth = Math.sqrt(Math.max(1e-6, radius * radius - halfWidth * halfWidth));
    return {
      side,
      centre: [side * eyeX, eyeY, surfaceZ - depth + 0.0005] as Vec3,
      radius,
      squash,
      halfWidth,
      halfHeight,
    };
  });
}

/** True when a point falls inside a lid opening, looking at the face head on. */
export function insideAperture(x: number, y: number, z: number, ap: EyeAperture): boolean {
  if (z < ap.centre[2] + 0.002) return false;
  const dx = Math.abs(x) - Math.abs(ap.centre[0]);
  const dy = y - ap.centre[1];
  return (dx * dx) / (ap.halfWidth * ap.halfWidth) + (dy * dy) / (ap.halfHeight * ap.halfHeight) <= 1;
}

/**
 * A plain base layer: the body's own surface pushed out along its normals and
 * cut at the neck.
 *
 * It is not a designed garment. It exists so the figure is never undressed:
 * a thin neutral shell that follows the body exactly, with no seams, no
 * silhouette and nothing to get wrong. The real clothing is a separate problem
 * and is not solved by this.
 */
/**
 * Cuts a surface along a line and splits the triangles the line crosses.
 *
 * Dropping whole triangles leaves a sawtooth edge whose teeth are as big as the
 * triangles, which at this density is centimetres. That is fine on a hidden
 * seam and wrong on a neckline or a hairline, where the edge is the thing you
 * see. Here the crossing triangles are split at the exact crossing points, so
 * the boundary is the line itself, not a staircase approximation of it.
 *
 * `valueAt` returns positive inside. Returns the clipped geometry and the
 * boundary edges (pairs of vertex indices) so the caller can hem them.
 */
export function clipToSurface(
  geom: THREE.BufferGeometry,
  valueAt: (x: number, y: number, z: number) => number,
  vertexValues?: Float32Array,
): { geometry: THREE.BufferGeometry; boundary: [number, number][]; source: number[] } {
  const pos = geom.getAttribute('position') as THREE.BufferAttribute;
  const nrm = geom.getAttribute('normal') as THREE.BufferAttribute | undefined;
  const uv = geom.getAttribute('uv') as THREE.BufferAttribute | undefined;
  const idx = geom.getIndex();
  const out = new THREE.BufferGeometry();
  if (!idx) return { geometry: out, boundary: [], source: [] };

  const outPos: number[] = [];
  const outNrm: number[] = [];
  const outUv: number[] = [];
  // Which original vertex each output vertex came from, so callers can carry
  // skin weights across the cut instead of re-deriving them.
  const source: number[] = [];
  const map = new Map<number, number>();
  const copy = (i: number): number => {
    const seen = map.get(i);
    if (seen !== undefined) return seen;
    const n = outPos.length / 3;
    outPos.push(pos.getX(i), pos.getY(i), pos.getZ(i));
    if (nrm) outNrm.push(nrm.getX(i), nrm.getY(i), nrm.getZ(i));
    if (uv) outUv.push(uv.getX(i), uv.getY(i));
    source.push(i);
    map.set(i, n);
    return n;
  };
  // A crossing point on an edge is shared by both triangles that use that edge.
  const edgePoint = new Map<string, number>();
  const isSplitVertex = new Set<number>();
  const split = (i: number, j: number, ti: number, tj: number): number => {
    const key = i < j ? `${i}_${j}` : `${j}_${i}`;
    const seen = edgePoint.get(key);
    if (seen !== undefined) return seen;
    const t = ti / (ti - tj);
    const n = outPos.length / 3;
    outPos.push(
      pos.getX(i) + (pos.getX(j) - pos.getX(i)) * t,
      pos.getY(i) + (pos.getY(j) - pos.getY(i)) * t,
      pos.getZ(i) + (pos.getZ(j) - pos.getZ(i)) * t,
    );
    if (nrm) {
      const nx = nrm.getX(i) + (nrm.getX(j) - nrm.getX(i)) * t;
      const ny = nrm.getY(i) + (nrm.getY(j) - nrm.getY(i)) * t;
      const nz = nrm.getZ(i) + (nrm.getZ(j) - nrm.getZ(i)) * t;
      const len = Math.hypot(nx, ny, nz) || 1;
      outNrm.push(nx / len, ny / len, nz / len);
    }
    if (uv) {
      outUv.push(uv.getX(i) + (uv.getX(j) - uv.getX(i)) * t, uv.getY(i) + (uv.getY(j) - uv.getY(i)) * t);
    }
    source.push(ti >= tj ? i : j);
    edgePoint.set(key, n);
    isSplitVertex.add(n);
    return n;
  };

  const boundary: [number, number][] = [];
  const tri: number[] = [];
  for (let t = 0; t < idx.count; t += 3) {
    const a = idx.getX(t), b = idx.getX(t + 1), c = idx.getX(t + 2);
    const va = vertexValues ? vertexValues[a] : valueAt(pos.getX(a), pos.getY(a), pos.getZ(a));
    const vb = vertexValues ? vertexValues[b] : valueAt(pos.getX(b), pos.getY(b), pos.getZ(b));
    const vc = vertexValues ? vertexValues[c] : valueAt(pos.getX(c), pos.getY(c), pos.getZ(c));
    const inA = va >= 0, inB = vb >= 0, inC = vc >= 0;
    if (inA && inB && inC) {
      tri.push(copy(a), copy(b), copy(c));
      continue;
    }
    if (!inA && !inB && !inC) continue;
    // One or two vertices inside: walk the triangle and rebuild the inside part.
    const verts = [[a, va], [b, vb], [c, vc]] as [number, number][];
    const poly: number[] = [];
    for (let k = 0; k < 3; k++) {
      const [i, vi] = verts[k];
      const [j, vj] = verts[(k + 1) % 3];
      if (vi >= 0) poly.push(copy(i));
      if ((vi >= 0) !== (vj >= 0)) poly.push(split(i, j, vi, vj));
    }
    if (poly.length < 3) continue;
    for (let k = 1; k + 1 < poly.length; k++) tri.push(poly[0], poly[k], poly[k + 1]);
    // The edge between the two split points (or a split and an inside vertex)
    // is a boundary of the clipped surface.
    for (let k = 0; k < poly.length; k++) {
      const i = poly[k], j = poly[(k + 1) % poly.length];
      // A boundary edge joins two points that lie on the cut line. Copied
      // originals also get new indices, so testing the index range is not
      // enough: without this the whole surface is reported as boundary and the
      // hem is laid over the body everywhere.
      if (isSplitVertex.has(i) && isSplitVertex.has(j)) boundary.push([i, j]);
    }
  }

  out.setAttribute('position', new THREE.Float32BufferAttribute(outPos, 3));
  if (outNrm.length) out.setAttribute('normal', new THREE.Float32BufferAttribute(outNrm, 3));
  if (outUv.length) out.setAttribute('uv', new THREE.Float32BufferAttribute(outUv, 2));
  out.setIndex(tri);
  return { geometry: out, boundary, source };
}

export function baseLayerGeometry(body: THREE.BufferGeometry, L: Landmarks, thickness = 0.004): THREE.BufferGeometry {
  const src = body.getAttribute('position') as THREE.BufferAttribute;
  const nrm = body.getAttribute('normal') as THREE.BufferAttribute;
  const uv = body.getAttribute('uv') as THREE.BufferAttribute | undefined;
  const idx = body.getIndex();
  if (!idx || !nrm) return new THREE.BufferGeometry();

  // The shell: the body surface pushed out along its normals.
  const n = src.count;
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    pos[i * 3] = src.getX(i) + nrm.getX(i) * thickness;
    pos[i * 3 + 1] = src.getY(i) + nrm.getY(i) * thickness;
    pos[i * 3 + 2] = src.getZ(i) + nrm.getZ(i) * thickness;
  }
  const shell = new THREE.BufferGeometry();
  shell.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  shell.setAttribute('normal', nrm.clone());
  if (uv) shell.setAttribute('uv', uv.clone());
  shell.setIndex(idx.clone());

  // The cut, along a line rather than along triangle edges.
  //
  // A horizontal plane through a body is not a smooth line: the chest undulates
  // by a few millimetres over a few centimetres, so the intersection zigzags at
  // exactly the triangle size however the triangles are split. Smoothing the
  // height field across the surface first turns the cut into the gentle curve a
  // neckline should be.
  const yTop = L.shoulderY + 0.015;
  const values = new Float32Array(n);
  for (let i = 0; i < n; i++) values[i] = src.getY(i);
  const adjacency: number[][] = Array.from({ length: n }, () => []);
  for (let t = 0; t < idx.count; t += 3) {
    const a = idx.getX(t), b = idx.getX(t + 1), c = idx.getX(t + 2);
    adjacency[a].push(b, c); adjacency[b].push(a, c); adjacency[c].push(a, b);
  }
  for (let pass = 0; pass < 6; pass++) {
    const next = new Float32Array(values);
    for (let i = 0; i < n; i++) {
      const nb = adjacency[i];
      if (!nb.length) continue;
      let sum = values[i];
      for (const j of nb) sum += values[j];
      next[i] = sum / (nb.length + 1);
    }
    values.set(next);
  }
  for (let i = 0; i < n; i++) values[i] = yTop - values[i];
  const { geometry, boundary, source } = clipToSurface(shell, () => 0, values);

  // The hem: every boundary vertex is joined back to the surface it came from,
  // which closes the shell onto the skin and turns the cut line into an edge.
  const outPos = geometry.getAttribute('position') as THREE.BufferAttribute;
  const outNrm = geometry.getAttribute('normal') as THREE.BufferAttribute;
  const outUv = geometry.getAttribute('uv') as THREE.BufferAttribute | undefined;

  // Smooth the cut line itself. The clip puts the boundary exactly on the
  // crossing line, but that line is a height field sampled on a coarse mesh, so
  // it inherits the mesh's own undulation: steps about one triangle wide. The
  // boundary vertices are a closed loop, so smoothing along the loop turns the
  // edge into the curve a neckline should be without moving it off the surface.
  {
    const neighbours = new Map<number, number[]>();
    for (const [i, j] of boundary) {
      if (!neighbours.has(i)) neighbours.set(i, []);
      if (!neighbours.has(j)) neighbours.set(j, []);
      neighbours.get(i)!.push(j);
      neighbours.get(j)!.push(i);
    }
    const ys = new Map<number, number>();
    for (const i of neighbours.keys()) ys.set(i, outPos.getY(i));
    for (let pass = 0; pass < 40; pass++) {
      const next = new Map<number, number>();
      for (const [i, nb] of neighbours) {
        if (!nb.length) { next.set(i, ys.get(i)!); continue; }
        let sum = ys.get(i)!;
        for (const j of nb) sum += ys.get(j)!;
        next.set(i, sum / (nb.length + 1));
      }
      for (const [i, v] of next) ys.set(i, v);
    }
    for (const [i, y] of ys) outPos.setY(i, y);
  }

  const positions: number[] = Array.from(outPos.array as Float32Array);
  const normals: number[] = Array.from(outNrm.array as Float32Array);
  const uvs: number[] = outUv ? Array.from(outUv.array as Float32Array) : [];
  const rim = new Map<number, number>();
  const rimSource: number[] = [];
  const rimOf = (i: number): number => {
    const seen = rim.get(i);
    if (seen !== undefined) return seen;
    const k = positions.length / 3;
    positions.push(
      outPos.getX(i) - outNrm.getX(i) * thickness,
      outPos.getY(i) - outNrm.getY(i) * thickness,
      outPos.getZ(i) - outNrm.getZ(i) * thickness,
    );
    normals.push(outNrm.getX(i), outNrm.getY(i), outNrm.getZ(i));
    if (outUv) uvs.push(outUv.getX(i), outUv.getY(i));
    rimSource.push(source[i]);
    rim.set(i, k);
    return k;
  };
  const tris: number[] = Array.from(geometry.getIndex()!.array as ArrayLike<number>);
  for (const [i, j] of boundary) {
    const ri = rimOf(i), rj = rimOf(j);
    tris.push(i, ri, rj, i, rj, j);
  }

  // The collar band. A cut edge on a single-sided shell reads as torn paper
  // however smooth the line is, because it has no thickness and the surface has
  // no inside. So the edge is covered rather than polished: a tube of real
  // geometry is swept along the cut loop and the boundary sits inside it.
  const loopAdj = new Map<number, number[]>();
  for (const [i, j] of boundary) {
    if (!loopAdj.has(i)) loopAdj.set(i, []);
    if (!loopAdj.has(j)) loopAdj.set(j, []);
    loopAdj.get(i)!.push(j);
    loopAdj.get(j)!.push(i);
  }
  const loops: number[][] = [];
  const walked = new Set<number>();
  for (const start of loopAdj.keys()) {
    if (walked.has(start)) continue;
    const loop: number[] = [start];
    walked.add(start);
    let prev = -1;
    let cur = start;
    for (;;) {
      const nb = loopAdj.get(cur)!.filter((k) => k !== prev);
      const nxt = nb.find((k) => !walked.has(k));
      if (nxt === undefined) break;
      loop.push(nxt);
      walked.add(nxt);
      prev = cur;
      cur = nxt;
    }
    if (loop.length >= 12) loops.push(loop);
  }
  const bandSource: number[] = [];
  // A rib: a strip with thickness that sits over the cut, 3 mm proud of it and
  // 18 mm down onto the chest, so the boundary is inside the band rather than
  // being the silhouette. Rails are top/bottom x outer/inner.
  const bandOut = 0.003;
  const bandIn = -0.001;
  const bandUp = 0.003;
  const bandDown = 0.018;
  const pushVert = (v: THREE.Vector3, nx: number, ny: number, nz: number, u: number, w: number, srcIdx: number) => {
    positions.push(v.x, v.y, v.z);
    normals.push(nx, ny, nz);
    if (uvs.length) uvs.push(u, w);
    bandSource.push(srcIdx);
    return positions.length / 3 - 1;
  };
  for (const loop of loops) {
    const rail: number[][] = [[], [], [], []]; // 0 outer-top, 1 outer-bottom, 2 inner-top, 3 inner-bottom
    for (let k = 0; k < loop.length; k++) {
      const i = loop[k];
      const iPrev = loop[(k - 1 + loop.length) % loop.length];
      const iNext = loop[(k + 1) % loop.length];
      const p = new THREE.Vector3(outPos.getX(i), outPos.getY(i), outPos.getZ(i));
      const pPrev = new THREE.Vector3(outPos.getX(iPrev), outPos.getY(iPrev), outPos.getZ(iPrev));
      const pNext = new THREE.Vector3(outPos.getX(iNext), outPos.getY(iNext), outPos.getZ(iNext));
      const tangent = new THREE.Vector3().subVectors(pNext, pPrev).normalize();
      const nv = new THREE.Vector3(outNrm.getX(i), outNrm.getY(i), outNrm.getZ(i)).normalize();
      const up = new THREE.Vector3().crossVectors(nv, tangent).normalize();
      if (up.y < 0) up.negate();
      const srcIdx = source[i] ?? 0;
      const u = k / loop.length;
      rail[0].push(pushVert(p.clone().addScaledVector(up, bandUp).addScaledVector(nv, bandOut), nv.x, nv.y, nv.z, u, 1, srcIdx));
      rail[1].push(pushVert(p.clone().addScaledVector(up, -bandDown).addScaledVector(nv, bandOut), nv.x, nv.y, nv.z, u, 0, srcIdx));
      rail[2].push(pushVert(p.clone().addScaledVector(up, bandUp).addScaledVector(nv, bandIn), -nv.x, -nv.y, -nv.z, u, 1, srcIdx));
      rail[3].push(pushVert(p.clone().addScaledVector(up, -bandDown).addScaledVector(nv, bandIn), -nv.x, -nv.y, -nv.z, u, 0, srcIdx));
    }
    const quad = (a: number, b: number, c: number, d: number) => {
      tris.push(a, b, c, a, c, d);
      tris.push(a, c, b, a, d, c);
    };
    for (let k = 0; k < loop.length; k++) {
      const k1 = (k + 1) % loop.length;
      quad(rail[0][k], rail[0][k1], rail[1][k1], rail[1][k]);       // outer face
      quad(rail[2][k], rail[2][k1], rail[3][k1], rail[3][k]);       // inner face
      quad(rail[0][k], rail[0][k1], rail[2][k1], rail[2][k]);       // top rim
      quad(rail[1][k], rail[1][k1], rail[3][k1], rail[3][k]);       // bottom rim
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  if (uvs.length) g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(tris);
  // The base layer is the body's own surface, so it must deform with the same
  // weights the body does. Without this it is skinned by distance instead, drifts
  // against the body and sinks inside it, and the skin shows through in patches.
  const bodySource = body.userData.sourceVertex as Int32Array | undefined;
  if (bodySource) {
    const src = new Int32Array(source.length + rimSource.length + bandSource.length);
    for (let i = 0; i < source.length; i++) src[i] = bodySource[source[i]] ?? 0;
    for (let i = 0; i < rimSource.length; i++) src[source.length + i] = bodySource[rimSource[i]] ?? 0;
    for (let i = 0; i < bandSource.length; i++) src[source.length + rimSource.length + i] = bodySource[bandSource[i]] ?? 0;
    g.userData.sourceVertex = src;
  }
  return g;
}

export function buildCc0BodyGeometry(parsed: ParsedObj, L: Landmarks): THREE.BufferGeometry {
  const base = normaliseBase(parsed, L.height);
  const pos = base.positions;
  const idx = base.indices;
  // The asset ships helper shells alongside the body (hair planes, lashes, eye
  // and teeth parts). Keep only the largest connected surface: that is the body.
  const n = pos.length / 3;
  // Vertices are split per texture coordinate, so connectivity has to be judged
  // on position, not on index: weld identical positions first.
  const parent = new Int32Array(n);
  for (let i = 0; i < n; i++) parent[i] = i;
  const find = (i: number): number => {
    while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; }
    return i;
  };
  const weld = new Map<string, number>();
  const weldId = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const key = `${Math.round(pos[i * 3] * 1e5)}|${Math.round(pos[i * 3 + 1] * 1e5)}|${Math.round(pos[i * 3 + 2] * 1e5)}`;
    const seen = weld.get(key);
    if (seen === undefined) { weld.set(key, i); weldId[i] = i; } else { weldId[i] = seen; }
  }
  for (let t = 0; t < idx.length; t += 3) {
    const a = find(weldId[idx[t]]), b = find(weldId[idx[t + 1]]), c = find(weldId[idx[t + 2]]);
    if (a !== b) parent[b] = a;
    const a2 = find(weldId[idx[t]]), c2 = find(weldId[idx[t + 2]]);
    if (a2 !== c2) parent[c2] = a2;
  }
  const sizes = new Map<number, number>();
  for (let i = 0; i < n; i++) {
    const r = find(weldId[i]);
    sizes.set(r, (sizes.get(r) ?? 0) + 1);
  }
  let biggest = -1, biggestSize = 0;
  for (const [root, size] of sizes) if (size > biggestSize) { biggest = root; biggestSize = size; }
  const kept: number[] = [];
  const keptUv: number[] = [];
  const keptSource: number[] = [];
  const remap = new Int32Array(n).fill(-1);
  const srcUv = base.uvs;
  for (let i = 0; i < n; i++) {
    if (find(weldId[i]) !== biggest) continue;
    remap[i] = kept.length / 3;
    kept.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
    keptUv.push(srcUv[i * 2] ?? 0, srcUv[i * 2 + 1] ?? 0);
    keptSource.push(base.sourceVertex[i] ?? i);
  }
  // Re-seat and re-scale on the surface we actually keep.
  //
  // normaliseBase scales the whole file, and the file carries helper shells
  // below the soles, so once those are dropped the body sits above the floor
  // and is short of the requested stature. Both are fixed here, on the kept
  // vertices, before anything measures them.
  {
    let minY = Infinity, maxY = -Infinity;
    for (let i = 1; i < kept.length; i += 3) {
      if (kept[i] < minY) minY = kept[i];
      if (kept[i] > maxY) maxY = kept[i];
    }
    const k = (maxY - minY) > 1e-6 ? L.height / (maxY - minY) : 1;
    for (let i = 0; i < kept.length; i += 3) {
      kept[i] *= k;
      kept[i + 1] = (kept[i + 1] - minY) * k;
      kept[i + 2] *= k;
    }
  }

  // Width of the head at eye level, before the warp: the cheek bump below is
  // sized off it so it follows head size.
  let headWidthAtEye = 0;
  {
    const eyeY0 = L.chinY + L.headHeight * 0.47;
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < kept.length; i += 3) {
      if (Math.abs(kept[i + 1] - eyeY0) > L.headHeight * 0.06) continue;
      if (kept[i] < lo) lo = kept[i];
      if (kept[i] > hi) hi = kept[i];
    }
    headWidthAtEye = Number.isFinite(lo) ? hi - lo : L.headHeight * 0.62;
  }

  // Narrow the upper body to the reference proportions.
  //
  // The base mesh is broader than the reference figure: at 1750 mm it measures
  // 181 mm across the skull and 552 mm across the shoulder section, against
  // 166.6 mm for head breadth in docs/humanoit-spec.md. A uniform head scale
  // would take the head height with it, so the correction is lateral only and
  // varies with height. Each factor is a measured target over a measured
  // current value, and `scripts/measure.mjs` is how both were taken.
  //
  // Provisional: the harness and the reference mesh are measured with the same
  // landmark definitions, so these factors get re-derived from that comparison
  // rather than from the panel numbers, whose definitions differ.
  {
    const chin = L.chinY;
    const hh = L.headHeight;
    const crown = L.crownY;
    const shoulder = L.shoulderY;
    // Head-height fractions above the chin, so the shape is described where it
    // is seen: crown, brow, temple, cheekbone, jaw. A real head narrows at the
    // cranium and at the cheekbones and keeps its temporal width, so the temple
    // knot is the widest of the three; the neck is not narrowed at all.
    // Head knots left at the values that render correctly. Scaling all six by
    // 0.87 did hit the reference's ratios (skull 0.0818 against 0.0805, cheek
    // 0.0749 exactly) and wrecked the shape in the render: pinched cranium,
    // bulging jaw, a mask rather than a head. A lateral scale per height band
    // cannot take 15 percent off a skull without collapsing the form, so the
    // head correction needs a shape-preserving method, not a bigger factor.
    const knots: [number, number][] = [
      [crown, 1.14],
      [chin + hh * 0.72, 1.07],
      [chin + hh * 0.60, 1.0],
      [chin + hh * 0.48, 0.82],
      [chin + hh * 0.26, 0.92],
      [chin, 0.95],
      [chin - hh * 0.06, 1.0],
      [shoulder, 0.93],
      [shoulder - 0.20, 1.0],
    ];
    const factorAt = (y: number): number => {
      if (y >= knots[0][0]) return knots[0][1];
      for (let i = 0; i + 1 < knots.length; i++) {
        const [y0, f0] = knots[i];
        const [y1, f1] = knots[i + 1];
        if (y <= y0 && y >= y1) {
          const t = (y0 - y) / Math.max(1e-6, y0 - y1);
          const s = t * t * (3 - 2 * t);
          return f0 + (f1 - f0) * s;
        }
      }
      return knots[knots.length - 1][1];
    };
    // Waist. The reference's minimum waist breadth is 227.98 mm on 1654.4 mm,
    // 0.1378 of stature; we measured 0.1446, 4.7 percent wide. This is a local
    // band around the waist only, so the chest and shoulder, which are already
    // within a percent, are left alone.
    const waistY = chin - hh * 1.55;
    const waistSigma = hh * 0.55;
    const waistBand = (y: number): number => {
      const t = (y - waistY) / waistSigma;
      return Math.exp(-t * t);
    };
    for (let i = 0; i < kept.length; i += 3) {
      kept[i] *= factorAt(kept[i + 1]) * (1 - 0.047 * waistBand(kept[i + 1]));
    }

    // Cheek volume. Taking the width out of the cheekbone leaves the face
    // hollow unless the soft tissue under it is put back: the mass in front of
    // the masseter and under the zygomatic arch is what makes a cheek read as
    // full, and it is depth, not width. A smooth bump, a couple of millimetres
    // forward and a little outward, centred below the cheekbone.
    const headHalf = headWidthAtEye / 2;
    const cheekY = chin + hh * 0.33;
    const ySigma = hh * 0.12;
    const xSigma = headHalf * 0.34;
    for (let i = 0; i < kept.length; i += 3) {
      const x = kept[i], y = kept[i + 1], z = kept[i + 2];
      if (z < L.headCentre[2] - headHalf * 0.15) continue;
      const dy = (y - cheekY) / ySigma;
      const dx = (Math.abs(x) - headHalf * 0.62) / xSigma;
      const w = Math.exp(-(dy * dy) - (dx * dx));
      if (w < 0.02) continue;
      kept[i + 2] += 0.0032 * w;
      kept[i] += Math.sign(x) * 0.0012 * w;
    }
  }

  const apertures = eyeApertures(new Float32Array(kept), L);
  const nearEye = (i: number): boolean => {
    const x = kept[i * 3], y = kept[i * 3 + 1];
    return apertures.some((ap) => Math.hypot(Math.abs(x) - Math.abs(ap.centre[0]), y - ap.centre[1]) < ap.radius * 2.8);
  };
  // The opening is cut through triangles about 5 mm across, which leaves a
  // zigzag for a lid edge. Subdivide only the triangles around the eyes: the
  // boundary halves in size for a fraction of the cost of refining the body.
  const mids = new Map<string, number>();
  const midpoint = (a: number, b: number): number => {
    const key = a < b ? `${a}_${b}` : `${b}_${a}`;
    const hit = mids.get(key);
    if (hit !== undefined) return hit;
    const next = kept.length / 3;
    for (let k = 0; k < 3; k++) kept.push((kept[a * 3 + k] + kept[b * 3 + k]) / 2);
    keptUv.push((keptUv[a * 2] + keptUv[b * 2]) / 2, (keptUv[a * 2 + 1] + keptUv[b * 2 + 1]) / 2);
    keptSource.push(keptSource[a]);
    mids.set(key, next);
    return next;
  };
  const raw: number[] = [];
  for (let t = 0; t < idx.length; t += 3) {
    const a = remap[idx[t]], b = remap[idx[t + 1]], c = remap[idx[t + 2]];
    if (a < 0 || b < 0 || c < 0) continue;
    if (!nearEye(a) && !nearEye(b) && !nearEye(c)) {
      raw.push(a, b, c);
      continue;
    }
    const ab = midpoint(a, b), bc = midpoint(b, c), ca = midpoint(c, a);
    raw.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
  }
  const keptF = new Float32Array(kept);
  const tris: number[] = [];
  for (let t = 0; t < raw.length; t += 3) {
    const a = raw[t], b = raw[t + 1], c = raw[t + 2];
    const cx = (keptF[a * 3] + keptF[b * 3] + keptF[c * 3]) / 3;
    const cy = (keptF[a * 3 + 1] + keptF[b * 3 + 1] + keptF[c * 3 + 1]) / 3;
    const cz = (keptF[a * 3 + 2] + keptF[b * 3 + 2] + keptF[c * 3 + 2]) / 3;
    if (apertures.some((ap) => insideAperture(cx, cy, cz, ap))) continue;
    tris.push(a, b, c);
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(keptF, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(keptUv), 2));
  geom.userData.sourceVertex = new Int32Array(keptSource);
  geom.setIndex(new THREE.BufferAttribute(new Uint32Array(tris), 1));
  geom.computeVertexNormals();
  return geom;
}

export function buildCc0Head(parsed: ParsedObj, L: Landmarks): Cc0Head {
  const base = normaliseBase(parsed, L.height);
  const p = base.positions;
  const idx = base.indices;

  // Cut at the base's own neck rather than our landmark: the two proportions
  // differ, and cutting on ours leaves only a sliver of chin. The neck overlap
  // in the body mesh hides the open edge.
  const cut = L.height * 0.855;
  const keep = new Uint8Array(base.vertexCount);
  for (let i = 0; i < base.vertexCount; i++) keep[i] = p[i * 3 + 1] >= cut ? 1 : 0;

  const remap = new Int32Array(base.vertexCount).fill(-1);
  const verts: number[] = [];
  for (let i = 0; i < base.vertexCount; i++) {
    if (!keep[i]) continue;
    remap[i] = verts.length / 3;
    verts.push(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
  }
  const tris: number[] = [];
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    if (remap[a] < 0 || remap[b] < 0 || remap[c] < 0) continue;
    tris.push(remap[a], remap[b], remap[c]);
  }

  // Fit: scale to our head height, centre on x, seat the chin.
  let minY = Infinity, maxY = -Infinity, minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < verts.length; i += 3) {
    minY = Math.min(minY, verts[i + 1]); maxY = Math.max(maxY, verts[i + 1]);
    minX = Math.min(minX, verts[i]); maxX = Math.max(maxX, verts[i]);
    minZ = Math.min(minZ, verts[i + 2]); maxZ = Math.max(maxZ, verts[i + 2]);
  }
  const sourceHeight = maxY - minY;
  const sourceWidth = maxX - minX;
  // Fit on width rather than height: the base's skull is wider than our
  // procedural one, and fitting height alone made it read as an oversized head.
  const scale = Math.min((L.headHeight * 0.98) / sourceHeight, (L.headHeight * 0.615) / sourceWidth);
  const centreX = (minX + maxX) / 2;
  const centreZ = (minZ + maxZ) / 2;
  const targetZ = L.headCentre[2];
  const chin = L.chinY;
  for (let i = 0; i < verts.length; i += 3) {
    verts[i] = (verts[i] - centreX) * scale;
    verts[i + 1] = (verts[i + 1] - minY) * scale + chin;
    verts[i + 2] = (verts[i + 2] - centreZ) * scale + targetZ;
  }

  // Keep only the largest connected surface: the base ships small detached
  // pieces (eye and lash shells) that read as blocks stuck to the cheeks.
  const parent = new Int32Array(verts.length / 3).map((_, i) => i);
  const find = (i: number): number => {
    while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; }
    return i;
  };
  const union = (a: number, b: number) => {
    const ra = find(a), rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };
  for (let t = 0; t < tris.length; t += 3) {
    union(tris[t], tris[t + 1]);
    union(tris[t + 1], tris[t + 2]);
  }
  const counts = new Map<number, number>();
  for (let i = 0; i < verts.length / 3; i++) {
    const r = find(i);
    counts.set(r, (counts.get(r) ?? 0) + 1);
  }
  let biggest = -1, biggestCount = 0;
  for (const [root, count] of counts) {
    if (count > biggestCount) { biggest = root; biggestCount = count; }
  }
  const keptTris: number[] = [];
  for (let t = 0; t < tris.length; t += 3) {
    if (find(tris[t]) === biggest) keptTris.push(tris[t], tris[t + 1], tris[t + 2]);
  }
  tris.length = 0;
  tris.push(...keptTris);

  let geometry: THREE.BufferGeometry = new THREE.BufferGeometry();
  const positions = new Float32Array(verts);
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(tris), 1));
  // Weld duplicated OBJ vertices so the head shades smooth rather than faceted.
  geometry = mergeVertices(geometry, 1e-4);
  geometry = loopSubdivide(geometry, 3);
  geometry = mergeVertices(geometry, 1e-5);
  geometry.computeVertexNormals();

  const welded = geometry.getAttribute('position') as THREE.BufferAttribute;
  let nMinY = Infinity, nMaxY = -Infinity;
  for (let i = 1; i < welded.count * 3; i += 3) {
    nMinY = Math.min(nMinY, welded.array[i] as number);
    nMaxY = Math.max(nMaxY, welded.array[i] as number);
  }
  // Eye anchors from the fitted head itself: the sockets are not where our
  // procedural landmarks put them once the base is rescaled.
  const fitPos = geometry.getAttribute('position') as THREE.BufferAttribute;
  let fMinX = Infinity, fMaxX = -Infinity, fMinY2 = Infinity, fMaxY2 = -Infinity;
  for (let i = 0; i < fitPos.count; i++) {
    fMinX = Math.min(fMinX, fitPos.getX(i)); fMaxX = Math.max(fMaxX, fitPos.getX(i));
    fMinY2 = Math.min(fMinY2, fitPos.getY(i)); fMaxY2 = Math.max(fMaxY2, fitPos.getY(i));
  }
  const headH = fMaxY2 - fMinY2;
  const eyeY = fMinY2 + headH * 0.47;
  const eyeX = (fMaxX - fMinX) * 0.21;
  // Front surface at eye height, taken from the vertices near that band.
  let frontZ = -Infinity;
  for (let i = 0; i < fitPos.count; i++) {
    if (Math.abs(fitPos.getY(i) - eyeY) < headH * 0.06 && Math.abs(Math.abs(fitPos.getX(i)) - eyeX) < headH * 0.08) {
      frontZ = Math.max(frontZ, fitPos.getZ(i));
    }
  }
  if (!Number.isFinite(frontZ)) frontZ = targetZ + headH * 0.2;
  const eyeRadius = headH * 0.0435;
  const eyes = ([-1, 1] as const).map((side) => ({
    centre: [side * eyeX, eyeY, frontZ - eyeRadius * 0.95] as Vec3,
    radius: eyeRadius,
    side,
  }));

  return {
    geometry,
    bounds: { min: [-0.12, nMinY, targetZ - 0.14], max: [0.12, nMaxY, targetZ + 0.14] },
    eyes,
  };
}


/**
 * Loop subdivision. The MakeHuman head is only ~2,400 vertices once cut, which
 * reads as faceted at half a metre; two rounds of Loop smoothing gives a skull
 * that shades like skin instead of like a low-poly prop.
 */
function loopSubdivide(geometry: THREE.BufferGeometry, iterations: number): THREE.BufferGeometry {
  let pos = Array.from(geometry.getAttribute('position').array as Float32Array);
  let idx = Array.from(geometry.getIndex()!.array as ArrayLike<number>);

  for (let it = 0; it < iterations; it++) {
    const vCount = pos.length / 3;
    const edgeMap = new Map<string, number>();
    const edgeVerts: number[] = [];
    const newPos: number[] = pos.slice();
    const faces: number[] = [];
    const edgeOf = (a: number, b: number): number => {
      const key = a < b ? `${a}_${b}` : `${b}_${a}`;
      let id = edgeMap.get(key);
      if (id === undefined) {
        id = vCount + edgeVerts.length / 3;
        edgeMap.set(key, id);
        edgeVerts.push((pos[a * 3] + pos[b * 3]) / 2, (pos[a * 3 + 1] + pos[b * 3 + 1]) / 2, (pos[a * 3 + 2] + pos[b * 3 + 2]) / 2);
      }
      return id;
    };
    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t], b = idx[t + 1], c = idx[t + 2];
      const ab = edgeOf(a, b), bc = edgeOf(b, c), ca = edgeOf(c, a);
      // 1 -> 4 split: three corner triangles and the centre triangle.
      faces.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
    }
    pos = newPos.concat(edgeVerts);
    idx = faces;
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1));
  return g;
}


/**
 * A hair shell grown from the CC0 head itself: the skull surface pushed out
 * along its normals and cut to a hairline that runs high at the brow, drops
 * over the temples and sits low at the nape. It is a shell, not strands, and
 * the README says so, but it follows the real skull instead of a procedural one.
 */
export function buildCc0HairShell(
  head: Cc0Head,
  thickness: number,
): THREE.BufferGeometry | null {
  const src = head.geometry;
  const pos = src.getAttribute('position') as THREE.BufferAttribute;
  const nrm = src.getAttribute('normal') as THREE.BufferAttribute;
  const index = src.getIndex()!;

  let minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
  let maxAbsX = 0;
  for (let i = 0; i < pos.count; i++) {
    minY = Math.min(minY, pos.getY(i));
    maxY = Math.max(maxY, pos.getY(i));
    minZ = Math.min(minZ, pos.getZ(i));
    maxZ = Math.max(maxZ, pos.getZ(i));
    maxAbsX = Math.max(maxAbsX, Math.abs(pos.getX(i)));
  }
  const h = maxY - minY;
  const frontZ = maxZ;
  const backZ = minZ;

  const hairlineAt = makeHairline(minY, h, backZ, frontZ, maxAbsX);

  // Offset along the normal, tapered to a hair's width at the hairline, so the
  // rim meets the scalp instead of ending in a visible cut edge.
  const rim = h * 0.075;
  const verts = new Float32Array(pos.count * 3);
  const lift = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const d = (pos.getY(i) - hairlineAt(pos.getX(i), pos.getZ(i))) / rim;
    const w = Math.max(0, Math.min(1, d));
    const ease = w * w * (3 - 2 * w);
    lift[i] = thickness * (0.06 + 0.94 * ease);
    verts[i * 3] = pos.getX(i) + nrm.getX(i) * lift[i];
    verts[i * 3 + 1] = pos.getY(i) + nrm.getY(i) * lift[i];
    verts[i * 3 + 2] = pos.getZ(i) + nrm.getZ(i) * lift[i];
  }

  const tris: number[] = [];
  const idx = index.array as ArrayLike<number>;
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    const keep = [a, b, c].every((v) => pos.getY(v) >= hairlineAt(pos.getX(v), pos.getZ(v)));
    if (keep) tris.push(a, b, c);
  }
  if (tris.length < 30) return null;

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  geom.setIndex(new THREE.BufferAttribute(new Uint32Array(tris), 1));
  geom.computeVertexNormals();
  return geom;
}


/**
 * The hairline: low at the nape, rising toward the brow, and lifted again at the
 * temples so it curves instead of cutting straight across the forehead. Shared
 * by the shell and the strand cards so roots and shell meet at the same edge.
 */
function makeHairline(minY: number, h: number, backZ: number, frontZ: number, maxAbsX: number) {
  return (x: number, z: number): number => {
    const t = Math.max(0, Math.min(1, (z - backZ) / Math.max(1e-5, frontZ - backZ)));
    const lateral = Math.min(1, Math.abs(x) / Math.max(1e-5, maxAbsX));
    return minY + h * (0.30 + 0.50 * Math.pow(t, 1.7) + 0.07 * lateral * t * t);
  };
}

interface CardStyle {
  count: number;
  length: number;
  lift: number;
  width: number;
}

const CARD_STYLES: Record<string, CardStyle> = {
  buzz: { count: 6500, length: 0.012, lift: 0.002, width: 0.0026 },
  'short-crop': { count: 22000, length: 0.018, lift: 0.006, width: 0.0034 },
  'side-part': { count: 11000, length: 0.036, lift: 0.006, width: 0.0032 },
  coils: { count: 8000, length: 0.030, lift: 0.008, width: 0.0040 },
  long: { count: 9000, length: 0.062, lift: 0.006, width: 0.0034 },
};

/**
 * Strand cards rooted on the real skull: each card starts at a scalp vertex,
 * follows the surface tangent downward and outward, and lifts off as it falls.
 * With the shell underneath it reads as hair rather than a cap.
 */
export function buildCc0HairCards(
  head: Cc0Head,
  hairColor: string,
  styleId: string,
): { positions: Float32Array; normals: Float32Array; uvs: Float32Array; colors: Float32Array; indices: Uint32Array } | null {
  const style = CARD_STYLES[styleId] ?? CARD_STYLES['short-crop'];
  const src = head.geometry;
  const pos = src.getAttribute('position') as THREE.BufferAttribute;
  const nrm = src.getAttribute('normal') as THREE.BufferAttribute;

  let minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity, maxAbsX = 0;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
    if (Math.abs(x) > maxAbsX) maxAbsX = Math.abs(x);
  }
  const h = maxY - minY;
  const hairlineAt = makeHairline(minY, h, minZ, maxZ, maxAbsX);

  const roots: number[] = [];
  for (let i = 0; i < pos.count; i += 1) {
    if (pos.getY(i) >= hairlineAt(pos.getX(i), pos.getZ(i))) roots.push(i);
  }
  if (roots.length < 40) return null;

  let seed = 20240131;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  const base = new THREE.Color(hairColor);
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const SEGMENTS = 5;

  for (let c = 0; c < style.count; c++) {
    const vi = roots[Math.floor(rnd() * roots.length)];
    const px = pos.getX(vi), pz0 = pos.getZ(vi);
    // Nudge each root down the skull a little so the hairline edge breaks up
    // instead of cutting a straight line across the forehead.
    const py = pos.getY(vi) - Math.abs(rnd() - 0.5) * 0.012;
    const pz = pz0;
    let nx = nrm.getX(vi), ny = nrm.getY(vi), nz = nrm.getZ(vi);
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;

    // Fall direction: straight down, flattened onto the scalp's tangent plane.
    let dx = 0, dy = -1, dz = 0;
    const dn = dx * nx + dy * ny + dz * nz;
    dx -= nx * dn; dy -= ny * dn; dz -= nz * dn;
    // Front strands sweep away from the centre line; everything drifts back a little.
    dx += Math.sign(px) * 0.25 * Math.max(0, pz - 0) * 0;
    const lateral = (px >= 0 ? 1 : -1) * 0.30 * Math.min(1, Math.abs(px) / Math.max(1e-5, maxAbsX));
    dx += lateral;
    dz -= 0.25;
    const dl = Math.hypot(dx, dy, dz) || 1;
    dx /= dl; dy /= dl; dz /= dl;

    // Front strands are kept short: long ones from the front hairline drape
    // straight over the face and read as a curtain.
    const frontness = Math.max(0, Math.min(1, (pz - (minZ + (maxZ - minZ) * 0.45)) / Math.max(1e-5, (maxZ - minZ) * 0.45)));
    const sideness = Math.min(1, Math.abs(px) / Math.max(1e-5, maxAbsX));
    const length = style.length * (0.55 + 0.9 * rnd()) * (1 - 0.70 * frontness) * (1 - 0.35 * sideness);
    const width = style.width * (0.75 + 0.5 * rnd());
    const jitter = (rnd() - 0.5) * 0.006;

    const pts: [number, number, number][] = [];
    for (let sIdx = 0; sIdx <= SEGMENTS; sIdx++) {
      const t = sIdx / SEGMENTS;
      const arc = length * t;
      const lift = style.lift * Math.sin(Math.PI * Math.min(1, t * 0.95)) + 0.0015;
      const fall = length * 0.55 * t * t;
      pts.push([
        px + nx * lift + dx * arc + jitter * t,
        py + ny * lift + dy * arc - fall,
        pz + nz * lift + dz * arc,
      ]);
    }

    const shade = 0.78 + 0.44 * rnd();
    const startIndex = positions.length / 3;
    for (let sIdx = 0; sIdx <= SEGMENTS; sIdx++) {
      const t = sIdx / SEGMENTS;
      const a = pts[Math.max(0, sIdx - 1)];
      const b = pts[Math.min(SEGMENTS, sIdx + 1)];
      const tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2];
      const tl = Math.hypot(tx, ty, tz) || 1;
      let bx = (ty / tl) * nz - (tz / tl) * ny;
      let by = (tz / tl) * nx - (tx / tl) * nz;
      let bz = (tx / tl) * ny - (ty / tl) * nx;
      const bl = Math.hypot(bx, by, bz) || 1;
      bx /= bl; by /= bl; bz /= bl;
      const w = width * (1 - t * 0.7) * 0.5;
      const pt = pts[sIdx];
      positions.push(pt[0] - bx * w, pt[1] - by * w, pt[2] - bz * w);
      positions.push(pt[0] + bx * w, pt[1] + by * w, pt[2] + bz * w);
      normals.push(nx, ny, nz, nx, ny, nz);
      uvs.push(0, t, 1, t);
      const r = base.r * shade, g = base.g * shade, bl2 = base.b * shade;
      colors.push(r, g, bl2, r, g, bl2);
      if (sIdx > 0) {
        const a0 = startIndex + (sIdx - 1) * 2;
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

/**
 * MakeHuman's own eyeballs, in the base mesh's space: scaled and seated by the
 * same transform the body gets, split into left and right. Each geometry is
 * recentred on its own pivot so the mesh can simply be placed at `centre`.
 */
export function buildCc0Eyes(
  parsed: ParsedObj,
  base: ParsedObj,
  L: Landmarks,
): { side: -1 | 1; geometry: THREE.BufferGeometry; centre: Vec3; radius: number }[] {
  const bp = base.positions;
  let minY = Infinity, maxY = -Infinity;
  for (let i = 1; i < bp.length; i += 3) {
    if (bp[i] < minY) minY = bp[i];
    if (bp[i] > maxY) maxY = bp[i];
  }
  const scale = L.height / (maxY - minY);
  const p = parsed.positions;
  const n = parsed.vertexCount;
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    out[i * 3] = p[i * 3] * scale;
    out[i * 3 + 1] = (p[i * 3 + 1] - minY) * scale;
    out[i * 3 + 2] = p[i * 3 + 2] * scale;
  }
  const idx = parsed.indices;
  const result: { side: -1 | 1; geometry: THREE.BufferGeometry; centre: Vec3; radius: number }[] = [];
  for (const side of [-1, 1] as const) {
    const keep: number[] = [];
    for (let t = 0; t < idx.length; t += 3) {
      const cx = (out[idx[t] * 3] + out[idx[t + 1] * 3] + out[idx[t + 2] * 3]) / 3;
      if (side < 0 ? cx < 0 : cx >= 0) keep.push(idx[t], idx[t + 1], idx[t + 2]);
    }
    if (keep.length === 0) continue;
    const used = new Set<number>(keep);
    let minX = Infinity, maxX = -Infinity, minYY = Infinity, maxYY = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const i of used) {
      minX = Math.min(minX, out[i * 3]); maxX = Math.max(maxX, out[i * 3]);
      minYY = Math.min(minYY, out[i * 3 + 1]); maxYY = Math.max(maxYY, out[i * 3 + 1]);
      minZ = Math.min(minZ, out[i * 3 + 2]); maxZ = Math.max(maxZ, out[i * 3 + 2]);
    }
    const centre: Vec3 = [(minX + maxX) / 2, (minYY + maxYY) / 2, (minZ + maxZ) / 2];
    const radius = Math.max(maxX - minX, maxYY - minYY) / 2;
    const geom = new THREE.BufferGeometry();
    const vp: number[] = [];
    const vu: number[] = [];
    for (const i of used) {
      vp.push(out[i * 3] - centre[0], out[i * 3 + 1] - centre[1], out[i * 3 + 2] - centre[2]);
      const uv = parsed.uvs[i * 2] !== undefined ? [parsed.uvs[i * 2], parsed.uvs[i * 2 + 1]] : [0, 0];
      vu.push(uv[0], uv[1]);
    }
    const remap = new Map<number, number>();
    let next = 0;
    for (const i of used) remap.set(i, next++);
    const tri: number[] = [];
    for (let k = 0; k < keep.length; k += 3) {
      tri.push(remap.get(keep[k])!, remap.get(keep[k + 1])!, remap.get(keep[k + 2])!);
    }
    geom.setAttribute('position', new THREE.BufferAttribute(new Float32Array(vp), 3));
    geom.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(vu), 2));
    geom.setIndex(new THREE.BufferAttribute(new Uint32Array(tri), 1));
    geom.computeVertexNormals();
    result.push({ side, geometry: geom, centre, radius });
  }
  return result;
}

/**
 * Put a mesh that shares the base mesh's space through the same scale and
 * offset the body gets. A hair proxy is modelled on the skull in decimetres, so
 * it must use the body's bounds, never its own: its own bounds start at the
 * crown, which would blow it up to the height of a person.
 */
export function transformLike(parsed: ParsedObj, base: ParsedObj, heightMetres: number): ParsedObj {
  const bp = base.positions;
  let minY = Infinity, maxY = -Infinity;
  for (let i = 1; i < bp.length; i += 3) {
    if (bp[i] < minY) minY = bp[i];
    if (bp[i] > maxY) maxY = bp[i];
  }
  const scale = heightMetres / (maxY - minY);
  const p = parsed.positions;
  const out = new Float32Array(p.length);
  for (let i = 0; i < p.length; i += 3) {
    out[i] = p[i] * scale;
    out[i + 1] = (p[i + 1] - minY) * scale;
    out[i + 2] = p[i + 2] * scale;
  }
  return { ...parsed, positions: out };
}

export interface ProxyFit {
  /** Three base vertex indices per proxy vertex. */
  index: Uint32Array;
  /** Barycentric weights for those three. */
  weight: Float32Array;
  /** Offset in decimetres added after interpolation. */
  offset: Float32Array;
  /** x/y/z_scale ranges. Their indices are BASE mesh vertices, not proxy ones. */
  scaleRanges: { axis: number; first: number; last: number; factor: number }[];
}

/**
 * Parse the fitting data in a .mhclo: one line per proxy vertex carrying the
 * three base vertices it hangs from, their barycentric weights, and the offset.
 * That is how a proxy is meant to sit on the skull, so nothing is guessed.
 */
export function parseProxyFit(text: string): ProxyFit {
  const idx: number[] = [];
  const wgt: number[] = [];
  const off: number[] = [];
  // x_scale / y_scale / z_scale <first> <last> <factor> scale the per-vertex
  // offset over a range of proxy vertices. The offsets alone are the shape of the
  // garment against the body; these multipliers are how far it is pushed off it.
  // Without them the mesh is placed exactly on the skin, so the body pokes
  // through it wherever the two disagree.
  const scales: { axis: number; first: number; last: number; factor: number }[] = [];
  for (const line of text.split('\n')) {
    const head = line.trim().split(/\s+/);
    if (head[0] === 'x_scale' || head[0] === 'y_scale' || head[0] === 'z_scale') {
      const axis = head[0] === 'x_scale' ? 0 : head[0] === 'y_scale' ? 1 : 2;
      const first = Number(head[1]);
      const last = Number(head[2]);
      const factor = Number(head[3]);
      if (Number.isFinite(first) && Number.isFinite(last) && Number.isFinite(factor)) {
        scales.push({ axis, first, last, factor });
      }
      continue;
    }
    if (line.length === 0 || line.charCodeAt(0) === 35) continue; // '#'
    const parts = head;
    if (parts.length !== 9) continue;
    const nums = parts.map(Number);
    if (!nums.every((n) => Number.isFinite(n))) continue;
    idx.push(nums[0], nums[1], nums[2]);
    wgt.push(nums[3], nums[4], nums[5]);
    off.push(nums[6], nums[7], nums[8]);
  }
  return {
    index: new Uint32Array(idx),
    weight: new Float32Array(wgt),
    offset: new Float32Array(off),
    scaleRanges: scales,
  };
}

/**
 * Place a proxy's vertices on the base mesh through its .mhclo fit. Both the fit
 * and our meshes are split per texture coordinate, so both sides are resolved
 * back to the OBJ's own vertex order before anything is interpolated.
 */
export function fitProxy(parsed: ParsedObj, fit: ProxyFit, base: ParsedObj, useScales = true): Float32Array | null {
  const fitCount = fit.index.length / 3;
  if (fitCount === 0) return null;
  const bp = base.positions;
  const srcBase = base.sourceVertex;
  let maxOriginal = base.vertexCount - 1;
  if (srcBase) for (let i = 0; i < srcBase.length; i++) if (srcBase[i] > maxOriginal) maxOriginal = srcBase[i];
  const toSplit = new Int32Array(maxOriginal + 1).fill(-1);
  for (let i = 0; i < base.vertexCount; i++) {
    const o = srcBase ? srcBase[i] : i;
    if (toSplit[o] < 0) toSplit[o] = i;
  }
  const srcProxy = parsed.sourceVertex;
  const count = parsed.vertexCount;
  const out = new Float32Array(count * 3);
  for (let v = 0; v < count; v++) {
    const pv = srcProxy ? srcProxy[v] : v;
    if (pv >= fitCount) return null;
    let x = 0, y = 0, z = 0;
    for (let k = 0; k < 3; k++) {
      const bi = fit.index[pv * 3 + k];
      const w = fit.weight[pv * 3 + k];
      if (bi > maxOriginal) return null;
      const si = toSplit[bi];
      if (si < 0) return null;
      x += bp[si * 3] * w;
      y += bp[si * 3 + 1] * w;
      z += bp[si * 3 + 2] * w;
    }
    // The scale ranges are base mesh vertices (the shirt's are 962..11998, far
    // past its own 1095), so a proxy vertex takes a range's factor when the base
    // vertex it hangs from falls inside it. Indexing them by proxy vertex, as the
    // first attempt did, applies the factor to an unrelated slice of the garment.
    let sx = 1, sy = 1, sz = 1;
    let dominant = -1, dominantW = -1;
    for (let k = 0; k < 3; k++) {
      const w = fit.weight[pv * 3 + k];
      if (w > dominantW) { dominantW = w; dominant = fit.index[pv * 3 + k]; }
    }
    for (const r of useScales ? fit.scaleRanges : []) {
      if (dominant >= r.first && dominant <= r.last) {
        if (r.axis === 0) sx = r.factor;
        else if (r.axis === 1) sy = r.factor;
        else sz = r.factor;
      }
    }
    out[v * 3] = x + fit.offset[pv * 3] * sx;
    out[v * 3 + 1] = y + fit.offset[pv * 3 + 1] * sy;
    out[v * 3 + 2] = z + fit.offset[pv * 3 + 2] * sz;
  }
  return out;
}

export const CC0_BASE_URL = '/base/makehuman-base.obj';

/**
 * A scalp shell cut from the body mesh itself: every triangle above the hairline
 * pushed out a few millimetres along its normal. This is the short-hair base a
 * buzz cut or stubble sits on, and it is the difference between a head and a
 * bare cranium. Hairline is measured on this mesh, not on the fitted head.
 */
export function buildScalpShell(
  geom: THREE.BufferGeometry,
  L: Landmarks,
  thickness = 0.0035,
  hairlineRaise: number | ((x: number, z: number, headH: number) => number) = 0,
): THREE.BufferGeometry | null {
  const pos = geom.getAttribute('position') as THREE.BufferAttribute;
  const nrm = geom.getAttribute('normal') as THREE.BufferAttribute | undefined;
  const idx = geom.getIndex();
  if (!nrm || !idx) return null;
  const metrics = scalpMetrics(geom, L);
  const { headH, maxAbsX, wobble } = metrics;
  // The shell is the dark mass behind the cards. It must stop above the card
  // roots, not at the anatomical hairline: a shell cut lower shows as a dark band
  // across the forehead that reads as a fringe whatever the cards do.
  const raiseAt = typeof hairlineRaise === 'function'
    ? hairlineRaise
    : (x: number, z: number, hh: number) => hairlineRaise * hh;
  const hairlineAt = (x: number, z: number) => metrics.hairlineAt(x, z) + raiseAt(x, z, headH);

  const n = pos.count;
  const shellPos = new Float32Array(n * 3);
  const shellNrm = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    shellPos[i * 3] = pos.getX(i) + nrm.getX(i) * thickness;
    shellPos[i * 3 + 1] = pos.getY(i) + nrm.getY(i) * thickness;
    shellPos[i * 3 + 2] = pos.getZ(i) + nrm.getZ(i) * thickness;
    shellNrm[i * 3] = nrm.getX(i);
    shellNrm[i * 3 + 1] = nrm.getY(i);
    shellNrm[i * 3 + 2] = nrm.getZ(i);
  }
  const shell = new THREE.BufferGeometry();
  shell.setAttribute('position', new THREE.BufferAttribute(shellPos, 3));
  shell.setAttribute('normal', new THREE.BufferAttribute(shellNrm, 3));
  shell.setIndex(idx.clone());

  // Cut along the hairline itself, not along triangle edges: a per-triangle cut
  // leaves a sawtooth of bare scalp between the cap and the hair, which reads as
  // a rust rim along the hairline.
  // The cap runs a little below the hairline the proxy uses, so the proxy
  // overlaps it instead of leaving a band of bare scalp between the two.
  const aboveHairline = clipToSurface(shell, (x, y, z) => y - (hairlineAt(x, z) - headH * 0.06 + wobble(x, z) * headH * 0.05));
  const insideSides = clipToSurface(aboveHairline.geometry, (x) => maxAbsX * 0.94 - Math.abs(x));
  const out = insideSides.geometry;
  if (!out.getIndex() || out.getIndex()!.count === 0) return null;
  out.computeVertexNormals();
  return out;
}

/**
 * Short hair as cards rooted on the body mesh's own skull. Each root gets a
 * quad that leaves the surface along its normal and lies back toward the crown,
 * with length, width and shade varied per card. This replaces the triangle-edge
 * shell, whose boundary read as the rim of a wig.
 */
/** Skull measurements and the hairline, read off the rendered mesh itself. */
export function scalpMetrics(geom: THREE.BufferGeometry, L: Landmarks) {
  const pos = geom.getAttribute('position') as THREE.BufferAttribute;
  let crownY = -Infinity, minY = Infinity;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y > crownY) crownY = y;
    if (y < minY) minY = y;
  }
  const headH = Math.max(0.05, L.headHeight) * Math.min(1.25, Math.max(0.85, (crownY - minY) / Math.max(1e-5, L.height)));
  const chinY = crownY - headH;
  let frontZ = -Infinity, backZ = Infinity, maxAbsX = 0;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y < chinY + headH * 0.5 || y > crownY - headH * 0.04) continue;
    const z = pos.getZ(i), x = Math.abs(pos.getX(i));
    if (z > frontZ) frontZ = z;
    if (z < backZ) backZ = z;
    if (x > maxAbsX) maxAbsX = x;
  }
  const hairlineAt = (x: number, z: number) => {
    const u = Math.max(0, Math.min(1, (z - backZ) / Math.max(1e-5, frontZ - backZ)));
    const lateral = Math.min(1, Math.abs(x) / Math.max(1e-5, maxAbsX));
    return chinY + headH * (0.37 + 0.37 * Math.pow(u, 2.4) + 0.09 * lateral * lateral * u);
  };
  const wobble = (x: number, z: number) => {
    const s = Math.sin(x * 311.7 + z * 197.3) * 43758.5453;
    return (s - Math.floor(s)) - 0.5;
  };
  return { crownY, chinY, headH, frontZ, backZ, maxAbsX, hairlineAt, wobble };
}

export function buildScalpCards(
  geom: THREE.BufferGeometry,
  L: Landmarks,
  colour: string,
  density = 0.55,
  styleId = 'short-crop',
): { positions: Float32Array; normals: Float32Array; uvs: Float32Array; colours: Float32Array; indices: Uint32Array } | null {
  const pos = geom.getAttribute('position') as THREE.BufferAttribute;
  const nrm = geom.getAttribute('normal') as THREE.BufferAttribute | undefined;
  if (!nrm) return null;
  const { headH, frontZ, backZ, maxAbsX, hairlineAt, wobble } = scalpMetrics(geom, L);
  if (!Number.isFinite(frontZ) || !Number.isFinite(backZ)) return null;

  const roots: number[] = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    // No sideburn tufts: past the widest point of the skull the cards hang in
    // front of the ears like dark blobs.
    if (Math.abs(x) > maxAbsX * 0.94) continue;
    // The hairline is lifted over the whole skull, because cards hang down from
    // their roots, and it recedes again at the temples: a real hairline runs back
    // before it comes forward, and without that recession the outline is a smooth
    // arc no matter what the tips do.
    const lateral = Math.min(1, Math.abs(x) / Math.max(1e-5, maxAbsX));
    const frontnessRoot = Math.max(0, Math.min(1, (z - (backZ + (frontZ - backZ) * 0.45)) / Math.max(1e-5, (frontZ - backZ) * 0.55)));
    const temple = Math.exp(-Math.pow((lateral - 0.62) / 0.16, 2)) * frontnessRoot;
    // The front of the line is lifted again: a hairline sits about a third of a
    // face above the brow, and at the anatomical height it lands just over it.
    const line = hairlineAt(x, z) + headH * 0.035 + wobble(x, z) * headH * 0.16 + headH * 0.085 * temple + headH * 0.075 * frontnessRoot;
    if (y < line) continue;
    if (nrm.getY(i) < -0.35) continue;
    roots.push(i);
  }
  if (roots.length < 40) return null;

  let seed = 987654321;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };

  const style = CARD_STYLES[styleId] ?? CARD_STYLES['short-crop'];
  const total = Math.round(style.count * (0.5 + density));
  const perRoot = Math.max(1, Math.ceil(total / roots.length));
  const crownOf = (i: number) => Math.max(0, Math.min(1, nrm.getY(i)));
  const base = new THREE.Color(colour);
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const colours: number[] = [];
  const indices: number[] = [];
  const SEGMENTS = 3;

  for (const vi of roots) {
    const rn = new THREE.Vector3(nrm.getX(vi), nrm.getY(vi), nrm.getZ(vi));
    if (rn.lengthSq() < 1e-12) continue;
    rn.normalize();
    // Hair leaves the scalp downward and toward the back of the head. Pure
    // surface-down on the forehead sends every front strand over the brow, so the
    // front band gets its own comb: back and to one side, which lifts the fringe
    // off the forehead the way real front hair sits.
    const rootFront = Math.max(0, Math.min(1, (pos.getZ(vi) - (backZ + (frontZ - backZ) * 0.45)) / Math.max(1e-5, (frontZ - backZ) * 0.55)));
    const fall = new THREE.Vector3(0, -1, -0.55).normalize().lerp(new THREE.Vector3(0.55, 0.30, -1).normalize(), rootFront * 0.85).normalize();
    const tangent = fall.clone().addScaledVector(rn, -fall.dot(rn));
    if (tangent.lengthSq() < 1e-6) tangent.set(0, 0, -1);
    tangent.normalize();
    const side = new THREE.Vector3().crossVectors(rn, tangent).normalize();
    // Each card falls a little differently. Without this every card in a patch
    // shares one fall direction and the tips line up into a smooth shell, which
    // is what makes cards read as a bowl cut.
    const swing = (rnd() - 0.5) * 0.9;
    const cs = Math.cos(swing), sn = Math.sin(swing);
    const tx = tangent.x * cs + side.x * sn;
    const ty = tangent.y * cs + side.y * sn;
    const tz = tangent.z * cs + side.z * sn;
    tangent.set(tx, ty, tz).normalize();
    const px0 = pos.getX(vi), py0 = pos.getY(vi), pz0 = pos.getZ(vi);

    // Mass where hair actually sits: less on the crown, more at the back and
    // sides. A uniform spread over the skull is what reads as a moulded shape.
    const crown = crownOf(vi);
    const mass = 0.55 + 0.95 * (1 - crown);
    const cardsHere = Math.max(1, Math.round(perRoot * mass));
    for (let k = 0; k < cardsHere; k++) {
      const j1 = (rnd() - 0.5) * style.width * 2.2;
      const j2 = (rnd() - 0.5) * style.width * 2.2;
      const j3 = (rnd() - 0.5) * style.width * 1.4;
      const px = px0 + side.x * j1 + tangent.x * j2 + rn.x * j3;
      const py = py0 + side.y * j1 + tangent.y * j2 + rn.y * j3;
      const pz = pz0 + side.z * j1 + tangent.z * j2 + rn.z * j3;

      const frontness = Math.max(0, Math.min(1, (pz - (backZ + (frontZ - backZ) * 0.5)) / Math.max(1e-5, (frontZ - backZ) * 0.5)));
      const sideness = Math.min(1, Math.abs(px) / Math.max(1e-5, maxAbsX));
      // At the front edge the length is varied hard rather than uniformly cut, so
      // the boundary is ragged instead of a line.
      // A short crop is a couple of centimetres sitting close to the skull, tapering
      // above the ear. At forty-odd millimetres the sides reached the jaw, which is
      // a bob, and no hairline work fixes a length that is wrong for the style.
      const len = style.length * (0.55 + 0.9 * rnd()) * (1 - frontness * (0.25 + 0.5 * rnd())) * (1 - 0.45 * sideness);
      const width = style.width * (0.7 + 0.6 * rnd());
      const shade = 0.72 + 0.5 * rnd();
      const r = base.r * shade, g = base.g * shade, b = base.b * shade;
      const startIndex = positions.length / 3;

      for (let sIdx = 0; sIdx <= SEGMENTS; sIdx++) {
        const t = sIdx / SEGMENTS;
        const arc = len * t;
        const lift = (style.lift * (1 - 0.45 * crown)) * Math.sin(Math.PI * Math.min(1, t * 0.9)) + 0.0009;
        const cx = px + rn.x * lift + tangent.x * arc;
        const cy = py + rn.y * lift + tangent.y * arc - len * 0.45 * t * t;
        const cz = pz + rn.z * lift + tangent.z * arc - 0.22 * arc;
        const w = width * (1 - t * 0.6) * 0.5;
        positions.push(cx - side.x * w, cy - side.y * w, cz - side.z * w);
        positions.push(cx + side.x * w, cy + side.y * w, cz + side.z * w);
        normals.push(rn.x, rn.y, rn.z, rn.x, rn.y, rn.z);
        uvs.push(0, t, 1, t);
        colours.push(r, g, b, r, g, b);
        if (sIdx > 0) {
          const a0 = startIndex + (sIdx - 1) * 2;
          indices.push(a0, a0 + 1, a0 + 2, a0 + 1, a0 + 3, a0 + 2);
        }
      }
    }
  }
  if (indices.length === 0) return null;
  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    uvs: new Float32Array(uvs),
    colours: new Float32Array(colours),
    indices: new Uint32Array(indices),
  };
}

/**
 * A band of geometry lying on the face, found by casting onto the body mesh.
 *
 * The brows and lashes used to be torus arcs parked at a fixed offset in front
 * of the eye. That reads as marker pen at any distance, because nothing ties
 * them to the surface underneath. This walks a curve across the face, finds the
 * skin under each sample and builds a ribbon a millimetre off it.
 */
function drapeBand(
  body: THREE.BufferGeometry,
  samples: number,
  curve: (u: number) => [number, number],
  thickness: (u: number) => number,
  lift: number,
): THREE.BufferGeometry {
  const target = new THREE.Mesh(body);
  const ray = new THREE.Raycaster();
  const down = new THREE.Vector3(0, 0, -1);
  const surfaceZ = (x: number, y: number): number => {
    ray.set(new THREE.Vector3(x, y, 0.8), down);
    const hit = ray.intersectObject(target, false)[0];
    return hit ? hit.point.z : 0.14;
  };
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= samples; i++) {
    const u = (i / samples) * 2 - 1;
    const [x, y] = curve(u);
    const z = surfaceZ(x, y) + lift;
    const half = thickness(u) / 2;
    // The band follows the local slope, so a brow on a curved ridge does not
    // sink at its ends.
    const zL = surfaceZ(x, y + half) + lift;
    const zR = surfaceZ(x, y - half) + lift;
    pos.push(x, y + half, Math.max(z, zL), x, y - half, Math.max(z, zR));
    if (i > 0) {
      const a = (i - 1) * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1));
  g.computeVertexNormals();
  return g;
}

/** A brow above the lid opening, following the brow ridge. */
export function buildBrowGeometry(body: THREE.BufferGeometry, ap: EyeAperture): THREE.BufferGeometry {
  const cx = ap.centre[0];
  const cy = ap.centre[1];
  return drapeBand(
    body,
    22,
    (u) => {
      const x = cx + u * ap.halfWidth * 1.55;
      const rise = ap.halfHeight * (2.6 + 1.1 * (1 - u * u));
      return [x, cy + rise];
    },
    (u) => 0.0042 * (1 - 0.55 * u * u),
    0.0006,
  );
}

/** The lash line along the upper lid. */
export function buildLashGeometry(body: THREE.BufferGeometry, ap: EyeAperture): THREE.BufferGeometry {
  const cx = ap.centre[0];
  const cy = ap.centre[1];
  return drapeBand(
    body,
    20,
    (u) => {
      const x = cx + u * ap.halfWidth * 0.96;
      const rise = ap.halfHeight * (0.92 + 0.10 * (1 - u * u));
      return [x, cy + rise];
    },
    (u) => 0.0016 * (1 - 0.6 * u * u),
    0.0009,
  );
}
