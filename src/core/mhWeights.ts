/**
 * MakeHuman's own skin weights.
 *
 * `default_weights.mhw` is CC0 and maps a bone name to a list of
 * [vertexIndex, weight] pairs against the original `base.obj` vertex order.
 * Using it replaces our nearest-bone guess, which tore the shoulders on any
 * pose that moved the arms away from the bind T.
 */

import * as THREE from 'three';
import { JointName, Rig } from './skeleton';

export type MhWeights = Record<string, [number, number][]>;

/** MakeHuman bone names to the joints this rig actually has. */
const BONE_MAP: Record<string, JointName> = {
  hips: 'Hips',
  root: 'Hips',
  spine01: 'Spine',
  spine02: 'Spine1',
  spine03: 'Spine2',
  spine04: 'Spine2',
  spine05: 'Spine2',
  neck01: 'Neck',
  neck02: 'Neck',
  neck03: 'Neck',
  head: 'Head',
  jaw: 'Jaw',
  'clavicle.L': 'LeftShoulder',
  'clavicle.R': 'RightShoulder',
  'shoulder01.L': 'LeftShoulder',
  'shoulder01.R': 'RightShoulder',
  'upperarm01.L': 'LeftArm',
  'upperarm02.L': 'LeftArm',
  'upperarm01.R': 'RightArm',
  'upperarm02.R': 'RightArm',
  'lowerarm01.L': 'LeftForeArm',
  'lowerarm02.L': 'LeftForeArm',
  'lowerarm01.R': 'RightForeArm',
  'lowerarm02.R': 'RightForeArm',
  'wrist.L': 'LeftHand',
  'wrist.R': 'RightHand',
  'upperleg01.L': 'LeftUpLeg',
  'upperleg02.L': 'LeftUpLeg',
  'upperleg01.R': 'RightUpLeg',
  'upperleg02.R': 'RightUpLeg',
  'lowerleg01.L': 'LeftLeg',
  'lowerleg02.L': 'LeftLeg',
  'lowerleg01.R': 'RightLeg',
  'lowerleg02.R': 'RightLeg',
  'foot.L': 'LeftFoot',
  'foot.R': 'RightFoot',
  'toe1-1.L': 'LeftToeBase',
  'toe1-1.R': 'RightToeBase',
};

const FINGER_BONES: Record<string, string> = {
  finger1: 'Thumb',
  finger2: 'Index',
  finger3: 'Middle',
  finger4: 'Ring',
  finger5: 'Pinky',
};

/** Map one MakeHuman bone name onto a joint of this rig, or null if we have none. */
export function mapBone(name: string): JointName | null {
  const direct = BONE_MAP[name];
  if (direct) return direct;
  const finger = /^(finger[1-5])-([123])\.([LR])$/.exec(name);
  if (finger) {
    const side = finger[3] === 'L' ? 'Left' : 'Right';
    return `${side}Hand${FINGER_BONES[finger[1]]}${finger[2]}` as JointName;
  }
  const meta = /^metacarpal([1-5])\.([LR])$/.exec(name);
  if (meta) {
    const side = meta[2] === 'L' ? 'Left' : 'Right';
    return `${side}Hand${FINGER_BONES['finger' + meta[1]]}1` as JointName;
  }
  return null;
}

export function parseMhWeights(text: string): MhWeights {
  const doc = JSON.parse(text) as { weights: MhWeights };
  return doc.weights;
}

/**
 * Skin attributes from MakeHuman's weights. `sourceVertex` maps each vertex of
 * the geometry we render back to its index in the original base mesh, which is
 * what the weight file indexes.
 */
export function skinFromMhWeights(
  sourceVertex: Int32Array,
  weights: MhWeights,
  rig: Rig,
  boneIndexOf: (name: JointName) => number,
): { skinIndices: Float32Array; skinWeights: Float32Array; unweighted: number } {
  const count = sourceVertex.length;
  // Invert the file once: vertex -> joints. Walking every vertex inside every
  // bone would be quadratic and the file has 139 bones.
  const byVertex = new Map<number, { joint: number; weight: number }[]>();
  for (const [boneName, pairs] of Object.entries(weights)) {
    const joint = mapBone(boneName);
    if (!joint) continue;
    const index = boneIndexOf(joint);
    if (index < 0) continue;
    for (const [vertexIndex, weight] of pairs) {
      if (weight <= 0) continue;
      const list = byVertex.get(vertexIndex);
      if (list) list.push({ joint: index, weight });
      else byVertex.set(vertexIndex, [{ joint: index, weight }]);
    }
  }
  const skinIndices = new Float32Array(count * 4);
  const skinWeights = new Float32Array(count * 4);
  let unweighted = 0;
  const hips = Math.max(0, boneIndexOf('Hips'));
  for (let i = 0; i < count; i++) {
    const list = byVertex.get(sourceVertex[i]) ?? [];
    if (list.length === 0) {
      unweighted++;
      skinIndices[i * 4] = hips;
      skinWeights[i * 4] = 1;
      continue;
    }
    list.sort((a, b) => b.weight - a.weight);
    const top = list.slice(0, 4);
    const sum = top.reduce((acc, entry) => acc + entry.weight, 0) || 1;
    for (let k = 0; k < 4; k++) {
      const entry = top[k];
      skinIndices[i * 4 + k] = entry ? entry.joint : 0;
      skinWeights[i * 4 + k] = entry ? entry.weight / sum : 0;
    }
  }
  void rig;
  return { skinIndices, skinWeights, unweighted };
}
