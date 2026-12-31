/**
 * Skeleton and automatic skinning.
 *
 * The rig is a standard humanoid hierarchy using the names game engines and
 * animation libraries expect (Hips, Spine, Spine1, Spine2, Neck, Head,
 * LeftArm/LeftForeArm/LeftHand, LeftUpLeg/LeftLeg/LeftFoot/LeftToeBase, mirrored
 * for the right), extended with three joints per finger on both hands and a
 * small face chain (jaw, eyes, brows, upper lids, lips, lip corners) parented to
 * the head. Finger and face joints are static unless an animation drives them.
 *
 * Weights are computed from the distance of each vertex to each bone segment:
 * inverse-distance to the power of four, the four strongest bones kept, then
 * normalised. It is the classic approximation of heat-diffusion weighting and
 * it behaves well on a closed body surface.
 */

import * as THREE from 'three';
import { Landmarks } from './anatomy';

export type SideName = 'Left' | 'Right';
export type FingerName = 'Thumb' | 'Index' | 'Middle' | 'Ring' | 'Pinky';

export type BaseJointName =
  | 'Hips' | 'Spine' | 'Spine1' | 'Spine2' | 'Neck' | 'Head'
  | 'LeftShoulder' | 'LeftArm' | 'LeftForeArm' | 'LeftHand'
  | 'RightShoulder' | 'RightArm' | 'RightForeArm' | 'RightHand'
  | 'LeftUpLeg' | 'LeftLeg' | 'LeftFoot' | 'LeftToeBase'
  | 'RightUpLeg' | 'RightLeg' | 'RightFoot' | 'RightToeBase';

export type FingerJointName = `${SideName}Hand${FingerName}${1 | 2 | 3}`;

export type FaceJointName =
  | 'Jaw' | 'LeftEye' | 'RightEye'
  | 'LeftBrow' | 'RightBrow'
  | 'LeftUpperLid' | 'RightUpperLid'
  | 'LipUpper' | 'LipLower'
  | 'LeftLipCorner' | 'RightLipCorner';

export type JointName = BaseJointName | FingerJointName | FaceJointName;

export const BASE_JOINTS: BaseJointName[] = [
  'Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head',
  'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand',
  'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand',
  'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase',
  'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase',
];

export const FACE_JOINTS: FaceJointName[] = [
  'Jaw', 'LeftEye', 'RightEye', 'LeftBrow', 'RightBrow',
  'LeftUpperLid', 'RightUpperLid', 'LipUpper', 'LipLower',
  'LeftLipCorner', 'RightLipCorner',
];

const FINGERS: FingerName[] = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'];
const SIDES: SideName[] = ['Left', 'Right'];

export const FINGER_JOINTS: FingerJointName[] = SIDES.flatMap((side) =>
  FINGERS.flatMap((finger) => [1, 2, 3].map((i) => `${side}Hand${finger}${i}` as FingerJointName)),
);

const BASE_PARENT: Record<BaseJointName, BaseJointName | null> = {
  Hips: null,
  Spine: 'Hips',
  Spine1: 'Spine',
  Spine2: 'Spine1',
  Neck: 'Spine2',
  Head: 'Neck',
  LeftShoulder: 'Spine2',
  LeftArm: 'LeftShoulder',
  LeftForeArm: 'LeftArm',
  LeftHand: 'LeftForeArm',
  RightShoulder: 'Spine2',
  RightArm: 'RightShoulder',
  RightForeArm: 'RightArm',
  RightHand: 'RightForeArm',
  LeftUpLeg: 'Hips',
  LeftLeg: 'LeftUpLeg',
  LeftFoot: 'LeftLeg',
  LeftToeBase: 'LeftFoot',
  RightUpLeg: 'Hips',
  RightLeg: 'RightUpLeg',
  RightFoot: 'RightLeg',
  RightToeBase: 'RightFoot',
};

function parentOf(name: JointName): JointName | null {
  if (name in BASE_PARENT) return BASE_PARENT[name as BaseJointName];
  if ((FACE_JOINTS as string[]).includes(name)) return 'Head';
  const match = /^(Left|Right)Hand(Thumb|Index|Middle|Ring|Pinky)([123])$/.exec(name);
  if (match) {
    const [, side, finger, index] = match;
    if (index === '1') return `${side}Hand` as JointName;
    return `${side}Hand${finger}${Number(index) - 1}` as JointName;
  }
  return null;
}

export const JOINT_ORDER: JointName[] = [...BASE_JOINTS, ...FINGER_JOINTS, ...FACE_JOINTS];

export interface Rig {
  root: THREE.Bone;
  bones: Record<string, THREE.Bone>;
  /** Bone segments in bind-pose world space, for weight painting. */
  segments: { name: JointName; a: THREE.Vector3; b: THREE.Vector3; radius: number }[];
}

