/**
 * Animation. Clips are generated from the rig's own bone names, so any body the
 * customiser produces can be driven by the same library: nothing here depends
 * on a specific mesh, only on the standard humanoid hierarchy.
 */

import * as THREE from 'three';

export type ClipName = 'idle' | 'walk' | 'run' | 'turn' | 'sit' | 'wave' | 'nod' | 'point';

export interface ClipInfo {
  id: ClipName;
  label: string;
  loop: boolean;
}

export const CLIP_LIST: ClipInfo[] = [
  { id: 'idle', label: 'Idle', loop: true },
  { id: 'walk', label: 'Walk', loop: true },
  { id: 'run', label: 'Run', loop: true },
  { id: 'turn', label: 'Turn', loop: false },
  { id: 'sit', label: 'Sit', loop: false },
  { id: 'wave', label: 'Wave', loop: false },
  { id: 'nod', label: 'Nod', loop: false },
  { id: 'point', label: 'Point', loop: false },
];

type Euler = [number, number, number];

const q = (deg: Euler): THREE.Quaternion => {
  const e = new THREE.Euler(
    THREE.MathUtils.degToRad(deg[0]),
    THREE.MathUtils.degToRad(deg[1]),
    THREE.MathUtils.degToRad(deg[2]),
    'XYZ',
  );
  return new THREE.Quaternion().setFromEuler(e);
};

/** Keys land on 30 fps boundaries, the frame rate game and video playback uses. */
const at30 = (times: number[]): number[] => times.map((t) => Math.round(t * 30) / 30);

function rotationTrack(bone: string, times: number[], keys: Euler[]): THREE.QuaternionKeyframeTrack {
  const values: number[] = [];
  times = at30(times);
  for (const k of keys) {
    const quat = q(k);
    values.push(quat.x, quat.y, quat.z, quat.w);
  }
  return new THREE.QuaternionKeyframeTrack(`${bone}.quaternion`, times, values);
}

function positionTrack(bone: string, times: number[], keys: [number, number, number][]): THREE.VectorKeyframeTrack {
  const values: number[] = [];
  times = at30(times);
  for (const k of keys) values.push(k[0], k[1], k[2]);
  return new THREE.VectorKeyframeTrack(`${bone}.position`, times, values);
}

