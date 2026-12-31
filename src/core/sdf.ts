/**
 * Signed-distance sculpting and polygonisation.
 *
 * A character is described as a set of implicit primitives blended with smooth
 * unions, sampled on a regular grid and converted to triangles with surface
 * nets (a dual method that gives one vertex per crossed cell, so the result is
 * already welded and smooth). Normals come from the field gradient, which is
 * far cleaner than face normals on a voxel-derived mesh.
 *
 * Inside is negative, outside is positive, the surface is zero.
 */

export type Vec3 = [number, number, number];

export interface Blob {
  /** Inclusive sample box in world space; the field is untouched outside it. */
  min: Vec3;
  max: Vec3;
  sdf: (x: number, y: number, z: number) => number;
  /** Smooth-union radius against what is already in the field. 0 = hard union. */
  blend?: number;
  /** Subtractive blobs carve instead of adding. */
  subtract?: boolean;
}

/** Polynomial smooth minimum (Inigo Quilez). */
export function smin(a: number, b: number, k: number): number {
  if (k <= 0) return a < b ? a : b;
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return (a < b ? a : b) - h * h * k * 0.25;
}

export function sdSphere(cx: number, cy: number, cz: number, r: number) {
  return (x: number, y: number, z: number) => {
    const dx = x - cx, dy = y - cy, dz = z - cz;
    return Math.sqrt(dx * dx + dy * dy + dz * dz) - r;
  };
}

/** Approximate ellipsoid distance; accurate near the surface, which is all we sample. */
export function sdEllipsoid(
  cx: number, cy: number, cz: number,
  rx: number, ry: number, rz: number,
  tiltX = 0, tiltZ = 0,
) {
  const cxr = Math.cos(tiltX), sxr = Math.sin(tiltX);
  const czr = Math.cos(tiltZ), szr = Math.sin(tiltZ);
  const ix = 1 / (rx * rx), iy = 1 / (ry * ry), iz = 1 / (rz * rz);
  return (x: number, y: number, z: number) => {
    let px = x - cx, py = y - cy, pz = z - cz;
    // undo Z tilt then X tilt
    if (tiltZ !== 0) {
      const nx = px * czr + py * szr;
      const ny = -px * szr + py * czr;
      px = nx; py = ny;
    }
    if (tiltX !== 0) {
      const ny = py * cxr + pz * sxr;
      const nz = -py * sxr + pz * cxr;
      py = ny; pz = nz;
    }
    const k0 = Math.sqrt(px * px * ix + py * py * iy + pz * pz * iz);
    const k1 = Math.sqrt(px * px * ix * ix + py * py * iy * iy + pz * pz * iz * iz);
    if (k1 < 1e-9) return -Math.min(rx, ry, rz);
    return (k0 * (k0 - 1)) / k1;
  };
}

/** Exact capsule between two points. */
export function sdCapsule(a: Vec3, b: Vec3, r: number) {
  const ax = a[0], ay = a[1], az = a[2];
  const bax = b[0] - ax, bay = b[1] - ay, baz = b[2] - az;
  const baba = bax * bax + bay * bay + baz * baz;
  return (x: number, y: number, z: number) => {
    const pax = x - ax, pay = y - ay, paz = z - az;
    let h = baba > 0 ? (pax * bax + pay * bay + paz * baz) / baba : 0;
    h = h < 0 ? 0 : h > 1 ? 1 : h;
    const dx = pax - bax * h, dy = pay - bay * h, dz = paz - baz * h;
    return Math.sqrt(dx * dx + dy * dy + dz * dz) - r;
  };
}

