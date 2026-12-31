/**
 * Skeleton and automatic skinning.
 *
 * The rig is a standard humanoid hierarchy using the names game engines and
 * animation libraries expect (Hips, Spine, Spine1, Spine2, Neck, Head,
 * LeftArm/LeftForeArm/LeftHand, LeftUpLeg/LeftLeg/LeftFoot/LeftToeBase, mirrored
 * for the right), so an exported GLB retargets without renaming.
 *
 * Weights are computed from the distance of each vertex to each bone segment:
 * inverse-distance to the power of four, the four strongest bones kept, then
 * normalised. It is the classic approximation of heat-diffusion weighting and
 * it behaves well on a closed body surface.
 */

import * as THREE from 'three';
import { JointName, Landmarks } from './anatomy';

const PARENT: Record<JointName, JointName | null> = {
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

export const JOINT_ORDER: JointName[] = [
  'Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head',
  'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand',
  'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand',
  'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase',
  'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase',
];

export interface Rig {
  root: THREE.Bone;
  bones: Record<JointName, THREE.Bone>;
  /** Bone segments in bind-pose world space, for weight painting. */
  segments: { name: JointName; a: THREE.Vector3; b: THREE.Vector3; radius: number }[];
}

export function buildRig(L: Landmarks): Rig {
  const bones = {} as Record<JointName, THREE.Bone>;
  for (const name of JOINT_ORDER) {
    const b = new THREE.Bone();
    b.name = name;
    bones[name] = b;
  }
  const root = bones.Hips;
  root.position.set(...L.joints.Hips);
  for (const name of JOINT_ORDER) {
    const parent = PARENT[name];
    if (!parent) continue;
    const j = L.joints[name];
    const pj = L.joints[parent];
    bones[parent].add(bones[name]);
    bones[name].position.set(j[0] - pj[0], j[1] - pj[1], j[2] - pj[2]);
  }
  root.updateMatrixWorld(true);

  // Bone segments used for weighting: from a bone to each of its children,
  // with an extra tip for leaves.
  const segments: Rig['segments'] = [];
  const radiusFor = (name: JointName): number => {
    const H = L.height;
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
    return H * 0.075;
  };

  for (const name of JOINT_ORDER) {
    const children = JOINT_ORDER.filter((c) => PARENT[c] === name);
    const a = new THREE.Vector3(...L.joints[name]);
    if (children.length === 0) {
      const parentName = PARENT[name]!;
      const p = new THREE.Vector3(...L.joints[parentName]);
      const dir = a.clone().sub(p).normalize();
      const tip = a.clone().addScaledVector(dir, L.height * 0.04);
      segments.push({ name, a, b: tip, radius: radiusFor(name) });
    }
    for (const c of children) {
      const b = new THREE.Vector3(...L.joints[c]);
      segments.push({ name, a, b, radius: radiusFor(name) });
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
      const w = 1 / Math.pow(d + seg.radius * 0.35 + 1e-4, 4);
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
