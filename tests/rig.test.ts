import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { DEFAULT_PARAMS } from '../src/core/params';
import { computeLandmarks } from '../src/core/anatomy';
import { BASE_JOINTS, FACE_JOINTS, FINGER_JOINTS, JOINT_ORDER, buildRig, computeSkin } from '../src/core/skeleton';
import { handJoints } from '../src/core/limbs';
import { buildHead } from '../src/core/head';

function fullExtras() {
  const L = computeLandmarks(DEFAULT_PARAMS);
  const head = buildHead(DEFAULT_PARAMS, L);
  const extra: Record<string, [number, number, number]> = { ...head.joints };
  for (const side of [-1, 1] as const) {
    for (const joint of handJoints(DEFAULT_PARAMS, L, side)) extra[joint.name] = joint.pos;
  }
  return { L, extra };
}
import { createClips, CLIP_LIST } from '../src/core/animations';

describe('rig', () => {
  it('builds the standard humanoid hierarchy with hips at the root', () => {
    const L = computeLandmarks(DEFAULT_PARAMS);
    const rig = buildRig(L);
    expect(rig.root.name).toBe('Hips');
    expect(rig.root.parent).toBeNull();
    expect(rig.bones.Head.parent?.name).toBe('Neck');
    expect(rig.bones.LeftHand.parent?.name).toBe('LeftForeArm');
    expect(rig.bones.RightFoot.parent?.name).toBe('RightLeg');
    expect(Object.keys(rig.bones).sort()).toEqual([...BASE_JOINTS].sort());
  });

  it('adds three joints per finger on both hands and a face chain', () => {
    const { L, extra } = fullExtras();
    const rig = buildRig(L, extra);
    expect(FINGER_JOINTS).toHaveLength(30);
    expect(FACE_JOINTS).toHaveLength(11);
    expect(Object.keys(rig.bones).sort()).toEqual([...JOINT_ORDER].sort());
    expect(rig.bones.LeftHandIndex3.parent?.name).toBe('LeftHandIndex2');
    expect(rig.bones.LeftHandIndex2.parent?.name).toBe('LeftHandIndex1');
    expect(rig.bones.LeftHandIndex1.parent?.name).toBe('LeftHand');
    expect(rig.bones.RightHandThumb1.parent?.name).toBe('RightHand');
    expect(rig.bones.Jaw.parent?.name).toBe('Head');
    expect(rig.bones.LeftEye.parent?.name).toBe('Head');
    for (const side of ['Left', 'Right']) {
      for (const finger of ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky']) {
        const name = `${side}Hand${finger}3`;
        const bone = rig.bones[name];
        expect(bone).toBeDefined();
        const world = bone.getWorldPosition(new THREE.Vector3());
        expect(Number.isFinite(world.x)).toBe(true);
        expect(world.y).toBeLessThan(L.shoulderY);
      }
    }
  });

  it('keeps the bind pose in world coordinates', () => {
    const L = computeLandmarks(DEFAULT_PARAMS);
    const rig = buildRig(L);
    rig.root.updateMatrixWorld(true);
    const head = rig.bones.Head.getWorldPosition(new THREE.Vector3());
    expect(head.y).toBeGreaterThan(L.chinY);
    expect(head.y).toBeLessThan(L.crownY);
    const left = rig.bones.LeftHand.getWorldPosition(new THREE.Vector3());
    const right = rig.bones.RightHand.getWorldPosition(new THREE.Vector3());
    expect(left.x).toBeGreaterThan(0);
    expect(right.x).toBeLessThan(0);
    expect(Math.abs(left.y - right.y)).toBeLessThan(1e-6);
  });

  it('normalises skin weights across four influences', () => {
    const L = computeLandmarks(DEFAULT_PARAMS);
    const rig = buildRig(L);
    const geom = new THREE.BoxGeometry(0.2, 0.4, 0.2, 3, 6, 3);
    geom.translate(0, L.hipY, 0);
    const { skinIndices, skinWeights } = computeSkin(geom, rig, (name) => JOINT_ORDER.indexOf(name));
    const count = geom.getAttribute('position').count;
    for (let i = 0; i < count; i++) {
      const sum = skinWeights[i * 4] + skinWeights[i * 4 + 1] + skinWeights[i * 4 + 2] + skinWeights[i * 4 + 3];
      expect(sum).toBeCloseTo(1, 4);
      for (let k = 0; k < 4; k++) {
        expect(skinIndices[i * 4 + k]).toBeGreaterThanOrEqual(0);
        expect(skinIndices[i * 4 + k]).toBeLessThan(JOINT_ORDER.length);
      }
    }
  });
});

describe('animation clips', () => {
  const clips = createClips(1.0);

  it('ships a clip for every listed action', () => {
    for (const info of CLIP_LIST) {
      expect(clips[info.id]).toBeDefined();
      expect(clips[info.id].tracks.length).toBeGreaterThan(2);
    }
  });

  it('only animates bones that exist on the rig', () => {
    const known = new Set(JOINT_ORDER.map((n) => `${n}.quaternion`).concat(JOINT_ORDER.map((n) => `${n}.position`)));
    for (const info of CLIP_LIST) {
      for (const track of clips[info.id].tracks) {
        expect(known.has(track.name)).toBe(true);
      }
    }
  });

  it('gives every clip a duration a mixer can loop', () => {
    for (const info of CLIP_LIST) {
      expect(clips[info.id].duration).toBeGreaterThan(0.4);
      expect(Number.isFinite(clips[info.id].duration)).toBe(true);
    }
  });
});
