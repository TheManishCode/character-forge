/**
 * Clothing.
 *
 * A garment is the body's own field pushed out by a fabric thickness and cut to
 * a region, then polygonised on its own. Two consequences matter: clothes fit
 * whatever body the sliders produce without a retopo step, and each garment is
 * a separate mesh on the shared skeleton, so layers swap and stack cleanly.
 */

import { Blob, SDFField, Vec3 } from './sdf';
import { CharacterParams, GarmentSlot } from './params';
import { Landmarks, bodyBlobs } from './anatomy';
import { buildFoot } from './limbs';

export interface GarmentSpec {
  slot: GarmentSlot;
  id: string;
  color: string;
  /** Fabric thickness in metres; outer layers sit further out. */
  thickness: number;
  /** Trouser and short legs are built one per side so they cannot merge. */
  side?: -1 | 1;
}

const ellipsoidSdf = (c: Vec3, r: Vec3) => (x: number, y: number, z: number) => {
  const px = (x - c[0]) / r[0], py = (y - c[1]) / r[1], pz = (z - c[2]) / r[2];
  const k0 = Math.hypot(px, py, pz);
  const k1 = Math.hypot(px / r[0], py / r[1], pz / r[2]);
  return k1 < 1e-9 ? -Math.min(r[0], r[1], r[2]) : (k0 * (k0 - 1)) / k1;
};

const capsuleSdf = (a: Vec3, b: Vec3, r: number) => {
  const bax = b[0] - a[0], bay = b[1] - a[1], baz = b[2] - a[2];
  const baba = bax * bax + bay * bay + baz * baz;
  return (x: number, y: number, z: number) => {
    const pax = x - a[0], pay = y - a[1], paz = z - a[2];
    let h = baba > 0 ? (pax * bax + pay * bay + paz * baz) / baba : 0;
    h = h < 0 ? 0 : h > 1 ? 1 : h;
    const dx = pax - bax * h, dy = pay - bay * h, dz = paz - baz * h;
    return Math.sqrt(dx * dx + dy * dy + dz * dz) - r;
  };
};

const boxSdf = (c: Vec3, half: Vec3, radius = 0) => (x: number, y: number, z: number) => {
  const qx = Math.abs(x - c[0]) - half[0] + radius;
  const qy = Math.abs(y - c[1]) - half[1] + radius;
  const qz = Math.abs(z - c[2]) - half[2] + radius;
  const ox = Math.max(qx, 0), oy = Math.max(qy, 0), oz = Math.max(qz, 0);
  return Math.sqrt(ox * ox + oy * oy + oz * oz) + Math.min(Math.max(qx, Math.max(qy, qz)), 0) - radius;
};

const coneSdf = (baseY: number, topY: number, rBase: number, rTop: number) => (x: number, y: number, z: number) => {
  if (y < baseY) return baseY - y;
  if (y > topY) return y - topY;
  const t = (y - baseY) / (topY - baseY);
  const r = rBase + (rTop - rBase) * t;
  return Math.hypot(x, z) - r;
};