/** Tapered capsule: radius r1 at a, r2 at b. */
export function sdRoundCone(a: Vec3, b: Vec3, r1: number, r2: number) {
  const ax = a[0], ay = a[1], az = a[2];
  const bax = b[0] - ax, bay = b[1] - ay, baz = b[2] - az;
  const l2 = bax * bax + bay * bay + baz * baz;
  // Degenerate cone: two identical points would divide by zero and poison the
  // whole field with NaNs, so fall back to a sphere.
  if (l2 < 1e-10) {
    const r = Math.max(r1, r2);
    return (x: number, y: number, z: number) => {
      const dx = x - ax, dy = y - ay, dz = z - az;
      return Math.sqrt(dx * dx + dy * dy + dz * dz) - r;
    };
  }
  const rr = r1 - r2;
  const a2 = l2 - rr * rr;
  const il2 = 1 / l2;
  return (x: number, y: number, z: number) => {
    const pax = x - ax, pay = y - ay, paz = z - az;
    const yv = pax * bax + pay * bay + paz * baz;
    const zv = yv - l2;
    const xx = pax * l2 - bax * yv;
    const xy = pay * l2 - bay * yv;
    const xz = paz * l2 - baz * yv;
    const x2 = xx * xx + xy * xy + xz * xz;
    const y2 = yv * yv * l2;
    const z2 = zv * zv * l2;
    const k = Math.sign(rr) * rr * rr * x2;
    if (Math.sign(zv) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2;
    if (Math.sign(yv) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1;
    return (Math.sqrt(x2 * a2 * il2) + yv * rr) * il2 - r1;
  };
}

/** Bounding box helper for a primitive given its extent plus a margin. */
export function boxAround(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, margin = 0): { min: Vec3; max: Vec3 } {
  return {
    min: [cx - rx - margin, cy - ry - margin, cz - rz - margin],
    max: [cx + rx + margin, cy + ry + margin, cz + rz + margin],
  };
}

export interface MeshData {
  positions: Float32Array;
  normals: Float32Array;
  indices: Uint32Array;
}

export class SDFField {
  readonly min: Vec3;
  readonly h: number;
  readonly nx: number;
  readonly ny: number;
  readonly nz: number;
  readonly data: Float32Array;

  constructor(min: Vec3, max: Vec3, cellsAlongLongest: number) {
    this.min = [min[0], min[1], min[2]];
    const span = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
    const longest = Math.max(span[0], span[1], span[2]);
    this.h = longest / cellsAlongLongest;
    this.nx = Math.max(2, Math.ceil(span[0] / this.h)) + 1;
    this.ny = Math.max(2, Math.ceil(span[1] / this.h)) + 1;
    this.nz = Math.max(2, Math.ceil(span[2] / this.h)) + 1;
    this.data = new Float32Array(this.nx * this.ny * this.nz).fill(1e3);
  }

  idx(i: number, j: number, k: number): number {
    return (k * this.ny + j) * this.nx + i;
  }

  /** Blend a primitive into the field, touching only its own sample box. */
  add(blob: Blob): void {
    const k = blob.blend ?? 0;
    const pad = k * 0.5;
    const i0 = Math.max(0, Math.floor((blob.min[0] - pad - this.min[0]) / this.h));
    const i1 = Math.min(this.nx - 1, Math.ceil((blob.max[0] + pad - this.min[0]) / this.h));
    const j0 = Math.max(0, Math.floor((blob.min[1] - pad - this.min[1]) / this.h));
    const j1 = Math.min(this.ny - 1, Math.ceil((blob.max[1] + pad - this.min[1]) / this.h));
    const k0 = Math.max(0, Math.floor((blob.min[2] - pad - this.min[2]) / this.h));
    const k1 = Math.min(this.nz - 1, Math.ceil((blob.max[2] + pad - this.min[2]) / this.h));
    const { sdf, subtract } = blob;
    const d = this.data;
    for (let kk = k0; kk <= k1; kk++) {
      const z = this.min[2] + kk * this.h;
      for (let j = j0; j <= j1; j++) {
        const y = this.min[1] + j * this.h;
        let base = (kk * this.ny + j) * this.nx;
        for (let i = i0; i <= i1; i++) {
          const x = this.min[0] + i * this.h;
          const v = sdf(x, y, z);
          const cur = d[base + i];
          d[base + i] = subtract ? Math.max(cur, -v) : smin(cur, v, k);
        }
      }
    }
  }

  /** Clamp the field to a mask: keep only where mask(x,y,z) < 0. */
  intersect(mask: (x: number, y: number, z: number) => number, box: { min: Vec3; max: Vec3 }): void {
    const i0 = Math.max(0, Math.floor((box.min[0] - this.min[0]) / this.h));
    const i1 = Math.min(this.nx - 1, Math.ceil((box.max[0] - this.min[0]) / this.h));
    const j0 = Math.max(0, Math.floor((box.min[1] - this.min[1]) / this.h));
    const j1 = Math.min(this.ny - 1, Math.ceil((box.max[1] - this.min[1]) / this.h));
    const k0 = Math.max(0, Math.floor((box.min[2] - this.min[2]) / this.h));
    const k1 = Math.min(this.nz - 1, Math.ceil((box.max[2] - this.min[2]) / this.h));
    const d = this.data;
    for (let kk = k0; kk <= k1; kk++) {
      const z = this.min[2] + kk * this.h;
      for (let j = j0; j <= j1; j++) {
        const y = this.min[1] + j * this.h;
        let base = (kk * this.ny + j) * this.nx;
        for (let i = i0; i <= i1; i++) {
          const x = this.min[0] + i * this.h;
          const m = mask(x, y, z);
          if (m > d[base + i]) d[base + i] = m;
        }
      }
    }
  }

  /** Trilinear sample; used for gradient normals and for surface queries. */
  sample(x: number, y: number, z: number): number {
    const fx = (x - this.min[0]) / this.h;
    const fy = (y - this.min[1]) / this.h;
    const fz = (z - this.min[2]) / this.h;
    const i = Math.min(this.nx - 2, Math.max(0, Math.floor(fx)));
    const j = Math.min(this.ny - 2, Math.max(0, Math.floor(fy)));
    const k = Math.min(this.nz - 2, Math.max(0, Math.floor(fz)));
    const tx = Math.min(1, Math.max(0, fx - i));
    const ty = Math.min(1, Math.max(0, fy - j));
    const tz = Math.min(1, Math.max(0, fz - k));
    const d = this.data;
    const c000 = d[this.idx(i, j, k)];
    const c100 = d[this.idx(i + 1, j, k)];
    const c010 = d[this.idx(i, j + 1, k)];
    const c110 = d[this.idx(i + 1, j + 1, k)];
    const c001 = d[this.idx(i, j, k + 1)];
    const c101 = d[this.idx(i + 1, j, k + 1)];
    const c011 = d[this.idx(i, j + 1, k + 1)];
    const c111 = d[this.idx(i + 1, j + 1, k + 1)];
    const x00 = c000 + (c100 - c000) * tx;
    const x10 = c010 + (c110 - c010) * tx;
    const x01 = c001 + (c101 - c001) * tx;
    const x11 = c011 + (c111 - c011) * tx;
    const y0 = x00 + (x10 - x00) * ty;
    const y1 = x01 + (x11 - x01) * ty;
    return y0 + (y1 - y0) * tz;
  }
}

const CORNERS: Vec3[] = [
  [0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0],
  [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1],
];
const EDGES: [number, number][] = [
  [0, 1], [2, 3], [4, 5], [6, 7],
  [0, 2], [1, 3], [4, 6], [5, 7],
  [0, 4], [1, 5], [2, 6], [3, 7],
];

/**
 * Surface nets polygonisation. One vertex per crossed cell, placed at the mean
 * of that cell's edge crossings, then a quad per sign-changing grid edge.
 */
export function polygonize(field: SDFField, smoothPasses = 2): MeshData {
  const { nx, ny, nz, h, min, data } = field;
  const cx = nx - 1, cy = ny - 1, cz = nz - 1;
  const cellVert = new Int32Array(cx * cy * cz).fill(-1);
  const pos: number[] = [];
  const v: number[] = new Array(8);
  const inside = new Array<boolean>(8);

  for (let k = 0; k < cz; k++) {
    for (let j = 0; j < cy; j++) {
      for (let i = 0; i < cx; i++) {
        let mask = 0;
        for (let c = 0; c < 8; c++) {
          const o = CORNERS[c];
          const val = data[field.idx(i + o[0], j + o[1], k + o[2])];
          v[c] = val;
          const neg = val < 0;
          inside[c] = neg;
          if (neg) mask |= 1 << c;
        }
        if (mask === 0 || mask === 255) continue;
        let sx = 0, sy = 0, sz = 0, n = 0;
        for (let e = 0; e < 12; e++) {
          const [a, b] = EDGES[e];
          if (inside[a] === inside[b]) continue;
          const oa = CORNERS[a], ob = CORNERS[b];
          const t = v[a] / (v[a] - v[b]);
          sx += oa[0] + (ob[0] - oa[0]) * t;
          sy += oa[1] + (ob[1] - oa[1]) * t;
          sz += oa[2] + (ob[2] - oa[2]) * t;
          n++;
        }
        cellVert[(k * cy + j) * cx + i] = pos.length / 3;
        pos.push(
          min[0] + (i + sx / n) * h,
          min[1] + (j + sy / n) * h,
          min[2] + (k + sz / n) * h,
        );
      }
    }
  }

  const idx: number[] = [];
  const cell = (i: number, j: number, k: number) => cellVert[(k * cy + j) * cx + i];
  const quad = (a: number, b: number, c: number, d: number) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    idx.push(a, b, c, a, c, d);
  };

  for (let k = 1; k < nz - 1; k++) {
    for (let j = 1; j < ny - 1; j++) {
      for (let i = 1; i < nx - 1; i++) {
        const s0 = data[field.idx(i, j, k)];
        const s1 = data[field.idx(i + 1, j, k)];
        if ((s0 < 0) !== (s1 < 0) && i + 1 < nx) {
          quad(cell(i, j - 1, k - 1), cell(i, j, k - 1), cell(i, j, k), cell(i, j - 1, k));
        }
        const t0 = data[field.idx(i, j, k)];
        const t1 = data[field.idx(i, j + 1, k)];
        if ((t0 < 0) !== (t1 < 0) && j + 1 < ny) {
          quad(cell(i - 1, j, k - 1), cell(i - 1, j, k), cell(i, j, k), cell(i, j, k - 1));
        }
        const u0 = data[field.idx(i, j, k)];
        const u1 = data[field.idx(i, j, k + 1)];
        if ((u0 < 0) !== (u1 < 0) && k + 1 < nz) {
          quad(cell(i - 1, j - 1, k), cell(i, j - 1, k), cell(i, j, k), cell(i - 1, j, k));
        }
      }
    }
  }

  const positions = new Float32Array(pos);
  if (smoothPasses > 0) laplacianSmooth(positions, idx, smoothPasses, 0.35);

  const normals = new Float32Array(positions.length);
  const eps = h * 0.5;
  for (let p = 0; p < positions.length; p += 3) {
    const x = positions[p], y = positions[p + 1], z = positions[p + 2];
    const gx = field.sample(x + eps, y, z) - field.sample(x - eps, y, z);
    const gy = field.sample(x, y + eps, z) - field.sample(x, y - eps, z);
    const gz = field.sample(x, y, z + eps) - field.sample(x, y, z - eps);
    const len = Math.hypot(gx, gy, gz) || 1;
    normals[p] = gx / len;
    normals[p + 1] = gy / len;
    normals[p + 2] = gz / len;
  }

  // Orient each triangle to agree with the gradient normals.
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    const ux = positions[b] - positions[a], uy = positions[b + 1] - positions[a + 1], uz = positions[b + 2] - positions[a + 2];
    const wx = positions[c] - positions[a], wy = positions[c + 1] - positions[a + 1], wz = positions[c + 2] - positions[a + 2];
    const fx = uy * wz - uz * wy, fy = uz * wx - ux * wz, fz = ux * wy - uy * wx;
    const nx = normals[a] + normals[b] + normals[c];
    const ny2 = normals[a + 1] + normals[b + 1] + normals[c + 1];
    const nz2 = normals[a + 2] + normals[b + 2] + normals[c + 2];
    if (fx * nx + fy * ny2 + fz * nz2 < 0) {
      const tmp = idx[t + 1];
      idx[t + 1] = idx[t + 2];
      idx[t + 2] = tmp;
    }
  }

  return { positions, normals, indices: new Uint32Array(idx) };
}

