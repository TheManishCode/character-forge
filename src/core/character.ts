/**
 * Assembly. One call turns a parameter object into a rigged, skinned, clothed
 * character with animation clips ready to play.
 */

import * as THREE from 'three';
import { SDFField, Vec3, polygonize } from './sdf';
import { CharacterParams, normaliseParams, skinToneHex } from './params';
import { Landmarks, bodyBlobs, bodyBounds, computeLandmarks } from './anatomy';
import { HeadGeometry, buildHead } from './head';
import { MhWeights, skinFromMhWeights } from './mhWeights';
import { ParsedObj, normaliseBase, transformLike, fitProxy, ProxyFit, buildCc0BodyGeometry, buildCc0Eyes, buildCc0HairCards, buildCc0Head, buildCc0HairShell, eyeAnchorsFromBody, buildScalpShell, buildScalpCards } from './cc0Head';
import { buildFoot, buildHand, handJoints } from './limbs';
import { garmentField, garmentSpecs } from './garments';
import { buildHair } from './hair';
import { JOINT_ORDER, JointName, Rig, buildRig, computeSkin } from './skeleton';
import { ClipName, createClips } from './animations';
import {
  eyeMaterial, irisMaterial, fabricMaterial, hairCapMaterial, hairCardMaterial,
  skinMaterial, strandAlphaTexture, skinAlbedoTexture, skinRoughnessTexture,
  irisTexture, corneaMaterial, skinBumpTexture,
} from './materials';

export type Quality = 'draft' | 'final';

const RES: Record<Quality, { body: number; head: number; hand: number; garment: number; hair: number }> = {
  draft: { body: 100, head: 96, hand: 52, garment: 74, hair: 64 },
  final: { body: 160, head: 152, hand: 124, garment: 128, hair: 96 },
};

export interface BuiltCharacter {
  root: THREE.Group;
  rig: Rig;
  skeleton: THREE.Skeleton;
  meshes: THREE.Mesh[];
  landmarks: Landmarks;
  params: CharacterParams;
  clips: Record<ClipName, THREE.AnimationClip>;
  stats: { vertices: number; triangles: number; ms: number };
  dispose(): void;
}

export interface BuildOptions {
  quality?: Quality;
  /** Optional CC0 head mesh; when present it replaces the procedural head. */
  cc0Head?: ParsedObj | null;
  /** MakeHuman's own eyeball mesh and its sclera/iris texture. */
  cc0Eyes?: ParsedObj | null;
  /** A CC0 hair proxy modelled for the same skull, in the base mesh's space. */
  cc0Hair?: { parsed: ParsedObj; texture: THREE.Texture | null; fit: ProxyFit | null } | null;
  cc0EyeTexture?: THREE.Texture | null;
  /** The CC0 subsurface map, sampled in the skin's backlight term. */
  cc0SssMap?: THREE.Texture | null;
  /** CC0 face, lip and eyelid overlays, in the base mesh's UV layout. */
  cc0Overlays?: {
    face?: HTMLImageElement | null;
    lips?: HTMLImageElement | null;
    eyelids?: HTMLImageElement | null;
    ears?: HTMLImageElement | null;
    fingernails?: HTMLImageElement | null;
    toenails?: HTMLImageElement | null;
    insideMouth?: HTMLImageElement | null;
  } | null;
  /** Off until the shell's triangle edge is replaced by a groomed hairline. */
  scalpShell?: boolean;
  /** MakeHuman's own CC0 skin weights, used for the body mesh when present. */
  mhWeights?: MhWeights | null;
  /** Reuse the rig and landmarks from a previous build of the same parameters. */
  reuse?: Pick<BuiltCharacter, 'rig' | 'landmarks'> | null;
}

function geometryFromField(field: SDFField, smooth = 2): THREE.BufferGeometry {
  const mesh = polygonize(field, smooth);
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(mesh.positions, 3));
  geom.setAttribute('normal', new THREE.BufferAttribute(mesh.normals, 3));
  geom.setIndex(new THREE.BufferAttribute(mesh.indices, 1));
  return geom;
}

