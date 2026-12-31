/**
 * Hands and feet. They are generated as their own fine fields because fingers
 * and toes need a voxel size the whole body grid cannot afford.
 *
 * Each hand is described by a frame plus fifteen finger joints (three per
 * finger, thumb included), so the geometry and the rig are built from the same
 * numbers: knuckles are where the bones are, by construction.
 */

import { Blob, sdCapsule, sdEllipsoid, sdRoundCone, Vec3 } from './sdf';
import { CharacterParams } from './params';
import { Landmarks } from './anatomy';

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add3 = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
const norm = (a: Vec3): Vec3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

export interface Extremity {
  blobs: Blob[];
  bounds: { min: Vec3; max: Vec3 };
}

export const FINGER_NAMES = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'] as const;
type FingerName = (typeof FINGER_NAMES)[number];
type SideName = 'Left' | 'Right';

export interface HandFrame {
  wrist: Vec3;
  down: Vec3;
  across: Vec3;
  forward: Vec3;
  handLen: number;
  palmLen: number;
  palmW: number;
  palmT: number;
}

export interface FingerJointDef {
  name: string;
  parent: string;
  pos: Vec3;
}

export function handFrame(p: CharacterParams, L: Landmarks, side: -1 | 1): HandFrame {
  const H = L.height;
  const elbow: Vec3 = [side * L.joints.LeftForeArm[0], L.joints.LeftForeArm[1], L.joints.LeftForeArm[2]];
  const wrist: Vec3 = [side * L.joints.LeftHand[0], L.joints.LeftHand[1], L.joints.LeftHand[2]];
  const down = norm(sub(wrist, elbow));
  const forward: Vec3 = [0, 0, 1];
  const across = norm(cross(forward, down));
  const handLen = H * 0.098 * p.limbLength;
  return {
    wrist,
    down,
    across,
    forward,
    handLen,
    palmLen: handLen * 0.52,
    palmW: handLen * 0.355 * (1 + 0.1 * p.muscle),
    palmT: handLen * 0.20,
  };
}

/** Fifteen finger joints in world space, three per finger, thumb included. */
export function handJoints(p: CharacterParams, L: Landmarks, side: -1 | 1): FingerJointDef[] {
  const f = handFrame(p, L, side);
  const sideName: SideName = side > 0 ? 'Left' : 'Right';
  const out: FingerJointDef[] = [];

  // Palm frame: down the arm, across the palm, forward out of the palm.
  const knuckleLine = add3(f.wrist, mul(f.down, f.palmLen * 0.98));
  const totalLens = [0.44, 0.48, 0.45, 0.36];
  const spreads = [-1.5, -0.5, 0.5, 1.5];

  const push = (finger: FingerName, idx: number, pos: Vec3) => {
    const parent = idx === 1 ? `${sideName}Hand` : `${sideName}Hand${finger}${idx - 1}`;
    out.push({ name: `${sideName}Hand${finger}${idx}`, parent, pos });
  };

  for (let i = 0; i < 4; i++) {
    const finger = (['Index', 'Middle', 'Ring', 'Pinky'] as const)[i];
    const s = spreads[i];
    const fingerLen = f.handLen * totalLens[i];
    const base = add3(knuckleLine, add3(mul(f.across, s * f.handLen * 0.058), mul(f.forward, -0.004 * f.handLen)));
    const d1 = norm(add3(f.down, add3(mul(f.across, s * 0.10), mul(f.forward, 0.10))));
    const d2 = norm(add3(mul(f.down, 0.80), add3(mul(f.across, s * 0.12), mul(f.forward, 0.52))));
    const d3 = norm(add3(mul(f.down, 0.52), add3(mul(f.across, s * 0.12), mul(f.forward, 0.84))));
    const p1 = base;
    const p2 = add3(p1, mul(d1, fingerLen * 0.42));
    const p3 = add3(p2, mul(d2, fingerLen * 0.33));
    push(finger, 1, p1);
    push(finger, 2, p2);
    push(finger, 3, p3);
  }

  // Thumb: off the inner edge, angled across the palm.
  const thumbBase = add3(f.wrist, add3(mul(f.down, f.palmLen * 0.34), mul(f.across, -f.palmW * 0.56)));
  const t1 = norm(add3(mul(f.down, 0.58), add3(mul(f.across, -0.68), mul(f.forward, 0.44))));
  const t2 = norm(add3(mul(f.down, 0.46), add3(mul(f.across, -0.42), mul(f.forward, 0.78))));
  const t3 = norm(add3(mul(f.down, 0.30), add3(mul(f.across, -0.22), mul(f.forward, 0.93))));
  const thumbLen = f.handLen * 0.34;
  const q2 = add3(thumbBase, mul(t1, thumbLen * 0.45));
  const q3 = add3(q2, mul(t2, thumbLen * 0.33));
  push('Thumb', 1, thumbBase);
  push('Thumb', 2, q2);
  push('Thumb', 3, q3);
  void t3;

  return out;
}