function laplacianSmooth(positions: Float32Array, indices: number[], passes: number, weight: number): void {
  const count = positions.length / 3;
  const sum = new Float32Array(count * 3);
  const deg = new Uint32Array(count);
  for (let pass = 0; pass < passes; pass++) {
    sum.fill(0);
    deg.fill(0);
    for (let t = 0; t < indices.length; t += 3) {
      const a = indices[t], b = indices[t + 1], c = indices[t + 2];
      const tri = [a, b, c];
      for (let s = 0; s < 3; s++) {
        const from = tri[s], to1 = tri[(s + 1) % 3], to2 = tri[(s + 2) % 3];
        sum[from * 3] += positions[to1 * 3] + positions[to2 * 3];
        sum[from * 3 + 1] += positions[to1 * 3 + 1] + positions[to2 * 3 + 1];
        sum[from * 3 + 2] += positions[to1 * 3 + 2] + positions[to2 * 3 + 2];
        deg[from] += 2;
      }
    }
    for (let p = 0; p < count; p++) {
      if (deg[p] === 0) continue;
      const inv = 1 / deg[p];
      positions[p * 3] += (sum[p * 3] * inv - positions[p * 3]) * weight;
      positions[p * 3 + 1] += (sum[p * 3 + 1] * inv - positions[p * 3 + 1]) * weight;
      positions[p * 3 + 2] += (sum[p * 3 + 2] * inv - positions[p * 3 + 2]) * weight;
    }
  }
}