export function buildCharacter(input: CharacterParams, options: BuildOptions = {}): BuiltCharacter {
  const t0 = performance.now();
  const p = normaliseParams(input);
  const quality = options.quality ?? 'final';
  const res = RES[quality];
  const L = options.reuse?.landmarks ?? computeLandmarks(p);
  // The head is built first: its face joints become rig bones, so the face
  // chain sits exactly on the geometry it deforms.
  const head = buildHead(p, L);
  const extraJoints: Record<string, [number, number, number]> = { ...head.joints };
  for (const side of [-1, 1] as const) {
    for (const joint of handJoints(p, L, side)) extraJoints[joint.name] = joint.pos;
  }
  const rig = options.reuse?.rig ?? buildRig(L, extraJoints);

  const root = new THREE.Group();
  root.name = 'character';
  root.add(rig.root);
  rig.root.updateMatrixWorld(true);

  const bones = JOINT_ORDER.map((n) => rig.bones[n]);
  const boneIndexOf = (name: JointName) => JOINT_ORDER.indexOf(name);
  const skeleton = new THREE.Skeleton(bones);
  const disposables: (THREE.BufferGeometry | THREE.Material | THREE.Texture)[] = [];
  let cc0Eyes: { centre: Vec3; radius: number; side: -1 | 1 }[] | null = null;
  let cc0Ref: ReturnType<typeof buildCc0Head> | null = null;
  const meshes: THREE.Mesh[] = [];

  const skinHex = skinToneHex(p.skinTone);

  const addSkinned = (
    geom: THREE.BufferGeometry,
    material: THREE.Material,
    name: string,
    rigidBone?: JointName,
  ): THREE.SkinnedMesh => {
    const count = geom.getAttribute('position').count;
    const sourceVertex = geom.userData.sourceVertex as Int32Array | undefined;
    if (!rigidBone && sourceVertex && options.mhWeights) {
      const { skinIndices, skinWeights } = skinFromMhWeights(sourceVertex, options.mhWeights, rig, boneIndexOf);
      geom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
      geom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
    } else if (rigidBone) {
      const bi = boneIndexOf(rigidBone);
      const idx = new Float32Array(count * 4);
      const wgt = new Float32Array(count * 4);
      for (let i = 0; i < count; i++) {
        idx[i * 4] = bi;
        wgt[i * 4] = 1;
      }
      geom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4));
      geom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wgt, 4));
    } else {
      const { skinIndices, skinWeights } = computeSkin(geom, rig, boneIndexOf);
      geom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
      geom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
    }
    const mesh = new THREE.SkinnedMesh(geom, material);
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.bind(skeleton);
    root.add(mesh);
    meshes.push(mesh);
    disposables.push(geom, material);
    return mesh;
  };

  // Body.
  let cc0BodyGeom: THREE.BufferGeometry | null = null;
  const bounds = bodyBounds(p, L);
  const bodyField = new SDFField(bounds.min, bounds.max, res.body);
  for (const blob of bodyBlobs(p, L)) bodyField.add(blob);
  const skinMat = skinMaterial(skinHex, false, !!options.cc0Head, options.cc0SssMap ?? null);
  if (options.cc0Head) {
    // The whole MakeHuman body replaces the SDF body: it already has hands with
    // fingers, feet and a face with eyelids. It also carries UVs, so the skin
    // gets real maps instead of one flat colour.
    const cc0Body = buildCc0BodyGeometry(options.cc0Head, L);
    cc0BodyGeom = cc0Body;
    const albedo = skinAlbedoTexture(skinHex, options.cc0Overlays ?? null);
    const rough = skinRoughnessTexture();
    if (albedo) {
      skinMat.map = albedo;
      skinMat.color.set('#ffffff');
      skinMat.roughness = 0.72;
      disposables.push(albedo);
    }
    if (rough) {
      skinMat.roughnessMap = rough;
      disposables.push(rough);
    }
    const bump = skinBumpTexture();
    if (bump) {
      skinMat.bumpMap = bump;
      skinMat.bumpScale = 0.0035;
      disposables.push(bump);
    }
    addSkinned(cc0Body, skinMat, 'body-cc0');
    // The body carries its own head, hands and feet, so the procedural ones must
    // not be added on top of it.
    cc0Eyes = eyeAnchorsFromBody(cc0Body, L);
  } else {
    const bodyGeom = geometryFromField(bodyField, 2);
    addSkinned(bodyGeom, skinMat, 'body');
  }

  // Head.
  const headField = new SDFField(head.bounds.min, head.bounds.max, res.head);
  for (const blob of head.blobs) headField.add(blob);
  if (options.cc0Head) {
    const built = buildCc0Head(options.cc0Head, L);
    cc0Ref = built;
  } else {
    const headGeom = geometryFromField(headField, 1);
    const headMat = skinMaterial(skinHex, true);
    applyFaceShading(headGeom, head, p);
    addSkinned(headGeom, headMat, 'head');
  }

  // Hands.
  for (const side of (options.cc0Head ? [] : ([-1, 1] as const))) {
    const hand = buildHand(p, L, side);
    const field = new SDFField(hand.bounds.min, hand.bounds.max, res.hand);
    for (const blob of hand.blobs) field.add(blob);
    const geom = geometryFromField(field, 1);
    addSkinned(geom, skinMaterial(skinHex), side > 0 ? 'hand-left' : 'hand-right');
  }

  // Feet, unless shoes hide them.
  if (p.outfit.shoes === 'none' && !options.cc0Head) {
    for (const side of [-1, 1] as const) {
      const foot = buildFoot(p, L, side);
      const field = new SDFField(foot.bounds.min, foot.bounds.max, res.hand);
      for (const blob of foot.blobs) field.add(blob);
      const geom = geometryFromField(field, 1);
      addSkinned(geom, skinMaterial(skinHex), side > 0 ? 'foot-left' : 'foot-right');
    }
  }

  // Clothing. The procedural garments are cut around the SDF body; on the
  // MakeHuman mesh they float, so they wait for a re-seat.
  for (const spec of (options.cc0Head ? [] : garmentSpecs(p))) {
    const { field } = garmentField(p, L, spec, res.garment);
    const geom = geometryFromField(field, 1);
    if (geom.getAttribute('position').count === 0) {
      geom.dispose();
      continue;
    }
    addSkinned(geom, fabricMaterial(spec.color), `garment-${spec.slot}-${spec.id}`);
  }

  // Hair.
  const hair = buildHair(p, L, head, res.hair);
  if (options.cc0Head && options.cc0Hair && p.hairStyle !== 'bald') {
    // The proxy is fitted through its .mhclo: each hair vertex hangs from three
    // base vertices with barycentric weights plus an offset, so it sits on the
    // skull we actually render, shaped base and all.
    const fitted = options.cc0Hair.fit
      ? fitProxy(options.cc0Hair.parsed, options.cc0Hair.fit, options.cc0Head)
      : null;
    const seated = fitted
      ? { ...options.cc0Hair.parsed, positions: fitted }
      : options.cc0Hair.parsed;
    const norm = transformLike(seated, options.cc0Head, L.height);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(norm.positions, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(norm.uvs, 2));
    g.setIndex(new THREE.BufferAttribute(norm.indices, 1));
    g.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({
      map: options.cc0Hair.texture,
      color: new THREE.Color(p.hairColor).lerp(new THREE.Color('#ffffff'), 0.55),
      roughness: 0.55,
      metalness: 0,
      side: THREE.DoubleSide,
      alphaTest: 0.3,
    });
    addSkinned(g, mat, 'hair-proxy', 'Head');
    disposables.push(mat);
  } else if (options.cc0Head && p.hairStyle !== 'bald') {
    // Short hair as a scalp shell cut from the body mesh. Cards come later; a
    // bare cranium reads as a mannequin no matter how the skin is lit.
    const cards = buildScalpCards(cc0BodyGeom!, L, p.hairColor, 0.5, p.hairStyle);
    if (cards) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(cards.positions, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(cards.normals, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(cards.uvs, 2));
      g.setAttribute('color', new THREE.BufferAttribute(cards.colours, 3));
      g.setIndex(new THREE.BufferAttribute(cards.indices, 1));
      const mat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.72,
        metalness: 0,
        side: THREE.DoubleSide,
      });
      addSkinned(g, mat, 'scalp-cards', 'Head');
    }
    const scalp = (options.scalpShell ?? true) ? buildScalpShell(cc0BodyGeom!, L, 0.0022) : null;
    if (scalp) {
      const scalpMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(p.hairColor).multiplyScalar(0.30),
        roughness: 0.86,
        metalness: 0,
      });
      addSkinned(scalp, scalpMat, 'scalp', 'Head');
    }
  }
  if (hair.cap && !options.cc0Head) {
    const geom = geometryFromField(hair.cap.field, 1);
    if (geom.getAttribute('position').count > 0) {
      addSkinned(geom, hairCapMaterial(hair.color), 'hair-cap', 'Head');
    } else {
      geom.dispose();
    }
  }
  if (hair.cards && !options.cc0Head) {
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(hair.cards.positions, 3));
    geom.setAttribute('normal', new THREE.BufferAttribute(hair.cards.normals, 3));
    geom.setAttribute('uv', new THREE.BufferAttribute(hair.cards.uvs, 2));
    geom.setAttribute('color', new THREE.BufferAttribute(hair.cards.colors, 3));
    geom.setIndex(new THREE.BufferAttribute(hair.cards.indices, 1));
    const alpha = strandAlphaTexture();
    disposables.push(alpha);
    addSkinned(geom, hairCardMaterial(alpha), 'hair-cards', 'Head');
  }

  // Eyes. With the procedural head they are part of the field and tinted there;
  // with a CC0 head the sockets are empty, so they are real spheres seated on
  // the socket landmarks and parented to the eye bones.
  if (options.cc0Head) {
    const eyeMat = eyeMaterial();
    const irisMat = irisMaterial(irisFor(p));
    const irisMap = irisTexture(irisFor(p));
    if (irisMap) { irisMat.map = irisMap; irisMat.color.set('#ffffff'); disposables.push(irisMap); }
    const corneaMat = corneaMaterial();
    disposables.push(eyeMat, irisMat, corneaMat);
    // MakeHuman's own eyeballs when the asset is loaded; a sphere with a disc
    // iris when it is not.
    const realEyes = options.cc0Eyes && options.cc0EyeTexture
      ? buildCc0Eyes(options.cc0Eyes, options.cc0Head, L)
      : [];
    // The eyeball mesh comes with its own centres, but the socket we actually
    // render is the one measured on the body mesh, so the anchor wins and the
    // ball is scaled to it.
    const anchors = cc0Eyes ?? head.eyes;
    const sockets: { side: -1 | 1; centre: Vec3; radius: number; geometry?: THREE.BufferGeometry; scale?: number }[] =
      realEyes.length > 0
        ? realEyes.map((r) => {
            const a = anchors.find((x) => x.side === r.side);
            if (!a) return r;
            return { ...r, centre: a.centre, radius: a.radius, scale: a.radius / Math.max(1e-6, r.radius) };
          })
        : anchors;
    for (const eye of sockets) {
      const bone = rig.bones.Head;
      const world = bone.getWorldPosition(new THREE.Vector3());
      const root = new THREE.Object3D();
      root.name = eye.side > 0 ? 'eye-left' : 'eye-right';
      root.position.set(eye.centre[0] - world.x, eye.centre[1] - world.y, eye.centre[2] - world.z);

      if (eye.geometry && options.cc0EyeTexture) {
        const mat = new THREE.MeshStandardMaterial({
          map: options.cc0EyeTexture,
          roughness: 0.16,
          metalness: 0,
          envMapIntensity: 0.9,
        });
        const mesh = new THREE.Mesh(eye.geometry, mat);
        mesh.name = 'eyeball';
        // Seat the eyeball just proud of the socket. Sitting it further out
        // left a ring of sclera above and below the iris, which is what made
        // the eyes read as balls stuck on the face.
        const s = ('scale' in eye && eye.scale ? eye.scale : 1) * 0.96;
        mesh.scale.setScalar(s);
        mesh.position.z = eye.radius * 0.02;
        mesh.position.y = eye.radius * 0.03;
        root.add(mesh);
        meshes.push(mesh);
        disposables.push(eye.geometry, mat);
      } else {
        const geom = new THREE.SphereGeometry(eye.radius, 28, 20);
        const mesh = new THREE.Mesh(geom, eyeMat);
        mesh.scale.set(1, 0.78, 0.92);
        // The iris is a separate disc sitting just proud of the sclera and
        // facing forward, so it stays round instead of sliding off a sphere map.
        const irisGeom = new THREE.CircleGeometry(eye.radius * 0.56, 40);
        const irisMesh = new THREE.Mesh(irisGeom, irisMat);
        irisMesh.position.set(0, 0, eye.radius * 1.01);
        irisMesh.scale.set(1, 1 / 0.78, 1);
        irisMesh.name = 'iris';
        mesh.add(irisMesh);
        disposables.push(irisGeom);
        const corneaGeom = new THREE.SphereGeometry(eye.radius * 1.045, 28, 20);
        const cornea = new THREE.Mesh(corneaGeom, corneaMat);
        cornea.name = 'cornea';
        mesh.add(cornea);
        disposables.push(corneaGeom);
        root.add(mesh);
        disposables.push(geom);
      }

      // Brow and lashes. A bare lid over a bare socket is the single biggest
      // reason a head reads as a mannequin, so these go on before any more
      // texture work.
      const hairTone = new THREE.Color(p.hairColor).multiplyScalar(0.55);
      const browMat = new THREE.MeshStandardMaterial({ color: hairTone, roughness: 0.72, metalness: 0 });
      const browGeom = new THREE.TorusGeometry(eye.radius * 1.15, eye.radius * 0.11, 8, 28, Math.PI * 0.88);
      const brow = new THREE.Mesh(browGeom, browMat);
      brow.name = eye.side > 0 ? 'brow-left' : 'brow-right';
      brow.position.set(0, eye.radius * 1.12, eye.radius * 0.58);
      brow.scale.set(1, 0.62, 1);
      brow.rotation.z = Math.PI * 0.04;
      root.add(brow);
      disposables.push(browGeom, browMat);
      const lashMat = new THREE.MeshStandardMaterial({ color: hairTone.clone().multiplyScalar(0.5), roughness: 0.55, metalness: 0 });
      const lashGeom = new THREE.TorusGeometry(eye.radius * 0.96, eye.radius * 0.032, 6, 26, Math.PI * 0.8);
      const lash = new THREE.Mesh(lashGeom, lashMat);
      lash.name = eye.side > 0 ? 'lashes-left' : 'lashes-right';
      lash.position.set(0, eye.radius * 0.12, eye.radius * 0.62);
      lash.scale.set(1, 0.92, 1);
      root.add(lash);
      disposables.push(lashGeom, lashMat);

      bone.add(root);
    }
  }

  let vertices = 0;
  let triangles = 0;
  for (const m of meshes) {
    const g = (m as THREE.Mesh).geometry as THREE.BufferGeometry;
    vertices += g.getAttribute('position')?.count ?? 0;
    triangles += g.index ? g.index.count / 3 : 0;
  }

  const clips = createClips(L.joints.Hips[1]);

  return {
    root,
    rig,
    skeleton,
    meshes,
    landmarks: L,
    params: p,
    clips,
    stats: { vertices, triangles: Math.round(triangles), ms: Math.round(performance.now() - t0) },
    dispose() {
      for (const d of disposables) d.dispose();
      root.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
      });
    },
  };
}

