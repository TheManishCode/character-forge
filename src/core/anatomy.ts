/**
 * Anatomy: turns the parameter object into landmarks, a joint layout and the
 * implicit primitives that make up the torso and limbs.
 *
 * Proportions follow standard adult anthropometric ratios expressed as
 * fractions of stature (head height H/7.5, acromion 0.815 H, crotch 0.47 H,
 * knee 0.285 H and so on). The parameters move those ratios; they do not
 * replace them, which is what keeps an edited character looking like a person.
 */

import { Blob, sdCapsule, sdEllipsoid, sdRoundCone, Vec3 } from './sdf';
import { CharacterParams } from './params';

export type BodyJointName =
  | 'Hips' | 'Spine' | 'Spine1' | 'Spine2' | 'Neck' | 'Head'
  | 'LeftShoulder' | 'LeftArm' | 'LeftForeArm' | 'LeftHand'
  | 'RightShoulder' | 'RightArm' | 'RightForeArm' | 'RightHand'
  | 'LeftUpLeg' | 'LeftLeg' | 'LeftFoot' | 'LeftToeBase'
  | 'RightUpLeg' | 'RightLeg' | 'RightFoot' | 'RightToeBase';

export interface Landmarks {
  height: number;
  headHeight: number;
  headCentre: Vec3;
  chinY: number;
  crownY: number;
  shoulderY: number;
  hipY: number;
  crotchY: number;
  kneeY: number;
  ankleY: number;
  shoulderHalf: number;
  hipHalf: number;
  waistHalf: number;
  chestHalf: number;
  chestDepth: number;
  waistDepth: number;
  hipDepth: number;
  limbR: number;
  joints: Record<BodyJointName, Vec3>;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export function computeLandmarks(p: CharacterParams): Landmarks {
  const H = p.height;
  const male = p.sex;
  const headHeight = (H / lerp(7.6, 7.45, male)) * p.headScale;
  const crownY = H;
  const chinY = H - headHeight;
  const headCentre: Vec3 = [0, chinY + headHeight * 0.52, 0.006 * H];

  const torsoScale = p.torsoLength;
  const shoulderY = H * 0.815 * lerp(1, torsoScale, 0.85);
  const hipY = H * 0.53 * lerp(1, torsoScale, 0.4);
  const crotchY = H * 0.47 * lerp(1, torsoScale, 0.4);
  const kneeY = H * 0.285;
  const ankleY = H * 0.048;

  const shoulderHalf = H * lerp(0.108, 0.122, male) * (0.86 + 0.28 * p.shoulderWidth) * (1 + 0.05 * p.muscle);
  const hipHalf = H * lerp(0.098, 0.088, male) * (0.86 + 0.28 * p.hipWidth) * (1 + 0.12 * p.build);
  const chestHalf = H * lerp(0.098, 0.104, male) * (0.9 + 0.2 * p.build) * (1 + 0.06 * p.muscle);
  const waistHalf = H * (lerp(0.072, 0.083, p.build) + 0.012 * p.muscle) * lerp(1, 0.96, male);
  const chestDepth = H * (0.082 + 0.055 * p.build) * lerp(1, 1.04, male);
  const waistDepth = H * (0.068 + 0.06 * p.build);
  const hipDepth = H * (0.078 + 0.055 * p.build) * lerp(1.04, 1, male);

  const armLen = p.limbLength;
  const shoulderJointX = shoulderHalf * 0.86;
  const upperArm = H * 0.186 * armLen;
  const foreArm = H * 0.146 * armLen;
  const abduct = 0.2; // radians out from vertical, an A-pose
  const armDrop = Math.cos(abduct);

  const lShoulder: Vec3 = [shoulderJointX, shoulderY - H * 0.012, 0];
  const lElbow: Vec3 = [
    lShoulder[0] + Math.sin(abduct) * upperArm * 1.15,
    lShoulder[1] - upperArm * armDrop,
    lShoulder[2] - 0.012 * H,
  ];
  const lWrist: Vec3 = [
    lElbow[0] + Math.sin(abduct) * foreArm * 1.1,
    lElbow[1] - foreArm * armDrop,
    lElbow[2] + 0.018 * H,
  ];
  const lHandEnd: Vec3 = [lWrist[0] + 0.012 * H, lWrist[1] - H * 0.055, lWrist[2] + 0.012 * H];

  const legLen = p.limbLength;
  const hipJointX = hipHalf * 0.52;
  const lHipJoint: Vec3 = [hipJointX, hipY - H * 0.012, 0];
  const lKnee: Vec3 = [hipJointX * 1.02, kneeY, H * 0.008];
  const lAnkle: Vec3 = [hipJointX * 0.96, ankleY, 0];

  const mirror = (v: Vec3): Vec3 => [-v[0], v[1], v[2]];

  const joints: Record<BodyJointName, Vec3> = {
    Hips: [0, hipY, 0],
    Spine: [0, lerp(hipY, shoulderY, 0.22), 0],
    Spine1: [0, lerp(hipY, shoulderY, 0.48), 0],
    Spine2: [0, lerp(hipY, shoulderY, 0.78), 0],
    Neck: [0, shoulderY + H * 0.008, 0],
    Head: [0, chinY + headHeight * 0.16, 0],
    LeftShoulder: lShoulder,
    LeftArm: [lShoulder[0] + 0.02 * H, lShoulder[1] - 0.012 * H, 0],
    LeftForeArm: lElbow,
    LeftHand: lWrist,
    RightShoulder: mirror(lShoulder),
    RightArm: mirror([lShoulder[0] + 0.02 * H, lShoulder[1] - 0.012 * H, 0]),
    RightForeArm: mirror(lElbow),
    RightHand: mirror(lWrist),
    LeftUpLeg: lHipJoint,
    LeftLeg: lKnee,
    LeftFoot: lAnkle,
    LeftToeBase: [lAnkle[0], ankleY * 0.35, lAnkle[2] + H * 0.055],
    RightUpLeg: mirror(lHipJoint),
    RightLeg: mirror(lKnee),
    RightFoot: mirror(lAnkle),
    RightToeBase: mirror([lAnkle[0], ankleY * 0.35, lAnkle[2] + H * 0.055]),
  };

  return {
    height: H, headHeight, headCentre, chinY, crownY, shoulderY, hipY, crotchY, kneeY, ankleY,
    shoulderHalf, hipHalf, waistHalf, chestHalf, chestDepth, waistDepth, hipDepth,
    limbR: H * 0.021, joints,
  };
}

/** Torso, neck and limbs. The head, hands and feet are separate fine fields. */
export function bodyBlobs(p: CharacterParams, L: Landmarks): Blob[] {
  const H = L.height;
  const male = p.sex;
  const blobs: Blob[] = [];
  const k = H * 0.028;

  const add = (sdf: Blob['sdf'], min: Vec3, max: Vec3, blend = k, subtract = false) =>
    blobs.push({ sdf, min, max, blend, subtract });
  const around = (c: Vec3, r: Vec3, m = 0): { min: Vec3; max: Vec3 } => ({
    min: [c[0] - r[0] - m, c[1] - r[1] - m, c[2] - r[2] - m],
    max: [c[0] + r[0] + m, c[1] + r[1] + m, c[2] + r[2] + m],
  });

  // Pelvis and seat.
  const pelvisY = lerp(L.hipY, L.crotchY, 0.35);
  const pelvisR: Vec3 = [L.hipHalf, H * 0.075, L.hipDepth * 0.62];
  add(sdEllipsoid(0, pelvisY, 0, pelvisR[0], pelvisR[1], pelvisR[2]), ...Object.values(around([0, pelvisY, 0], pelvisR)) as [Vec3, Vec3], k);
  for (const s of [-1, 1]) {
    const seat: Vec3 = [s * L.hipHalf * 0.5, L.crotchY + H * 0.045, -L.hipDepth * 0.46];
    const r: Vec3 = [L.hipHalf * 0.5, H * 0.045, L.hipDepth * 0.42];
    const b = around(seat, r);
    add(sdEllipsoid(seat[0], seat[1], seat[2], r[0], r[1], r[2]), b.min, b.max, k * 0.8);
  }

  // Waist and ribcage.
  const waistY = lerp(L.hipY, L.shoulderY, 0.36);
  const waistR: Vec3 = [L.waistHalf, H * 0.09, L.waistDepth * 0.62];
  add(sdEllipsoid(0, waistY, 0, waistR[0], waistR[1], waistR[2]), ...Object.values(around([0, waistY, 0], waistR)) as [Vec3, Vec3], k);

  const chestY = lerp(L.hipY, L.shoulderY, 0.72);
  const chestR: Vec3 = [L.chestHalf, H * 0.085, L.chestDepth * 0.62];
  add(sdEllipsoid(0, chestY, 0.004 * H, chestR[0], chestR[1], chestR[2]), ...Object.values(around([0, chestY, 0], chestR)) as [Vec3, Vec3], k);

  // Pectorals / breasts: one blended pair driven by sex, build and muscle.
  const bustY = lerp(L.hipY, L.shoulderY, 0.68);
  const bustSize = (1 - male) * (0.028 + 0.03 * (1 - p.muscle)) + male * 0.008;
  for (const s of [-1, 1]) {
    const c: Vec3 = [s * L.chestHalf * 0.42, bustY, L.chestDepth * 0.46];
    const r: Vec3 = [L.chestHalf * (male > 0.5 ? 0.34 : 0.30), H * bustSize, H * (bustSize * 1.25)];
    const b = around(c, r);
    add(sdEllipsoid(c[0], c[1], c[2], r[0], r[1], r[2]), b.min, b.max, k * 1.1);
  }

  // Trapezius wedge from chest to neck.
  const trap: Vec3 = [0, L.shoulderY + H * 0.012, -H * 0.004];
  const trapR: Vec3 = [L.shoulderHalf * 0.72, H * 0.03, L.chestDepth * 0.42];
  add(sdEllipsoid(trap[0], trap[1], trap[2], trapR[0], trapR[1], trapR[2]), ...Object.values(around(trap, trapR)) as [Vec3, Vec3], k * 1.4);

  // Neck.
  const neckTop = L.chinY + H * 0.012;
  const neckR = H * 0.032 * (0.94 + 0.12 * p.muscle) * (1 + 0.05 * male);
  const neckA: Vec3 = [0, L.shoulderY - H * 0.006, -H * 0.004];
  const neckB: Vec3 = [0, neckTop, -H * 0.002];
  add(sdCapsule(neckA, neckB, neckR), [-(neckR * 2), neckA[1] - neckR * 2, -(neckR * 2)], [neckR * 2, neckB[1] + neckR * 2, neckR * 2], k);

  for (const side of [-1, 1] as const) {
    const J = (name: BodyJointName): Vec3 => {
      const j = L.joints[name];
      return [j[0] * (side < 0 ? 1 : 1), j[1], j[2]];
    };
    const S: Vec3 = [side * L.joints.LeftArm[0], L.joints.LeftArm[1], L.joints.LeftArm[2]];
    const E: Vec3 = [side * L.joints.LeftForeArm[0], L.joints.LeftForeArm[1], L.joints.LeftForeArm[2]];
    const W: Vec3 = [side * L.joints.LeftHand[0], L.joints.LeftHand[1], L.joints.LeftHand[2]];

    // Deltoid cap.
    const deltR = H * (0.031 + 0.012 * p.muscle);
    const delt: Vec3 = [side * L.shoulderHalf * 0.92, L.shoulderY - H * 0.018, 0];
    add(sdEllipsoid(delt[0], delt[1], delt[2], deltR * 1.15, deltR, deltR * 1.1), ...Object.values(around(delt, [deltR * 1.4, deltR * 1.4, deltR * 1.4])) as [Vec3, Vec3], k);

    const upperR = H * (0.030 + 0.011 * p.muscle) * (1 + 0.10 * p.build);
    const elbowR = H * 0.026 * (1 + 0.08 * p.build);
    const wristR = H * 0.0175 * (1 + 0.06 * p.build);
    add(sdRoundCone(S, E, upperR, elbowR),
      [Math.min(S[0], E[0]) - upperR * 1.6, E[1] - upperR * 1.6, -upperR * 1.6],
      [Math.max(S[0], E[0]) + upperR * 1.6, S[1] + upperR * 1.6, upperR * 1.6], k);
    add(sdRoundCone(E, W, elbowR * 0.94, wristR),
      [Math.min(E[0], W[0]) - elbowR * 1.6, W[1] - elbowR * 1.6, -elbowR * 1.6],
      [Math.max(E[0], W[0]) + elbowR * 1.6, E[1] + elbowR * 1.6, elbowR * 1.6], k);

    // Legs.
    const HJ: Vec3 = [side * L.joints.LeftUpLeg[0], L.joints.LeftUpLeg[1], L.joints.LeftUpLeg[2]];
    const KN: Vec3 = [side * L.joints.LeftLeg[0], L.joints.LeftLeg[1], L.joints.LeftLeg[2]];
    const AN: Vec3 = [side * L.joints.LeftFoot[0], L.joints.LeftFoot[1], L.joints.LeftFoot[2]];
    const thighR = H * (0.052 + 0.016 * p.build + 0.008 * p.muscle) * lerp(0.94, 1.04, male);
    const kneeR = H * 0.036 * (1 + 0.1 * p.build);
    const calfR = H * (0.034 + 0.008 * p.muscle) * (1 + 0.08 * p.build);
    const ankleR = H * 0.020 * (1 + 0.05 * p.build);
    add(sdRoundCone(HJ, KN, thighR, kneeR),
      [Math.min(HJ[0], KN[0]) - thighR * 1.5, KN[1] - thighR * 1.5, -thighR * 1.5],
      [Math.max(HJ[0], KN[0]) + thighR * 1.5, HJ[1] + thighR * 1.5, thighR * 1.5], k * 1.2);
    // Calf mass sits behind the shin line.
    const calfC: Vec3 = [KN[0], lerp(KN[1], AN[1], 0.42), KN[2] - H * 0.008];
    add(sdEllipsoid(calfC[0], calfC[1], calfC[2], calfR, H * 0.075, calfR * 0.92),
      ...Object.values(around(calfC, [calfR * 1.4, H * 0.09, calfR * 1.4])) as [Vec3, Vec3], k);
    add(sdRoundCone([KN[0], KN[1], KN[2]], [AN[0], AN[1] + H * 0.004, AN[2]], kneeR * 0.9, ankleR),
      [Math.min(KN[0], AN[0]) - kneeR * 1.4, AN[1] - kneeR * 1.4, -kneeR * 1.4],
      [Math.max(KN[0], AN[0]) + kneeR * 1.4, KN[1] + kneeR * 1.4, kneeR * 1.4], k);
    void J;
  }

  return blobs;
}

/** Bounding box for the whole body field, including room for the head overlap. */
export function bodyBounds(p: CharacterParams, L: Landmarks): { min: Vec3; max: Vec3 } {
  const reach = L.shoulderHalf + L.height * 0.14;
  return {
    min: [-reach, -0.02, -L.chestDepth - L.height * 0.06],
    max: [reach, L.chinY + L.height * 0.03, L.chestDepth + L.height * 0.08],
  };
}