function radiusFor(name: JointName, L: Landmarks): number {
  const H = L.height;
  if (name.includes('Hand') && /\d$/.test(name)) return H * 0.009;
  if (name.startsWith('LeftHand') || name.startsWith('RightHand')) return H * 0.03;
  if (name.includes('ForeArm')) return H * 0.024;
  if (name.startsWith('LeftArm') || name.startsWith('RightArm')) return H * 0.03;
  if (name.startsWith('LeftShoulder') || name.startsWith('RightShoulder')) return H * 0.05;
  if (name.includes('UpLeg')) return H * 0.055;
  if (name === 'LeftLeg' || name === 'RightLeg') return H * 0.045;
  if (name.includes('Foot') || name.includes('Toe')) return H * 0.03;
  if (name === 'Head') return H * 0.09;
  if (name === 'Neck') return H * 0.035;
  if (name === 'Hips') return H * 0.09;
  if ((FACE_JOINTS as string[]).includes(name)) return H * 0.006;
  return H * 0.075;
}

/**
 * Build the rig. Base joints come from the landmarks; finger and face joints
 * come from the geometry that owns them, so bones and mesh cannot drift apart.
 */
export function buildRig(L: Landmarks, extra: Record<string, [number, number, number]> = {}): Rig {
  const bones = {} as Record<string, THREE.Bone>;
  const positions: Record<string, THREE.Vector3> = {};
  for (const name of BASE_JOINTS) positions[name] = new THREE.Vector3(...L.joints[name]);
  for (const [name, p] of Object.entries(extra)) positions[name] = new THREE.Vector3(p[0], p[1], p[2]);

  for (const name of JOINT_ORDER) {
    if (!positions[name]) continue;
    const b = new THREE.Bone();
    b.name = name;
    bones[name] = b;
  }

  const root = bones.Hips;
  root.position.copy(positions.Hips);
  for (const name of JOINT_ORDER) {
    const parent = parentOf(name);
    if (!parent || !bones[parent] || !bones[name]) continue;
    bones[parent].add(bones[name]);
    bones[name].position.copy(positions[name]).sub(positions[parent]);
  }
  root.updateMatrixWorld(true);

  const segments: Rig['segments'] = [];
  for (const name of JOINT_ORDER) {
    if (!positions[name]) continue;
    const children = JOINT_ORDER.filter((c) => parentOf(c) === name && positions[c]);
    const a = positions[name];
    if (children.length === 0) {
      const parent = parentOf(name);
      const p = parent ? positions[parent] : a;
      const dir = a.clone().sub(p);
      if (dir.lengthSq() < 1e-12) continue;
      dir.normalize();
      const tip = a.clone().addScaledVector(dir, L.height * 0.03);
      segments.push({ name, a, b: tip, radius: radiusFor(name, L) });
    }
    for (const c of children) {
      segments.push({ name, a, b: positions[c], radius: radiusFor(name, L) });
    }
  }

  return { root, bones, segments };
}

function distanceToSegment(p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3): number {
  const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
  const apx = p.x - a.x, apy = p.y - a.y, apz = p.z - a.z;
  const denom = abx * abx + aby * aby + abz * abz;
  let t = denom > 0 ? (apx * abx + apy * aby + apz * abz) / denom : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const dx = apx - abx * t, dy = apy - aby * t, dz = apz - abz * t;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/**
 * Build skin indices and weights for a mesh. Returns four influences per
 * vertex, matching the standard glTF layout.
 */
export function computeSkin(
  geometry: THREE.BufferGeometry,
  rig: Rig,
  boneIndexOf: (name: JointName) => number,
): { skinIndices: Float32Array; skinWeights: Float32Array } {
  const position = geometry.getAttribute('position') as THREE.BufferAttribute;
  const count = position.count;
  const skinIndices = new Float32Array(count * 4);
  const skinWeights = new Float32Array(count * 4);
  const p = new THREE.Vector3();
  const segs = rig.segments;
  const best = new Array(4).fill(0);
  const bestW = new Array(4).fill(0);

  for (let i = 0; i < count; i++) {
    p.fromBufferAttribute(position, i);
    best.fill(-1);
    bestW.fill(0);
    for (let s = 0; s < segs.length; s++) {
      const seg = segs[s];
      const d = distanceToSegment(p, seg.a, seg.b);
      const w = 1 / Math.pow(d + seg.radius * 0.9 + 1e-4, 2);
      for (let k = 0; k < 4; k++) {
        if (w > bestW[k]) {
          for (let m = 3; m > k; m--) {
            bestW[m] = bestW[m - 1];
            best[m] = best[m - 1];
          }
          bestW[k] = w;
          best[k] = s;
          break;
        }
      }
    }
    let sum = 0;
    for (let k = 0; k < 4; k++) sum += bestW[k];
    for (let k = 0; k < 4; k++) {
      const segIdx = best[k];
      skinIndices[i * 4 + k] = segIdx >= 0 ? boneIndexOf(segs[segIdx].name) : 0;
      skinWeights[i * 4 + k] = sum > 0 ? bestW[k] / sum : k === 0 ? 1 : 0;
    }
  }

  return { skinIndices, skinWeights };
}