function irisFor(p: CharacterParams): string {
  if (p.skinTone >= 7) return '#3b2a1c';
  if (p.skinTone >= 5) return '#4a3520';
  return '#5a4535';
}

/**
 * Vertex tinting for the parts of a face that are colour, not shape: lips,
 * brows and stubble. Cheaper and more robust than separate decal meshes, and it
 * survives any head shape because it is driven by the same landmarks.
 */
function applyFaceShading(geom: THREE.BufferGeometry, head: HeadGeometry, p: CharacterParams): void {
  const pos = geom.getAttribute('position') as THREE.BufferAttribute;
  const count = pos.count;
  const colors = new Float32Array(count * 3).fill(1);
  const { chin, jawHalf, mouth } = head.beard;
  const hh = Math.abs(head.bounds.max[1] - head.bounds.min[1]);

  for (let i = 0; i < count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    let r = 1, g = 1, b = 1;

    // Lips: near the mouth point and in front of the face plane.
    const dl = Math.hypot((x - mouth[0]) / 1.9, (y - mouth[1]) * 1.35, (z - mouth[2]) / 1.4);
    const lipMask = Math.max(0, 1 - dl / (jawHalf * 0.55));
    if (lipMask > 0 && z > mouth[2] - hh * 0.06) {
      const k = Math.min(1, lipMask * 1.6);
      r = 1 - 0.06 * k;
      g = 1 - 0.30 * k;
      b = 1 - 0.30 * k;
    }

    // Brows: a band above each eye.
    for (const eye of head.eyes) {
      const dx = (x - eye.centre[0]) / (jawHalf * 0.85);
      const dy = (y - (eye.centre[1] + hh * 0.055)) / (hh * 0.035);
      const d = Math.hypot(dx, dy);
      const mask = Math.max(0, 1 - d);
      if (mask > 0) {
        const k = Math.min(1, mask * 1.5) * 0.85;
        r *= 1 - 0.72 * k;
        g *= 1 - 0.74 * k;
        b *= 1 - 0.74 * k;
      }
    }

    // Stubble and beard: below the mouth, inside the jaw, front half.
    if (p.facialHair > 0.02) {
      const below = y < mouth[1] - hh * 0.01;
      const inJaw = Math.abs(x) < jawHalf * 1.05;
      const front = z > chin[2] - hh * 0.16;
      if (below && inJaw && front) {
        const edge = Math.min(1, (mouth[1] - y) / (hh * 0.06));
        const k = Math.min(1, edge) * p.facialHair * 0.75;
        r *= 1 - 0.55 * k;
        g *= 1 - 0.58 * k;
        b *= 1 - 0.58 * k;
      }
    }

    // Eyes: sclera, iris and pupil painted where the eyeball spheres are.
    for (const eye of head.eyes) {
      const dx = x - eye.centre[0];
      const dy = y - eye.centre[1];
      const dz = z - (eye.centre[2] + hh * 0.02);
      const radial = Math.hypot(dx, dy);
      const r3 = eye.radius;
      if (dz > -r3 * 0.35 && radial < r3 * 1.05) {
        const iris = r3 * 0.52;
        const pupil = r3 * 0.22;
        if (radial < pupil) {
          r = 0.03; g = 0.03; b = 0.035;
        } else if (radial < iris) {
          const k = 1 - (radial - pupil) / (iris - pupil);
          r = 0.18 + 0.10 * k; g = 0.13 + 0.07 * k; b = 0.09 + 0.05 * k;
        } else {
          r = 0.93; g = 0.92; b = 0.90;
        }
      }
    }

    colors[i * 3] = r;
    colors[i * 3 + 1] = g;
    colors[i * 3 + 2] = b;
  }
  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}