export function buildHand(p: CharacterParams, L: Landmarks, side: -1 | 1): Extremity {
  const f = handFrame(p, L, side);
  const joints = handJoints(p, L, side);
  const byName = new Map(joints.map((j) => [j.name, j.pos]));
  const sideName: SideName = side > 0 ? 'Left' : 'Right';

  const blobs: Blob[] = [];
  const add = (sdf: Blob['sdf'], min: Vec3, max: Vec3, blend = f.handLen * 0.013) =>
    blobs.push({ sdf, min, max, blend });

  const palmCentre = add3(f.wrist, mul(f.down, f.palmLen * 0.5));
  const reach = f.handLen * 0.8;
  // The palm is built along the hand's own axes: a slab across the knuckle
  // line, a body down from the wrist, and a taper joining them. Axis-aligned
  // ellipsoids put the hand in the wrong plane as soon as the arm angles out.
  const knuckleMid = add3(f.wrist, mul(f.down, f.palmLen * 0.92));
  const knuckleA = add3(knuckleMid, mul(f.across, f.palmW * 0.42));
  const knuckleB = add3(knuckleMid, mul(f.across, -f.palmW * 0.42));
  add(
    sdCapsule(knuckleA, knuckleB, f.palmT * 0.55),
    sub(palmCentre, [reach, reach, reach]),
    add3(palmCentre, [reach, reach, reach]),
    f.handLen * 0.03,
  );
  add(
    sdRoundCone(add3(f.wrist, mul(f.down, f.palmLen * 0.06)), knuckleMid, f.palmT * 0.85, f.palmT * 0.72),
    sub(palmCentre, [reach, reach, reach]),
    add3(palmCentre, [reach, reach, reach]),
    f.handLen * 0.03,
  );

  const baseRadii: Record<FingerName, number> = {
    Thumb: f.handLen * 0.048,
    Index: f.handLen * 0.040,
    Middle: f.handLen * 0.043,
    Ring: f.handLen * 0.040,
    Pinky: f.handLen * 0.034,
  };

  for (const finger of FINGER_NAMES) {
    const r0 = baseRadii[finger];
    const chain = [1, 2, 3].map((i) => byName.get(`${sideName}Hand${finger}${i}`)!);
    // Start inside the palm, then run joint to joint: the first chain point is
    // itself a joint, so a segment from it to itself would be degenerate.
    let prev = finger === 'Thumb'
      ? add3(f.wrist, mul(f.down, f.palmLen * 0.30))
      : knuckleMid;
    for (let i = 0; i < chain.length; i++) {
      const to = chain[i];
      if (Math.hypot(to[0] - prev[0], to[1] - prev[1], to[2] - prev[2]) < 1e-5) continue;
      const rA = r0 * (1 - i * 0.14);
      const rB = r0 * (1 - (i + 1) * 0.14);
      add(
        sdRoundCone(prev, to, rA, rB),
        sub(prev, [r0 * 4, r0 * 4, r0 * 4]),
        add3(to, [r0 * 4, r0 * 4, r0 * 4]),
        f.handLen * 0.03,
      );
      // Knuckle: a slight bulge at each joint, which is what reads as a hand.
      const kr = rA * 1.12;
      add(
        sdSphereAt(to, kr),
        sub(to, [kr * 2.2, kr * 2.2, kr * 2.2]),
        add3(to, [kr * 2.2, kr * 2.2, kr * 2.2]),
        f.handLen * 0.03,
      );
      prev = to;
    }
    // Fingertip pad.
    const tip = chain[2];
    const tipR = r0 * 0.62;
    add(sdSphereAt(tip, tipR), sub(tip, [tipR * 2, tipR * 2, tipR * 2]), add3(tip, [tipR * 2, tipR * 2, tipR * 2]), f.handLen * 0.04);
  }

  // Wrist stub into the forearm.
  const wristEnd = add3(f.wrist, mul(f.down, -f.handLen * 0.16));
  add(
    sdCapsule(wristEnd, add3(f.wrist, mul(f.down, f.handLen * 0.08)), f.palmT * 0.95),
    sub(wristEnd, [f.palmT * 3, f.palmT * 3, f.palmT * 3]),
    add3(f.wrist, [f.palmT * 3, f.palmT * 3, f.palmT * 3]),
    f.handLen * 0.03,
  );

  const ext = f.handLen * 0.78;
  return {
    blobs,
    bounds: {
      min: sub(palmCentre, [ext, ext, ext]),
      max: add3(palmCentre, [ext, ext, ext]),
    },
  };
}