function sminAll(a: number, b: number, k = 0.01): number {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

/** The region a garment occupies, as a signed distance (inside is negative). */
function regionMask(p: CharacterParams, L: Landmarks, spec: GarmentSpec): { sdf: (x: number, y: number, z: number) => number; bounds: { min: Vec3; max: Vec3 } } {
  const H = L.height;
  const sleeveR = H * 0.047;
  const armPoint = (side: -1 | 1, t: number): Vec3 => {
    const s: Vec3 = [side * L.joints.LeftArm[0], L.joints.LeftArm[1], L.joints.LeftArm[2]];
    const e: Vec3 = [side * L.joints.LeftForeArm[0], L.joints.LeftForeArm[1], L.joints.LeftForeArm[2]];
    const w: Vec3 = [side * L.joints.LeftHand[0], side * L.joints.LeftHand[1], L.joints.LeftHand[2]];
    if (t <= 0.5) {
      const u = t / 0.5;
      return [s[0] + (e[0] - s[0]) * u, s[1] + (e[1] - s[1]) * u, s[2] + (e[2] - s[2]) * u];
    }
    const u = (t - 0.5) / 0.5;
    return [e[0] + (w[0] - e[0]) * u, e[1] + (w[1] - e[1]) * u, e[2] + (w[2] - e[2]) * u];
  };

  const torsoHalf = Math.max(L.shoulderHalf, L.chestHalf, L.hipHalf) * 1.25;
  const depthHalf = Math.max(L.chestDepth, L.hipDepth) * 1.35;

  if (spec.slot === 'top') {
    const hem = spec.id === 'tank' ? L.shoulderY - H * 0.045 : L.hipY - H * 0.02;
    const top = spec.id === 'tank' ? L.shoulderY + H * 0.055 : L.shoulderY + H * 0.03;
    // An ellipsoid rather than a box: a box's flat top puts a hard ledge across
    // the shoulders, an ellipsoid domes and slopes like a shoulder should.
    const ellipsoid = ellipsoidSdf([0, (hem + top) / 2, 0], [torsoHalf, (top - hem) / 2, depthHalf]);
    const torso = (x: number, y: number, z: number) => Math.max(ellipsoid(x, y, z), hem - y);
    let mask = torso;
    if (spec.id === 'tshirt' || spec.id === 'shirt' || spec.id === 'hoodie') {
      const end = spec.id === 'tshirt' ? 0.34 : 1.0;
      for (const side of [-1, 1] as const) {
        const a = armPoint(side, 0);
        const b = armPoint(side, end);
        const sleeve = capsuleSdf(a, b, sleeveR);
        const prev = mask;
        mask = (x, y, z) => sminAll(prev(x, y, z), sleeve(x, y, z), H * 0.035);
      }
    }
    if (spec.id === 'tshirt' || spec.id === 'shirt' || spec.id === 'hoodie') {
      // Round the shoulder line: without this the sleeve capsules break above the
      // torso's flat top and leave a step at the deltoid.
      const yoke = capsuleSdf(armPoint(-1, 0), armPoint(1, 0), sleeveR * 0.95);
      const prevYoke = mask;
      mask = (x, y, z) => sminAll(prevYoke(x, y, z), yoke(x, y, z), H * 0.03);
    }
    return { sdf: mask, bounds: { min: [-torsoHalf * 1.4, hem - H * 0.03, -depthHalf * 1.4], max: [torsoHalf * 1.4, top + H * 0.04, depthHalf * 1.4] } };
  }

  if (spec.slot === 'outer') {
    const hem = L.hipY - H * 0.06;
    const top = L.shoulderY + H * 0.035;
    const torso = boxSdf([0, (hem + top) / 2, 0], [torsoHalf * 1.08, (top - hem) / 2, depthHalf * 1.06], H * 0.03);
    let mask = torso;
    for (const side of [-1, 1] as const) {
      const a = armPoint(side, 0);
      const b = armPoint(side, 1.0);
      const sleeve = capsuleSdf(a, b, sleeveR * 1.25);
      const prev = mask;
      mask = (x, y, z) => sminAll(prev(x, y, z), sleeve(x, y, z), H * 0.02);
    }
    return { sdf: mask, bounds: { min: [-torsoHalf * 1.5, hem - H * 0.03, -depthHalf * 1.5], max: [torsoHalf * 1.5, top + H * 0.05, depthHalf * 1.5] } };
  }

  if (spec.slot === 'bottom') {
    if (spec.id === 'skirt') {
      const top = L.hipY + H * 0.02;
      const hem = L.kneeY + H * 0.06;
      const skirt = coneSdf(hem, top, L.hipHalf * 1.9, L.hipHalf * 1.08);
      return { sdf: skirt, bounds: { min: [-L.hipHalf * 2.2, hem - H * 0.02, -L.hipHalf * 2.2], max: [L.hipHalf * 2.2, top + H * 0.02, L.hipHalf * 2.2] } };
    }
    const top = L.hipY + H * 0.03;
    const hem = spec.id === 'shorts' ? L.kneeY + H * 0.09 : L.ankleY + H * 0.01;
    const half = L.hipHalf * 1.2;
    // The mask has to be wider than the thigh or it cuts the cloth open on the
    // thigh itself, which is what left ragged holes.
    const legRadius = L.hipHalf * 0.80;
    const side = spec.side ?? 1;
    const hip: Vec3 = [side * L.joints.LeftUpLeg[0], L.joints.LeftUpLeg[1], L.joints.LeftUpLeg[2]];
    const knee: Vec3 = [side * L.joints.LeftLeg[0], L.joints.LeftLeg[1], L.joints.LeftLeg[2]];
    const ankle: Vec3 = [side * L.joints.LeftFoot[0], L.joints.LeftFoot[1], L.joints.LeftFoot[2]];
    // One leg per garment: thigh and calf as separate capsules so the trouser
    // follows the calf mass, and a half-hip cap that stops at the centre line.
    const upperEnd: Vec3 = spec.id === 'shorts'
      ? [hip[0] + (knee[0] - hip[0]) * 0.45, hip[1] + (knee[1] - hip[1]) * 0.45, hip[2] + (knee[2] - hip[2]) * 0.45]
      : [knee[0], knee[1] + H * 0.01, knee[2]];
    const thigh = capsuleSdf(hip, upperEnd, legRadius);
    const lower = capsuleSdf([knee[0], knee[1] + H * 0.01, knee[2]], [ankle[0], hem, ankle[2]], legRadius * 0.86);
    const capCentre: Vec3 = [side * L.hipHalf * 0.5, (top + L.crotchY) * 0.5, 0];
    const cap = boxSdf(capCentre, [L.hipHalf * 0.62, (top - L.crotchY) * 0.5 + H * 0.01, L.hipDepth * 1.15], H * 0.02);
    const mask = (x: number, y: number, z: number) => {
      let d = Math.min(cap(x, y, z), thigh(x, y, z));
      if (spec.id !== 'shorts') d = Math.min(d, lower(x, y, z));
      return d;
    };
    return { sdf: mask, bounds: { min: [-half * 1.5, hem - H * 0.03, -L.hipDepth * 1.6], max: [half * 1.5, top + H * 0.02, L.hipDepth * 1.6] } };
  }

  // Shoes are generated from the foot fields, not the body.
  const foot = buildFoot(p, L, 1);
  return {
    sdf: (x, y, z) => {
      let d = 1e3;
      for (const b of foot.blobs) {
        if (x < b.min[0] || x > b.max[0] || y < b.min[1] || y > b.max[1] || z < b.min[2] || z > b.max[2]) continue;
        d = Math.min(d, b.sdf(x, y, z));
      }
      return d;
    },
    bounds: foot.bounds,
  };
}

/**
 * Build the field for one garment: the body pushed out by the fabric thickness,
 * intersected with the garment region.
 */
export function garmentField(p: CharacterParams, L: Landmarks, spec: GarmentSpec, cells: number): { field: SDFField; color: string } {
  const region = regionMask(p, L, spec);
  const thickness = spec.thickness;

  if (spec.slot === 'shoes') {
    const field = new SDFField(region.bounds.min, region.bounds.max, cells);
    for (const side of [-1, 1] as const) {
      const foot = buildFoot(p, L, side);
      for (const b of foot.blobs) {
        const blob: Blob = { ...b, sdf: (x, y, z) => b.sdf(x, y, z) - thickness, blend: b.blend };
        field.add(blob);
      }
    }
    // Cut the shoe at the ankle so it reads as a shoe, not a cast.
    const cutY = L.ankleY + L.height * (spec.id === 'boots' ? 0.075 : 0.014);
    field.intersect((x, y, z) => y - cutY, region.bounds);
    // Open the sole flat.
    field.intersect((x, y, z) => -y, region.bounds);
    return { field, color: spec.color };
  }

  const body = bodyBlobs(p, L);
  const field = new SDFField(region.bounds.min, region.bounds.max, cells);
  for (const b of body) {
    const blob: Blob = { ...b, sdf: (x, y, z) => b.sdf(x, y, z) - thickness };
    field.add(blob);
  }
  field.intersect(region.sdf, region.bounds);
  return { field, color: spec.color };
}

export function garmentSpecs(p: CharacterParams): GarmentSpec[] {
  const specs: GarmentSpec[] = [];
  const o = p.outfit;
  if (o.top !== 'none') {
    const thickness = o.top === 'hoodie' ? 0.016 : 0.008;
    specs.push({ slot: 'top', id: o.top, color: o.topColor, thickness });
  }
  if (o.outer !== 'none') {
    specs.push({ slot: 'outer', id: o.outer, color: o.outerColor, thickness: 0.026 });
  }
  if (o.bottom !== 'none') {
    if (o.bottom === 'skirt') {
      specs.push({ slot: 'bottom', id: o.bottom, color: o.bottomColor, thickness: 0.012 });
    } else {
      specs.push({ slot: 'bottom', id: o.bottom, color: o.bottomColor, thickness: 0.012, side: -1 });
      specs.push({ slot: 'bottom', id: o.bottom, color: o.bottomColor, thickness: 0.012, side: 1 });
    }
  }
  if (o.shoes !== 'none') {
    specs.push({ slot: 'shoes', id: o.shoes, color: o.shoesColor, thickness: 0.010 });
  }
  return specs;
}