/** Hips rest position, needed so sit and walk can offset without drifting. */
export function createClips(hipRestY: number): Record<ClipName, THREE.AnimationClip> {
  const clips = {} as Record<ClipName, THREE.AnimationClip>;

  // A standing pose, not a T-pose: arms hang with a slight elbow break, the
  // weight sits on the left leg, the shoulders are down and the head is level.
  // Numbers here are degrees, the same as the walk and run cycles below.
  clips.idle = new THREE.AnimationClip('idle', 4, [
    rotationTrack('Spine1', [0, 2, 4], [[0.6, 0, 0.8], [1.4, 0.7, 1.0], [0.6, 0, 0.8]]),
    rotationTrack('Spine2', [0, 2, 4], [[0.4, 0, 0.4], [0.9, -0.5, 0.6], [0.4, 0, 0.4]]),
    rotationTrack('Neck', [0, 1.3, 2.6, 4], [[0, 0, 0], [0.5, 1.2, 0], [0.2, -0.8, 0], [0, 0, 0]]),
    rotationTrack('Head', [0, 2, 4], [[-1.5, 1.5, 0], [-2.4, 2.6, 0.4], [-1.5, 1.5, 0]]),
    rotationTrack('LeftShoulder', [0, 2, 4], [[0, 0, -3], [0, 0, -4], [0, 0, -3]]),
    rotationTrack('RightShoulder', [0, 2, 4], [[0, 0, 3], [0, 0, 4], [0, 0, 3]]),
    rotationTrack('LeftArm', [0, 2, 4], [[-6, 0, -72], [-4, 0, -74], [-6, 0, -72]]),
    rotationTrack('RightArm', [0, 2, 4], [[-4, 0, 71], [-6, 0, 73], [-4, 0, 71]]),
    rotationTrack('LeftForeArm', [0, 2, 4], [[-10, 0, -14], [-12, 0, -16], [-10, 0, -14]]),
    rotationTrack('RightForeArm', [0, 2, 4], [[-8, 0, 12], [-10, 0, 14], [-8, 0, 12]]),
    rotationTrack('LeftHand', [0, 2, 4], [[0, 0, -6], [0, 0, -8], [0, 0, -6]]),
    rotationTrack('RightHand', [0, 2, 4], [[0, 0, 6], [0, 0, 8], [0, 0, 6]]),
    rotationTrack('LeftUpLeg', [0, 2, 4], [[-1, 0, -2], [-1, 0, -3], [-1, 0, -2]]),
    rotationTrack('RightUpLeg', [0, 2, 4], [[1, 0, 2], [2, 0, 3], [1, 0, 2]]),
    rotationTrack('LeftLeg', [0, 2, 4], [[1, 0, 0], [1, 0, 0], [1, 0, 0]]),
    rotationTrack('RightLeg', [0, 2, 4], [[3, 0, 0], [4, 0, 0], [3, 0, 0]]),
    positionTrack('Hips', [0, 2, 4], [[0.008, hipRestY - 0.004, 0], [0.01, hipRestY - 0.008, 0], [0.008, hipRestY - 0.004, 0]]),
  ]);

  clips.walk = new THREE.AnimationClip('walk', 1.06, [
    rotationTrack('Hips', [0, 0.265, 0.53, 0.795, 1.06], [[0, 3, 0], [0, 0, 0], [0, -3, 0], [0, 0, 0], [0, 3, 0]]),
    rotationTrack('Spine', [0, 0.53, 1.06], [[1.5, -2, 0], [1.5, 2, 0], [1.5, -2, 0]]),
    rotationTrack('LeftUpLeg', [0, 0.265, 0.53, 0.795, 1.06], [[26, 0, 0], [0, 0, 0], [-22, 0, 0], [0, 0, 0], [26, 0, 0]]),
    rotationTrack('RightUpLeg', [0, 0.265, 0.53, 0.795, 1.06], [[-22, 0, 0], [0, 0, 0], [26, 0, 0], [0, 0, 0], [-22, 0, 0]]),
    rotationTrack('LeftLeg', [0, 0.265, 0.53, 0.795, 1.06], [[4, 0, 0], [34, 0, 0], [8, 0, 0], [2, 0, 0], [4, 0, 0]]),
    rotationTrack('RightLeg', [0, 0.265, 0.53, 0.795, 1.06], [[8, 0, 0], [2, 0, 0], [4, 0, 0], [34, 0, 0], [8, 0, 0]]),
    rotationTrack('LeftFoot', [0, 0.265, 0.53, 0.795, 1.06], [[-8, 0, 0], [-2, 0, 0], [10, 0, 0], [2, 0, 0], [-8, 0, 0]]),
    rotationTrack('RightFoot', [0, 0.265, 0.53, 0.795, 1.06], [[10, 0, 0], [2, 0, 0], [-8, 0, 0], [-2, 0, 0], [10, 0, 0]]),
    rotationTrack('LeftArm', [0, 0.53, 1.06], [[-20, 0, -3], [22, 0, -3], [-20, 0, -3]]),
    rotationTrack('RightArm', [0, 0.53, 1.06], [[22, 0, 3], [-20, 0, 3], [22, 0, 3]]),
    rotationTrack('LeftForeArm', [0, 0.53, 1.06], [[-16, 0, -4], [-6, 0, -4], [-16, 0, -4]]),
    rotationTrack('RightForeArm', [0, 0.53, 1.06], [[-6, 0, 4], [-16, 0, 4], [-6, 0, 4]]),
    positionTrack('Hips', [0, 0.265, 0.53, 0.795, 1.06], [[0, hipRestY - 0.012, 0], [0, hipRestY, 0], [0, hipRestY - 0.012, 0], [0, hipRestY, 0], [0, hipRestY - 0.012, 0]]),
  ]);

  clips.run = new THREE.AnimationClip('run', 0.72, [
    rotationTrack('Spine', [0, 0.36, 0.72], [[10, -3, 0], [10, 3, 0], [10, -3, 0]]),
    rotationTrack('Spine1', [0, 0.36, 0.72], [[6, 0, 0], [6, 0, 0], [6, 0, 0]]),
    rotationTrack('LeftUpLeg', [0, 0.18, 0.36, 0.54, 0.72], [[48, 0, 0], [6, 0, 0], [-34, 0, 0], [0, 0, 0], [48, 0, 0]]),
    rotationTrack('RightUpLeg', [0, 0.18, 0.36, 0.54, 0.72], [[-34, 0, 0], [0, 0, 0], [48, 0, 0], [6, 0, 0], [-34, 0, 0]]),
    rotationTrack('LeftLeg', [0, 0.18, 0.36, 0.54, 0.72], [[18, 0, 0], [72, 0, 0], [30, 0, 0], [8, 0, 0], [18, 0, 0]]),
    rotationTrack('RightLeg', [0, 0.18, 0.36, 0.54, 0.72], [[30, 0, 0], [8, 0, 0], [18, 0, 0], [72, 0, 0], [30, 0, 0]]),
    rotationTrack('LeftFoot', [0, 0.18, 0.36, 0.54, 0.72], [[-14, 0, 0], [4, 0, 0], [16, 0, 0], [0, 0, 0], [-14, 0, 0]]),
    rotationTrack('RightFoot', [0, 0.18, 0.36, 0.54, 0.72], [[16, 0, 0], [0, 0, 0], [-14, 0, 0], [4, 0, 0], [16, 0, 0]]),
    rotationTrack('LeftArm', [0, 0.36, 0.72], [[-46, 0, -6], [40, 0, -6], [-46, 0, -6]]),
    rotationTrack('RightArm', [0, 0.36, 0.72], [[40, 0, 6], [-46, 0, 6], [40, 0, 6]]),
    rotationTrack('LeftForeArm', [0, 0.36, 0.72], [[-72, 0, -6], [-58, 0, -6], [-72, 0, -6]]),
    rotationTrack('RightForeArm', [0, 0.36, 0.72], [[-58, 0, 6], [-72, 0, 6], [-58, 0, 6]]),
    positionTrack('Hips', [0, 0.18, 0.36, 0.54, 0.72], [[0, hipRestY - 0.02, 0], [0, hipRestY + 0.02, 0], [0, hipRestY - 0.02, 0], [0, hipRestY + 0.02, 0], [0, hipRestY - 0.02, 0]]),
  ]);

  clips.turn = new THREE.AnimationClip('turn', 1.2, [
    rotationTrack('Hips', [0, 0.6, 1.2], [[0, 0, 0], [0, 45, 0], [0, 90, 0]]),
    rotationTrack('Spine1', [0, 0.6, 1.2], [[0, 0, 0], [0, 18, 0], [0, 0, 0]]),
    rotationTrack('Head', [0, 0.4, 1.2], [[0, 0, 0], [0, 26, 0], [0, 0, 0]]),
    rotationTrack('LeftUpLeg', [0, 0.6, 1.2], [[0, 0, 0], [12, 0, 0], [0, 0, 0]]),
    rotationTrack('RightUpLeg', [0, 0.6, 1.2], [[0, 0, 0], [-10, 0, 0], [0, 0, 0]]),
  ]);

  clips.sit = new THREE.AnimationClip('sit', 1.6, [
    positionTrack('Hips', [0, 1.6], [[0, hipRestY, 0], [0, hipRestY * 0.52, 0.06]]),
    rotationTrack('Hips', [0, 1.6], [[0, 0, 0], [-6, 0, 0]]),
    rotationTrack('LeftUpLeg', [0, 1.6], [[0, 0, 0], [84, 0, -4]]),
    rotationTrack('RightUpLeg', [0, 1.6], [[0, 0, 0], [84, 0, 4]]),
    rotationTrack('LeftLeg', [0, 1.6], [[0, 0, 0], [-82, 0, 0]]),
    rotationTrack('RightLeg', [0, 1.6], [[0, 0, 0], [-82, 0, 0]]),
    rotationTrack('LeftFoot', [0, 1.6], [[0, 0, 0], [8, 0, 0]]),
    rotationTrack('RightFoot', [0, 1.6], [[0, 0, 0], [8, 0, 0]]),
    rotationTrack('Spine', [0, 1.6], [[0, 0, 0], [4, 0, 0]]),
    rotationTrack('LeftArm', [0, 1.6], [[0, 0, -2], [-14, 0, -8]]),
    rotationTrack('RightArm', [0, 1.6], [[0, 0, 2], [-14, 0, 8]]),
    rotationTrack('LeftForeArm', [0, 1.6], [[0, 0, -4], [-28, 0, -8]]),
    rotationTrack('RightForeArm', [0, 1.6], [[0, 0, 4], [-28, 0, 8]]),
  ]);

  clips.wave = new THREE.AnimationClip('wave', 2, [
    rotationTrack('RightArm', [0, 0.4, 1.2, 2], [[0, 0, 2], [-96, 0, 42], [-96, 0, 42], [0, 0, 2]]),
    rotationTrack('RightForeArm', [0, 0.4, 0.7, 1.0, 1.3, 1.6, 2], [[0, 0, 4], [-24, 0, 34], [-24, 0, 6], [-24, 0, 34], [-24, 0, 6], [-24, 0, 34], [0, 0, 4]]),
    rotationTrack('RightHand', [0, 0.4, 0.7, 1.0, 1.3, 1.6, 2], [[0, 0, 0], [0, 0, 16], [0, 0, -12], [0, 0, 16], [0, 0, -12], [0, 0, 16], [0, 0, 0]]),
    rotationTrack('Head', [0, 0.6, 1.4, 2], [[0, 0, 0], [0, -8, 3], [0, -4, 0], [0, 0, 0]]),
    rotationTrack('Spine2', [0, 0.5, 1.5, 2], [[0, 0, 0], [0, -6, 2], [0, -3, 1], [0, 0, 0]]),
  ]);

  clips.nod = new THREE.AnimationClip('nod', 1.5, [
    rotationTrack('Head', [0, 0.3, 0.55, 0.8, 1.1, 1.5], [[0, 0, 0], [14, 0, 0], [-4, 0, 0], [11, 0, 0], [-2, 0, 0], [0, 0, 0]]),
    rotationTrack('Neck', [0, 0.3, 0.55, 0.8, 1.5], [[0, 0, 0], [7, 0, 0], [0, 0, 0], [5, 0, 0], [0, 0, 0]]),
    rotationTrack('Spine2', [0, 0.5, 1.5], [[0, 0, 0], [2, 0, 0], [0, 0, 0]]),
  ]);

  clips.point = new THREE.AnimationClip('point', 1.6, [
    rotationTrack('RightArm', [0, 0.5, 1.3, 1.6], [[0, 0, 2], [-78, -12, 16], [-78, -12, 16], [0, 0, 2]]),
    rotationTrack('RightForeArm', [0, 0.5, 1.3, 1.6], [[0, 0, 4], [-6, 0, 8], [-6, 0, 8], [0, 0, 4]]),
    rotationTrack('Head', [0, 0.5, 1.3, 1.6], [[0, 0, 0], [4, -14, 0], [4, -14, 0], [0, 0, 0]]),
    rotationTrack('Spine1', [0, 0.5, 1.3, 1.6], [[0, 0, 0], [0, -8, 0], [0, -8, 0], [0, 0, 0]]),
  ]);

  return clips;
}
