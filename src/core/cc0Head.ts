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
import { Vec3 } from './sdf';
import { Landmarks } from './anatomy';

export interface ParsedObj {
  positions: Float32Array;
  indices: Uint32Array;
  vertexCount: number;
  triangleCount: number;
}

/** Minimal Wavefront parser: positions and faces, quads triangulated. */
export function parseObj(text: string): ParsedObj {
  const positions: number[] = [];
  const indices: number[] = [];
  const lines = text.split('\n');
  for (const raw of lines) {
    const line = raw.trim();
    if (line.length === 0 || line[0] === '#') continue;
    if (line.startsWith('v ')) {
      const parts = line.split(/\s+/);
      positions.push(Number(parts[1]), Number(parts[2]), Number(parts[3]));
    } else if (line.startsWith('f ')) {
      const parts = line.slice(2).trim().split(/\s+/);
      const idx = parts.map((p) => {
        const n = Number(p.split('/')[0]);
        return n > 0 ? n - 1 : positions.length / 3 + n;
      });
      for (let i = 1; i + 1 < idx.length; i++) indices.push(idx[0], idx[i], idx[i + 1]);
    }
  }
  return {
    positions: new Float32Array(positions),
    indices: new Uint32Array(indices),
    vertexCount: positions.length / 3,
    triangleCount: indices.length / 3,
  };
}

/**
 * The MakeHuman base is Z-up with arms along Y and the figure standing on Z=0.
 * Convert to Y-up, feet on the ground, facing +Z, at the requested stature.
 */
export function normaliseBase(parsed: ParsedObj, heightMetres: number): ParsedObj {
  const p = parsed.positions;
  let minZ = Infinity, maxZ = -Infinity;
  for (let i = 2; i < p.length; i += 3) {
    if (p[i] < minZ) minZ = p[i];
    if (p[i] > maxZ) maxZ = p[i];
  }
  const scale = heightMetres / (maxZ - minZ);
  const out = new Float32Array(p.length);
  for (let i = 0; i < p.length; i += 3) {
    out[i] = p[i + 1] * scale;          // left-right stays lateral
    out[i + 1] = (p[i + 2] - minZ) * scale; // up
    out[i + 2] = p[i] * scale;          // front-back
  }
  return { positions: out, indices: parsed.indices, vertexCount: parsed.vertexCount, triangleCount: parsed.triangleCount };
}

/**
 * Cut the head off the normalised base and fit it to our landmarks: same chin
 * height, same head height, centred on the neck.
 */
export function buildCc0Head(parsed: ParsedObj, L: Landmarks): { geometry: THREE.BufferGeometry; bounds: { min: Vec3; max: Vec3 } } {
  const base = normaliseBase(parsed, L.height);
  const p = base.positions;
  const idx = base.indices;

  // Cut at the base's own neck rather than our landmark: the two proportions
  // differ, and cutting on ours leaves only a sliver of chin. The neck overlap
  // in the body mesh hides the open edge.
  const cut = L.height * 0.795;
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
  const scale = (L.headHeight * 1.06) / sourceHeight;
  const centreX = (minX + maxX) / 2;
  const centreZ = (minZ + maxZ) / 2;
  const targetZ = L.headCentre[2];
  const chin = L.chinY;
  for (let i = 0; i < verts.length; i += 3) {
    verts[i] = (verts[i] - centreX) * scale;
    verts[i + 1] = (verts[i + 1] - minY) * scale + chin;
    verts[i + 2] = (verts[i + 2] - centreZ) * scale + targetZ;
  }

  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(verts);
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(tris), 1));
  geometry.computeVertexNormals();

  let nMinY = Infinity, nMaxY = -Infinity;
  for (let i = 1; i < positions.length; i += 3) {
    nMinY = Math.min(nMinY, positions[i]);
    nMaxY = Math.max(nMaxY, positions[i]);
  }
  return {
    geometry,
    bounds: { min: [-0.12, nMinY, targetZ - 0.14], max: [0.12, nMaxY, targetZ + 0.14] },
  };
}

export const CC0_BASE_URL = '/base/makehuman-base.obj';
