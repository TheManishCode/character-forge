/**
 * Hands and feet. They are generated as their own fine fields because fingers
 * and toes need a voxel size the whole body grid cannot afford.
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

export function buildHand(p: CharacterParams, L: Landmarks, side: -1 | 1): Extremity {
  const H = L.height;
  const elbow: Vec3 = [side * L.joints.LeftForeArm[0], L.joints.LeftForeArm[1], L.joints.LeftForeArm[2]];
  const wrist: Vec3 = [side * L.joints.LeftHand[0], L.joints.LeftHand[1], L.joints.LeftHand[2]];
  const u = norm(sub(wrist, elbow));                    // down the arm
  const fwd: Vec3 = [0, 0, 1];
  const sideAxis = norm(cross(fwd, u));                 // across the palm

  const handLen = H * 0.098 * p.limbLength;
  const palmLen = handLen * 0.52;
  const palmW = handLen * 0.40 * (1 + 0.10 * p.muscle);
  const palmT = handLen * 0.20;

  const blobs: Blob[] = [];
  const add = (sdf: Blob['sdf'], min: Vec3, max: Vec3, blend = H * 0.004) =>
    blobs.push({ sdf, min, max, blend });

  const palmCentre = add3(wrist, mul(u, palmLen * 0.5));
  const reach = handLen * 1.2;
  const palmBox = { min: sub(palmCentre, [reach, reach, reach]), max: add3(palmCentre, [reach, reach, reach]) };
  add(sdEllipsoid(palmCentre[0], palmCentre[1], palmCentre[2], palmT, palmLen * 0.55, palmW * 0.55, 0, 0), palmBox.min, palmBox.max, H * 0.006);

  // Four fingers, slightly curled and splayed.
  const fingerBase = add3(wrist, mul(u, palmLen * 0.92));
  const lens = [0.42, 0.47, 0.44, 0.36];
  const rads = [0.052, 0.055, 0.052, 0.046];
  for (let i = 0; i < 4; i++) {
    const spread = (i - 1.5) * 0.055;
    const root = add3(fingerBase, add3(mul(sideAxis, spread * handLen), mul(fwd, -0.006 * H)));
    const seg = handLen * lens[i];
    const dir = norm(add3(mul(u, 0.92), add3(mul(sideAxis, spread * 0.9), mul(fwd, 0.10))));
    const mid = add3(root, mul(dir, seg * 0.55));
    const tip = add3(root, mul(dir, seg));
    const r = handLen * rads[i];
    add(sdRoundCone(root, mid, r, r * 0.92), sub(root, [r * 3, r * 3, r * 3]), add3(tip, [r * 3, r * 3, r * 3]));
    const curlDir = norm(add3(mul(dir, 0.72), mul(fwd, 0.55)));
    const tipEnd = add3(mid, mul(curlDir, seg * 0.5));
    add(sdRoundCone(mid, tipEnd, r * 0.92, r * 0.72), sub(mid, [r * 3, r * 3, r * 3]), add3(tipEnd, [r * 3, r * 3, r * 3]));
  }

  // Thumb, off the palm's inner edge.
  const thumbRoot = add3(wrist, add3(mul(u, palmLen * 0.30), mul(sideAxis, -palmW * 0.52)));
  const thumbDir = norm(add3(mul(u, 0.62), add3(mul(sideAxis, -0.62), mul(fwd, 0.42))));
  const thumbMid = add3(thumbRoot, mul(thumbDir, handLen * 0.22));
  const thumbTip = add3(thumbMid, mul(norm(add3(mul(thumbDir, 0.8), mul(fwd, 0.3))), handLen * 0.19));
  const tr = handLen * 0.062;
  add(sdRoundCone(thumbRoot, thumbMid, tr * 1.1, tr), sub(thumbRoot, [tr * 3, tr * 3, tr * 3]), add3(thumbMid, [tr * 3, tr * 3, tr * 3]));
  add(sdRoundCone(thumbMid, thumbTip, tr, tr * 0.82), sub(thumbMid, [tr * 3, tr * 3, tr * 3]), add3(thumbTip, [tr * 3, tr * 3, tr * 3]));

  const ext = handLen * 0.72;
  return {
    blobs,
    bounds: {
      min: sub(palmCentre, [ext, ext, ext]),
      max: add3(palmCentre, [ext, ext, ext]),
    },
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

  // Heel.
  const heel: Vec3 = [ankle[0], H * 0.032, ankle[2] - footLen * 0.26];
  add(sdEllipsoid(heel[0], heel[1], heel[2], footW, H * 0.032, footLen * 0.22), [heel[0] - footW * 2, 0, heel[2] - footLen * 0.5], [heel[0] + footW * 2, H * 0.09, heel[2] + footLen * 0.3]);

  // Instep wedge from ankle to ball.
  const ball: Vec3 = [ankle[0], H * 0.022, ankle[2] + footLen * 0.22];
  add(sdRoundCone([ankle[0], H * 0.062, ankle[2] - footLen * 0.10], ball, footW * 0.82, footW * 0.72),
    [ankle[0] - footW * 2, 0, ankle[2] - footLen * 0.4], [ankle[0] + footW * 2, H * 0.10, ball[2] + footLen * 0.2]);

  // Toe box and toes.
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

  // Ankle stub into the leg.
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