function sdSphereAt(c: Vec3, r: number) {
  return (x: number, y: number, z: number) => {
    const dx = x - c[0], dy = y - c[1], dz = z - c[2];
    return Math.sqrt(dx * dx + dy * dy + dz * dz) - r;
  };
}

export function buildFoot(p: CharacterParams, L: Landmarks, side: -1 | 1): Extremity {
  const H = L.height;
  const ankle: Vec3 = [side * L.joints.LeftFoot[0], L.joints.LeftFoot[1], L.joints.LeftFoot[2]];
  const footLen = H * 0.152;
  const footW = H * 0.042 * (1 + 0.12 * p.build);

  const blobs: Blob[] = [];
  const add = (sdf: Blob['sdf'], min: Vec3, max: Vec3, blend = H * 0.012) =>
    blobs.push({ sdf, min, max, blend });

  const heel: Vec3 = [ankle[0], H * 0.032, ankle[2] - footLen * 0.26];
  add(sdEllipsoid(heel[0], heel[1], heel[2], footW, H * 0.032, footLen * 0.22), [heel[0] - footW * 2, 0, heel[2] - footLen * 0.5], [heel[0] + footW * 2, H * 0.09, heel[2] + footLen * 0.3]);

  const ball: Vec3 = [ankle[0], H * 0.022, ankle[2] + footLen * 0.22];
  add(sdRoundCone([ankle[0], H * 0.062, ankle[2] - footLen * 0.10], ball, footW * 0.82, footW * 0.72),
    [ankle[0] - footW * 2, 0, ankle[2] - footLen * 0.4], [ankle[0] + footW * 2, H * 0.10, ball[2] + footLen * 0.2]);

  const toes: Vec3 = [ankle[0], H * 0.016, ankle[2] + footLen * 0.40];
  add(sdEllipsoid(toes[0], toes[1], toes[2], footW * 0.86, H * 0.016, footLen * 0.14), [toes[0] - footW * 2, 0, toes[2] - footLen * 0.2], [toes[0] + footW * 2, H * 0.05, toes[2] + footLen * 0.2]);
  for (let i = 0; i < 5; i++) {
    const off = (i - 2) * footW * 0.34;
    const len = footLen * (i === 0 ? 0.10 : i === 4 ? 0.05 : 0.075);
    const r = footW * (i === 0 ? 0.30 : 0.22);
    const a: Vec3 = [ankle[0] + off, H * 0.014, toes[2] + footLen * 0.06];
    const b: Vec3 = [a[0], H * 0.013, a[2] + len];
    add(sdCapsule(a, b, r), [a[0] - r * 3, 0, a[2] - r * 3], [a[0] + r * 3, H * 0.05, b[2] + r * 3]);
  }

  add(sdCapsule([ankle[0], ankle[1] + H * 0.02, ankle[2] - footLen * 0.04], [ankle[0], H * 0.075, ankle[2] - footLen * 0.05], footW * 0.72),
    [ankle[0] - footW * 2, H * 0.02, ankle[2] - footLen * 0.3], [ankle[0] + footW * 2, H * 0.11, ankle[2] + footLen * 0.1]);

  return {
    blobs,
    bounds: {
      min: [ankle[0] - footW * 2.4, -0.005, ankle[2] - footLen * 0.6],
      max: [ankle[0] + footW * 2.4, H * 0.13, ankle[2] + footLen * 0.68],
    },
  };
}
