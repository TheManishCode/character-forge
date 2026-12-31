/**
 * The asset layer.
 *
 * The customiser never touches geometry: it edits CharacterParams and asks a
 * BaseProvider to turn them into a rigged build. The procedural base below is
 * what this repo ships. A licensed scanned base (for example Meta's Momentum
 * Human Rig, Apache 2.0, or a studio's own photogrammetry capture) plugs in as
 * another provider with the same interface, and nothing above this file
 * changes.
 *
 * The GLB provider is deliberately strict about what it can promise: it drives
 * morph targets by name and scales the root for stature. A base that does not
 * name its morph targets per the convention below simply will not deform, and
 * that is reported rather than hidden.
 */

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { CharacterParams, normaliseParams } from './params';
import { Landmarks } from './anatomy';
import { Rig } from './skeleton';
import { ClipName } from './animations';
import { BuiltCharacter, Quality, buildCharacter } from './character';

export interface BaseBuild extends Omit<BuiltCharacter, 'params'> {
  /** Morph names the base could not drive, if any. */
  unsupported?: string[];
}

export interface BaseProvider {
  readonly id: string;
  readonly label: string;
  readonly licence: string;
  build(params: CharacterParams, options?: { quality?: Quality }): BaseBuild | Promise<BaseBuild>;
}

/** The base this repository ships: geometry generated from the parameters. */
export const proceduralBase: BaseProvider = {
  id: 'procedural-sdf',
  label: 'Procedural (generated in code)',
  licence: 'MIT, original geometry, no third-party assets',
  build(params, options) {
    return buildCharacter(params, { quality: options?.quality ?? 'final' });
  },
};

/**
 * Morph target names a GLB base may expose. Parameters not listed here are
 * expressed through bone scaling (stature) or ignored.
 */
export const MORPH_CONVENTION: Partial<Record<keyof CharacterParams, string>> = {
  sex: 'sex',
  build: 'build',
  muscle: 'muscle',
  shoulderWidth: 'shoulder_width',
  hipWidth: 'hip_width',
  faceWidth: 'face_width',
  jawWidth: 'jaw_width',
  chinLength: 'chin_length',
  cheekbone: 'cheekbone',
  browRidge: 'brow_ridge',
  noseWidth: 'nose_width',
  noseBridge: 'nose_bridge',
  noseLength: 'nose_length',
  lipFullness: 'lip_fullness',
  eyeSize: 'eye_size',
  eyeSpacing: 'eye_spacing',
  eyeTilt: 'eye_tilt',
};

export class GlbBaseProvider implements BaseProvider {
  readonly id = 'glb-base';
  readonly label: string;
  readonly licence: string;
  private url: string;
  private referenceHeight: number;
  private cached: THREE.Group | null = null;

  constructor(url: string, licence: string, label = 'Licensed GLB base', referenceHeight = 1.75) {
    this.url = url;
    this.licence = licence;
    this.label = label;
    this.referenceHeight = referenceHeight;
  }

  private async load(): Promise<THREE.Group> {
    if (this.cached) return this.cached;
    const loader = new GLTFLoader();
    const gltf = await loader.loadAsync(this.url);
    this.cached = gltf.scene;
    return gltf.scene;
  }

  async build(params: CharacterParams, options?: { quality?: Quality }): Promise<BaseBuild> {
    const p = normaliseParams(params);
    const scene = (await this.load()).clone(true);
    const unsupported: string[] = [];
    const names = new Set<string>();
    scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh && mesh.morphTargetDictionary) {
        for (const key of Object.keys(mesh.morphTargetDictionary)) names.add(key);
      }
    });

    scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || !mesh.morphTargetDictionary) return;
      for (const [param, morph] of Object.entries(MORPH_CONVENTION)) {
        const idx = mesh.morphTargetDictionary![morph];
        if (idx === undefined) continue;
        const value = p[param as keyof CharacterParams];
        if (typeof value === 'number') mesh.morphTargetInfluences![idx] = value;
      }
    });

    for (const [param, morph] of Object.entries(MORPH_CONVENTION)) {
      if (!names.has(morph)) unsupported.push(`${param} (${morph})`);
    }

    const scale = p.height / this.referenceHeight;
    scene.scale.setScalar(scale);
    scene.updateMatrixWorld(true);

    let root: THREE.Bone | null = null;
    const meshes: THREE.Mesh[] = [];
    scene.traverse((o) => {
      if (!root && (o as THREE.Bone).isBone) root = o as THREE.Bone;
      if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh);
    });
    if (!root) throw new Error('GLB base has no skeleton; the customiser needs a rigged base');

    const joints = {} as Landmarks['joints'];
    const hips = (root as THREE.Bone).getWorldPosition(new THREE.Vector3());
    const landmark: Landmarks = {
      height: p.height, headHeight: p.height / 7.5, headCentre: [0, p.height * 0.92, 0],
      chinY: p.height * 0.87, crownY: p.height, shoulderY: p.height * 0.82,
      hipY: hips.y, crotchY: p.height * 0.47, kneeY: p.height * 0.285, ankleY: p.height * 0.05,
      shoulderHalf: p.height * 0.115, hipHalf: p.height * 0.095, waistHalf: p.height * 0.08,
      chestHalf: p.height * 0.10, chestDepth: p.height * 0.10, waistDepth: p.height * 0.09,
      hipDepth: p.height * 0.095, limbR: p.height * 0.021, joints: joints as Landmarks['joints'],
    };

    const skeleton = (meshes.find((m) => (m as THREE.SkinnedMesh).isSkinnedMesh) as THREE.SkinnedMesh | undefined)?.skeleton
      ?? new THREE.Skeleton([]);
    const clips = {} as Record<ClipName, THREE.AnimationClip>;

    return {
      root: scene as unknown as THREE.Group,
      rig: { root: root as unknown as THREE.Bone, bones: {} as Rig['bones'], segments: [] },
      skeleton,
      meshes,
      landmarks: landmark,
      clips,
      unsupported,
      stats: { vertices: 0, triangles: 0, ms: 0 },
      dispose() {
        scene.traverse((o) => {
          const m = o as THREE.Mesh;
          if (m.geometry) m.geometry.dispose();
        });
      },
    };
  }
}

/** Build through any provider, with the procedural base as the default. */
export async function buildWithBase(
  params: CharacterParams,
  provider: BaseProvider = proceduralBase,
  options?: { quality?: Quality },
): Promise<BaseBuild> {
  return await provider.build(params, options);
}
