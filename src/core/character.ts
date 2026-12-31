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
import { ParsedObj, normaliseBase, transformLike, fitProxy, ProxyFit, baseLayerGeometry, buildCc0BodyGeometry, buildCc0HairCards, buildCc0Head, buildCc0HairShell, eyeApertures, EyeAperture, buildBrowGeometry, buildLashGeometry, buildScalpShell, buildScalpCards } from './cc0Head';
import { buildFoot, buildHand, handJoints } from './limbs';
import { garmentField, garmentSpecs } from './garments';
import { buildHair } from './hair';
import { buildEyeball } from './eyes';
import { pigmentLut, pigmentSkinMaterial } from './skinPigment';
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
  stats: { vertices: number; triangles: number; ms: number; pushMoved?: number; pushMax?: number };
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
  cc0Garment?: { parsed: ParsedObj; texture: THREE.Texture | null; fit: ProxyFit | null } | null;
  /** Diagnostic: mount the garments without skinning, to tell a weight fault
   *  from a fit fault. Used by the screenshot hook, never by the UI. */
  noGarmentSkin?: boolean;
  /** Diagnostic: skip garment subdivision, to tell a border fault from a
   *  subdivision fault. */
  noGarmentSubdiv?: boolean;
  /** Diagnostic: leave garment boundary vertices where the fit put them, so an
   *  open hem is not moved along its own normal. */
  pushSkipBoundary?: boolean;
  /** Legs from the same CC0 kit, mounted through the same .mhclo fit path. */
  cc0Pants?: { parsed: ParsedObj; texture: THREE.Texture | null; fit: ProxyFit | null } | null;
  cc0Socks?: { parsed: ParsedObj; texture: THREE.Texture | null; fit: ProxyFit | null } | null;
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
  let cc0Eyes: EyeAperture[] | null = null;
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
  let pushMoved = 0;
  let pushMax = 0;
  let shirtGeometry: THREE.BufferGeometry | null = null;
  let pantsGeometry: THREE.BufferGeometry | null = null;
  let socksGeometry: THREE.BufferGeometry | null = null;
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
    // Skin colour is pigment now, not a painted map: melanin and blood with an
    // oxygen saturation, resolved through the published absorption data and a
    // small LUT. The tone slider moves the melanin, so ancestry changes the
    // colour without a different texture.
    const albedo = skinAlbedoTexture(skinHex, options.cc0Overlays ?? null, true);
    const lut = pigmentLutCache();
    const pigments = {
      melanin: 0.02 + 0.93 * Math.min(1, Math.max(0, (p.skinTone - 1) / 9)),
      blood: 0.06,
      oxygen: 0.7,
    };
    const bodyMat = pigmentSkinMaterial(lut, pigments, albedo);
    disposables.push(bodyMat);
    if (albedo) disposables.push(albedo);
    const rough = skinRoughnessTexture();
    if (rough) {
      bodyMat.roughnessMap = rough;
      disposables.push(rough);
    }
    const bump = skinBumpTexture();
    if (bump) {
      bodyMat.bumpMap = bump;
      bodyMat.bumpScale = 0.0035;
      disposables.push(bump);
    }
    addSkinned(cc0Body, bodyMat, 'body-cc0');
    // The shell-cut base layer is gone. A garment cut out of the body's own
    // surface has no thickness and no inside, so its edge reads as torn paper
    // however smooth the cut is. The shirt is a real mesh from the CC0 asset set.
    // The body carries its own head, hands and feet, so the procedural ones must
    // not be added on top of it.
    cc0Eyes = eyeApertures(cc0Body.getAttribute('position').array as Float32Array, L);
  } else {
    const bodyGeom = geometryFromField(bodyField, 2);
    addSkinned(bodyGeom, skinMat, 'body');
  }



  /**
   * One level of midpoint subdivision, with a record of which original vertex
   * each new vertex descends from.
   *
   * The garment is fitted at 2,068 triangles against a body drawn at 39,852, so
   * each facet is a flat chord across a curved chest and the body rises through
   * the middle of the chord. No amount of pushing vertices out fixes that; the
   * surface needs vertices between the old ones. Weights stay per original
   * vertex, so every midpoint inherits its parent endpoint's base vertex, and
   * the caller resolves that through the .mhclo fit table.
   */
  const subdivideGarment = (geom: THREE.BufferGeometry): { geometry: THREE.BufferGeometry; parentOf: Int32Array } => {
    const pos = geom.getAttribute('position') as THREE.BufferAttribute;
    const uv = geom.getAttribute('uv') as THREE.BufferAttribute | undefined;
    const index = geom.getIndex();
    const positions: number[] = [];
    const uvs: number[] = [];
    const parentOf: number[] = [];
    for (let i = 0; i < pos.count; i++) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      uvs.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0);
      parentOf.push(i);
    }
    const mids = new Map<string, number>();
    const midpoint = (a: number, b: number): number => {
      const key = a < b ? `${a}_${b}` : `${b}_${a}`;
      const hit = mids.get(key);
      if (hit !== undefined) return hit;
      const i = positions.length / 3;
      positions.push(
        (pos.getX(a) + pos.getX(b)) / 2,
        (pos.getY(a) + pos.getY(b)) / 2,
        (pos.getZ(a) + pos.getZ(b)) / 2,
      );
      uvs.push(uv ? (uv.getX(a) + uv.getX(b)) / 2 : 0, uv ? (uv.getY(a) + uv.getY(b)) / 2 : 0);
      // Inherit the endpoint that the .mhclo ties more strongly to the body,
      // so a midpoint across the chest does not take its weights from the hem.
      parentOf.push(a);
      mids.set(key, i);
      return i;
    };
    const out: number[] = [];
    const count = index ? index.count : 0;
    for (let t = 0; t < count; t += 3) {
      const a = index!.getX(t), b = index!.getX(t + 1), c = index!.getX(t + 2);
      const ab = midpoint(a, b), bc = midpoint(b, c), ca = midpoint(c, a);
      out.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(out);
    return { geometry, parentOf: Int32Array.from(parentOf) };
  };

  /**
   * Push a garment out of the body it is worn on.
   *
   * The .mhclo fits against the base mesh, but the body is rendered from the
   * same base at a finer tessellation, and that surface sits outside the coarse
   * one in the hollows: chest, crotch, under the arm. A fixed offset along the
   * garment normal cannot know that, so any vertex whose nearest body vertex is
   * closer than minGap is moved out along its own normal until it clears. This
   * is fitting against the surface that is actually drawn, which is what the
   * patches of skin through the cloth have always been.
   */
  const pushOutsideBody = (g: THREE.BufferGeometry, body: THREE.BufferGeometry, minGap: number): { moved: number; max: number } => {
    const gp = g.getAttribute('position') as THREE.BufferAttribute;
    const gn = g.getAttribute('normal') as THREE.BufferAttribute;
    const bp = body.getAttribute('position') as THREE.BufferAttribute;
    const bidx = body.getIndex();
    const triCount = bidx ? bidx.count / 3 : Math.floor(bp.count / 3);
    const tri = (t: number): [number, number, number] => (bidx
      ? [bidx.getX(t * 3), bidx.getX(t * 3 + 1), bidx.getX(t * 3 + 2)]
      : [t * 3, t * 3 + 1, t * 3 + 2]);
    // Grid over the body's triangles, so the nearest-surface search looks at a
    // few hundred candidates instead of forty thousand.
    const cell = 0.03;
    const key = (x: number, y: number, z: number) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
    const grid = new Map<string, number[]>();
    const centroid = (t: number): [number, number, number] => {
      const [a, b, c] = tri(t);
      return [
        (bp.getX(a) + bp.getX(b) + bp.getX(c)) / 3,
        (bp.getY(a) + bp.getY(b) + bp.getY(c)) / 3,
        (bp.getZ(a) + bp.getZ(b) + bp.getZ(c)) / 3,
      ];
    };
    for (let t = 0; t < triCount; t++) {
      const [cx, cy, cz] = centroid(t);
      const k = key(cx, cy, cz);
      const bucket = grid.get(k);
      if (bucket) bucket.push(t); else grid.set(k, [t]);
    }
    // Closest point on a triangle to p, by Ericson's barycentric method.
    const closestOnTriangle = (t: number, px: number, py: number, pz: number): { d2: number; nx: number; ny: number; nz: number } => {
      const [ia, ib, ic] = tri(t);
      const ax = bp.getX(ia), ay = bp.getY(ia), az = bp.getZ(ia);
      const bx = bp.getX(ib), by = bp.getY(ib), bz = bp.getZ(ib);
      const cx = bp.getX(ic), cy = bp.getY(ic), cz = bp.getZ(ic);
      const abx = bx - ax, aby = by - ay, abz = bz - az;
      const acx = cx - ax, acy = cy - ay, acz = cz - az;
      const apx = px - ax, apy = py - ay, apz = pz - az;
      const d1 = abx * apx + aby * apy + abz * apz;
      const d2 = acx * apx + acy * apy + acz * apz;
      let qx = ax, qy = ay, qz = az;
      if (d1 <= 0 && d2 <= 0) {
        qx = ax; qy = ay; qz = az;
      } else {
        const bpx = px - bx, bpy = py - by, bpz = pz - bz;
        const d3 = abx * bpx + aby * bpy + abz * bpz;
        const d4 = acx * bpx + acy * bpy + acz * bpz;
        if (d3 >= 0 && d4 <= d3) {
          qx = bx; qy = by; qz = bz;
        } else {
          const vc = d1 * d4 - d3 * d2;
          if (vc <= 0 && d1 >= 0 && d3 <= 0) {
            const v = d1 / (d1 - d3);
            qx = ax + abx * v; qy = ay + aby * v; qz = az + abz * v;
          } else {
            const cpx = px - cx, cpy = py - cy, cpz = pz - cz;
            const d5 = abx * cpx + aby * cpy + abz * cpz;
            const d6 = acx * cpx + acy * cpy + acz * cpz;
            if (d6 >= 0 && d5 <= d6) {
              qx = cx; qy = cy; qz = cz;
            } else {
              const vb = d5 * d2 - d1 * d6;
              if (vb <= 0 && d2 >= 0 && d6 <= 0) {
                const w = d2 / (d2 - d6);
                qx = ax + acx * w; qy = ay + acy * w; qz = az + acz * w;
              } else {
                const va = d3 * d6 - d5 * d4;
                if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
                  const w = (d4 - d3) / ((d4 - d3) + (d5 - d6));
                  qx = bx + (cx - bx) * w; qy = by + (cy - by) * w; qz = bz + (cz - bz) * w;
                } else {
                  const denom = 1 / (va + vb + vc);
                  const v = vb * denom, w = vc * denom;
                  qx = ax + abx * v + acx * w;
                  qy = ay + aby * v + acy * w;
                  qz = az + abz * v + acz * w;
                }
              }
            }
          }
        }
      }
      const ex = px - qx, ey = py - qy, ez = pz - qz;
      const nx = aby * acz - abz * acy;
      const ny = abz * acx - abx * acz;
      const nz = abx * acy - aby * acx;
      return { d2: ex * ex + ey * ey + ez * ez, nx, ny, nz };
    };
    // Boundary vertices carry the garment's outline. Pushing them along their
    // normals moves the silhouette itself, which turns a straight hem into a
    // zigzag, so they can be held back while the interior is cleared.
    let boundary: Uint8Array | null = null;
    if (options.pushSkipBoundary && bidx) {
      boundary = new Uint8Array(gp.count);
      const edges = new Map<string, number>();
      const gi = g.getIndex();
      if (gi) {
        for (let t = 0; t < gi.count; t += 3) {
          const a = gi.getX(t), b = gi.getX(t + 1), c = gi.getX(t + 2);
          for (const [p1, p2] of [[a, b], [b, c], [c, a]] as const) {
            const k = p1 < p2 ? `${p1}_${p2}` : `${p2}_${p1}`;
            edges.set(k, (edges.get(k) ?? 0) + 1);
          }
        }
        for (const [k, n] of edges) {
          if (n !== 1) continue;
          const [p1, p2] = k.split('_').map(Number);
          boundary[p1] = 1;
          boundary[p2] = 1;
        }
      }
    }
    let moved = 0;
    let max = 0;
    for (let v = 0; v < gp.count; v++) {
      if (boundary && boundary[v]) continue;
      const px = gp.getX(v), py = gp.getY(v), pz = gp.getZ(v);
      let bestD2 = Infinity;
      let bnx = 0, bny = 0, bnz = 0;
      const cx0 = Math.floor(px / cell), cy0 = Math.floor(py / cell), cz0 = Math.floor(pz / cell);
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          for (let dz = -1; dz <= 1; dz++) {
            const bucket = grid.get(`${cx0 + dx},${cy0 + dy},${cz0 + dz}`);
            if (!bucket) continue;
            for (const t of bucket) {
              const r = closestOnTriangle(t, px, py, pz);
              if (r.d2 < bestD2) { bestD2 = r.d2; bnx = r.nx; bny = r.ny; bnz = r.nz; }
            }
          }
        }
      }
      if (!Number.isFinite(bestD2)) continue;
      const dist = Math.sqrt(bestD2);
      // Distance to the surface, not to the nearest vertex. The body's own
      // vertices are about a centimetre apart, so a vertex-distance test
      // under-reports by up to half that, which is exactly the size of the
      // patches it was failing to explain.
      const depth = dist;
      void bnx; void bny; void bnz;
      if (depth >= minGap) continue;
      const push = minGap - depth;
      gp.setXYZ(v, px + gn.getX(v) * push, py + gn.getY(v) * push, pz + gn.getZ(v) * push);
      moved += 1;
      if (push > max) max = push;
    }
    gp.needsUpdate = true;
    return { moved, max };
  };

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

  // The garment is its own mesh with its own topology, fitted onto the body
  // through the asset's .mhclo: each garment vertex hangs from three base
  // vertices with barycentric weights plus an offset. Its skin weights come from
  // the body's own MakeHuman weights via the dominant base vertex, so the shirt
  // deforms with the figure instead of drifting against it.
  if (options.cc0Head && options.cc0Garment) {
    const { parsed, texture, fit } = options.cc0Garment;
    const fitted = fit ? fitProxy(parsed, fit, options.cc0Head) : null;
    const seated = fitted ? { ...parsed, positions: fitted } : parsed;
    const norm = transformLike(seated, options.cc0Head, L.height);
    let g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(norm.positions, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(norm.uvs, 2));
    g.setIndex(new THREE.BufferAttribute(norm.indices, 1));
    g.computeVertexNormals();
    const sub = options.noGarmentSubdiv
      ? { geometry: g, parentOf: Int32Array.from({ length: g.getAttribute('position').count }, (_, i) => i) }
      : subdivideGarment(g);
    g = sub.geometry;
    g.computeVertexNormals();
    // Lift the cloth off the skin. The .mhclo fits against the base mesh's own
    // vertices, but the body is rendered subdivided, and subdivision pushes the
    // surface outward past the garment in places, which is what shows as patches
    // of skin through a white shirt. A millimetre and a half of clearance along
    // the garment's own normals covers it without lifting the collar off the neck.
    {
      const gp = g.getAttribute('position') as THREE.BufferAttribute;
      const gn = g.getAttribute('normal') as THREE.BufferAttribute;
      for (let i = 0; i < gp.count; i++) {
        gp.setXYZ(i, gp.getX(i) + gn.getX(i) * 0.0030, gp.getY(i) + gn.getY(i) * 0.0030, gp.getZ(i) + gn.getZ(i) * 0.0030);
      }
      gp.needsUpdate = true;
    }
    if (cc0BodyGeom) { const p = pushOutsideBody(g, cc0BodyGeom, 0.006); pushMoved += p.moved; pushMax = Math.max(pushMax, p.max); }
    if (fit && !options.noGarmentSkin) {
      const total = g.getAttribute('position').count;
      const src = new Int32Array(total);
      const srcProxy = parsed.sourceVertex;
      for (let v = 0; v < total; v++) {
        const parent = sub.parentOf[v] ?? v;
        const pv = srcProxy ? srcProxy[parent] : parent;
        let best = 0;
        let bestW = -1;
        for (let k = 0; k < 3; k++) {
          const w = fit.weight[pv * 3 + k];
          if (w > bestW) { bestW = w; best = fit.index[pv * 3 + k]; }
        }
        src[v] = best;
      }
      g.userData.sourceVertex = src;
    }
    // The kit's diffuse maps are near-white cloth, so two garments in it read as
    // one long white tube. The outfit colour tints the map instead of replacing
    // it, which keeps the cloth texture and gives the shirt and the trousers
    // different colours.
    const mat = new THREE.MeshStandardMaterial({
      map: texture,
      color: new THREE.Color(p.outfit.topColor ?? '#3f4a56'),
      roughness: 0.92,
      metalness: 0,
      side: THREE.DoubleSide,
    });
    shirtGeometry = g;
    addSkinned(g, mat, 'garment-shirt');
    disposables.push(mat);
  }

  // Trousers, from the same kit and through the same fit path as the shirt:
  // .mhclo barycentric fit, skin weights from the dominant base vertex, and the
  // same 3 mm clearance. Anything the shirt gets right, this gets right.
  if (options.cc0Head && options.cc0Socks) {
    const { parsed, texture, fit } = options.cc0Socks;
    const fitted = fit ? fitProxy(parsed, fit, options.cc0Head) : null;
    const seated = fitted ? { ...parsed, positions: fitted } : parsed;
    const norm = transformLike(seated, options.cc0Head, L.height);
    let g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(norm.positions, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(norm.uvs, 2));
    g.setIndex(new THREE.BufferAttribute(norm.indices, 1));
    g.computeVertexNormals();
    const sub = options.noGarmentSubdiv
      ? { geometry: g, parentOf: Int32Array.from({ length: g.getAttribute('position').count }, (_, i) => i) }
      : subdivideGarment(g);
    g = sub.geometry;
    g.computeVertexNormals();
    {
      const gp = g.getAttribute('position') as THREE.BufferAttribute;
      const gn = g.getAttribute('normal') as THREE.BufferAttribute;
      for (let i = 0; i < gp.count; i++) {
        gp.setXYZ(i, gp.getX(i) + gn.getX(i) * 0.0030, gp.getY(i) + gn.getY(i) * 0.0030, gp.getZ(i) + gn.getZ(i) * 0.0030);
      }
      gp.needsUpdate = true;
    }
    if (cc0BodyGeom) { const p = pushOutsideBody(g, cc0BodyGeom, 0.006); pushMoved += p.moved; pushMax = Math.max(pushMax, p.max); }
    if (fit && !options.noGarmentSkin) {
      const total = g.getAttribute('position').count;
      const src = new Int32Array(total);
      const srcProxy = parsed.sourceVertex;
      for (let v = 0; v < total; v++) {
        const parent = sub.parentOf[v] ?? v;
        const pv = srcProxy ? srcProxy[parent] : parent;
        let best = 0;
        let bestW = -1;
        for (let k = 0; k < 3; k++) {
          const w = fit.weight[pv * 3 + k];
          if (w > bestW) { bestW = w; best = fit.index[pv * 3 + k]; }
        }
        src[v] = best;
      }
      g.userData.sourceVertex = src;
    }
    const mat = new THREE.MeshStandardMaterial({
      map: texture,
      color: new THREE.Color('#1b1f26'),
      roughness: 0.95,
      metalness: 0,
      side: THREE.DoubleSide,
    });
    socksGeometry = g;
    addSkinned(g, mat, 'garment-socks');
    disposables.push(mat);
  }

  if (options.cc0Head && options.cc0Pants) {
    const { parsed, texture, fit } = options.cc0Pants;
    const fitted = fit ? fitProxy(parsed, fit, options.cc0Head) : null;
    const seated = fitted ? { ...parsed, positions: fitted } : parsed;
    const norm = transformLike(seated, options.cc0Head, L.height);
    let g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(norm.positions, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(norm.uvs, 2));
    g.setIndex(new THREE.BufferAttribute(norm.indices, 1));
    g.computeVertexNormals();
    const sub = options.noGarmentSubdiv
      ? { geometry: g, parentOf: Int32Array.from({ length: g.getAttribute('position').count }, (_, i) => i) }
      : subdivideGarment(g);
    g = sub.geometry;
    g.computeVertexNormals();
    {
      const gp = g.getAttribute('position') as THREE.BufferAttribute;
      const gn = g.getAttribute('normal') as THREE.BufferAttribute;
      for (let i = 0; i < gp.count; i++) {
        gp.setXYZ(i, gp.getX(i) + gn.getX(i) * 0.0030, gp.getY(i) + gn.getY(i) * 0.0030, gp.getZ(i) + gn.getZ(i) * 0.0030);
      }
      gp.needsUpdate = true;
    }
    if (cc0BodyGeom) { const p = pushOutsideBody(g, cc0BodyGeom, 0.006); pushMoved += p.moved; pushMax = Math.max(pushMax, p.max); }
    if (fit && !options.noGarmentSkin) {
      const total = g.getAttribute('position').count;
      const src = new Int32Array(total);
      const srcProxy = parsed.sourceVertex;
      for (let v = 0; v < total; v++) {
        const parent = sub.parentOf[v] ?? v;
        const pv = srcProxy ? srcProxy[parent] : parent;
        let best = 0;
        let bestW = -1;
        for (let k = 0; k < 3; k++) {
          const w = fit.weight[pv * 3 + k];
          if (w > bestW) { bestW = w; best = fit.index[pv * 3 + k]; }
        }
        src[v] = best;
      }
      g.userData.sourceVertex = src;
    }
    const mat = new THREE.MeshStandardMaterial({
      map: texture,
      color: new THREE.Color(p.outfit.bottomColor ?? '#2a3038'),
      roughness: 0.95,
      metalness: 0,
      side: THREE.DoubleSide,
    });
    pantsGeometry = g;
    addSkinned(g, mat, 'garment-pants');
    disposables.push(mat);
  }

  // Layering. The shirt and the trousers overlap between the shirt hem and the
  // trouser waistband, and both were cleared only against the body, so the two
  // cloths intersect each other and the waistband shows through the shirt as a
  // torn band. The shirt is worn over the trousers, so it is cleared against
  // them as well. The trousers sit over the socks by the same rule.
  if (pantsGeometry && socksGeometry) {
    const layered = pushOutsideBody(pantsGeometry, socksGeometry, 0.006);
    pushMoved += layered.moved;
    pushMax = Math.max(pushMax, layered.max);
  }
  if (shirtGeometry && pantsGeometry) {
    const layered = pushOutsideBody(shirtGeometry, pantsGeometry, 0.006);
    pushMoved += layered.moved;
    pushMax = Math.max(pushMax, layered.max);
  }

  // Hair.
  const hair = buildHair(p, L, head, res.hair);
  if (options.cc0Head && p.hairStyle !== 'bald') {
    // Cards, not the proxy. The proxy is a moulded shell: it reads as a swim cap
    // whichever way it is seated. The cards are ribbons rooted on the scalp, each
    // carrying a strand alpha, so the hairline breaks up and the strands catch
    // light on their own surfaces instead of on the skull's.
    const cards = buildScalpCards(cc0BodyGeom!, L, p.hairColor, 0.9, p.hairStyle);
    if (cards) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(cards.positions, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(cards.normals, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(cards.uvs, 2));
      g.setAttribute('color', new THREE.BufferAttribute(cards.colours, 3));
      g.setIndex(new THREE.BufferAttribute(cards.indices, 1));
      const alpha = strandAlphaTexture();
      // The strand alpha is what makes the edge break up, but a card is a flat
      // ribbon and a shiny one catches the environment as a broad white sheen, so
      // the roughness is high and the environment is turned down: hair should
      // read as dark with narrow highlights, not as pale ribbon.
      const mat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.86,
        metalness: 0,
        envMapIntensity: 0.35,
        alphaMap: alpha,
        transparent: true,
        alphaTest: 0.32,
        side: THREE.DoubleSide,
        depthWrite: true,
      });
      addSkinned(g, mat, 'hair-cards', 'Head');
      disposables.push(mat, alpha);
    }
    // The scalp shell stays behind the cards: it is what stops the gaps between
    // strands showing bare skin as a pale rim along the hairline.
        // The shell's cut follows the same raised, receding, wobbling line as the
    // card roots, so its own hard edge sits under them and is never the outline.
    const cap = (options.scalpShell ?? true)
      ? buildScalpShell(cc0BodyGeom!, L, 0.0022, (x, z, hh) => {
          const lateral = Math.min(1, Math.abs(x) / Math.max(1e-5, hh * 0.42));
          const frontness = Math.max(0, Math.min(1, z / Math.max(1e-5, hh * 0.32)));
          const temple = Math.exp(-Math.pow((lateral - 0.62) / 0.16, 2)) * frontness;
          return hh * 0.045 + hh * 0.085 * temple + hh * 0.05 * lateral + hh * 0.075 * frontness;
        })
      : null;
    if (cap) {
      const capMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(p.hairColor).multiplyScalar(0.30),
        roughness: 0.86,
        metalness: 0,
      });
      addSkinned(cap, capMat, 'scalp', 'Head');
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
    // A smooth ball behind the lid opening, mapped so the iris is a circle by
    // construction. The asset's own eye is an eight-sided ball: its silhouette
    // is a visible octagon at the size an eye is seen.
    const sockets: EyeAperture[] = cc0Eyes ?? head.eyes.map((e) => ({
      side: e.side,
      centre: e.centre,
      radius: e.radius,
      squash: 1,
      halfWidth: e.radius,
      halfHeight: e.radius,
    }));
    const useAperture = !!cc0Eyes && !!options.cc0EyeTexture;
    for (const eye of sockets) {
      const bone = rig.bones.Head;
      const world = bone.getWorldPosition(new THREE.Vector3());
      const root = new THREE.Object3D();
      root.name = eye.side > 0 ? 'eye-left' : 'eye-right';
      root.position.set(eye.centre[0] - world.x, eye.centre[1] - world.y, eye.centre[2] - world.z);
      if (useAperture) {
        const geom = buildEyeball(eye.radius);
        const mat = new THREE.MeshStandardMaterial({
          map: options.cc0EyeTexture,
          roughness: 0.14,
          metalness: 0,
          envMapIntensity: 0.9,
        });
        const mesh = new THREE.Mesh(geom, mat);
        mesh.name = 'eyeball';
        // Flattened along the gaze axis: a round ball of the size an eye needs
        // to fill the opening would stand several millimetres proud of the lid.
        mesh.scale.set(1, 1, eye.squash);
        root.add(mesh);
        meshes.push(mesh);
        disposables.push(geom, mat);
      } else {
        const geom = new THREE.SphereGeometry(eye.radius, 28, 20);
        const mesh = new THREE.Mesh(geom, eyeMat);
        mesh.scale.set(1, 0.78, 0.92);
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
      bone.add(root);
    }
    // Brows and lashes, draped on the face the mesh actually has.
    if (cc0BodyGeom) {
      const browTone = new THREE.Color(p.hairColor).multiplyScalar(0.55);
      const browMat = new THREE.MeshStandardMaterial({ color: browTone, roughness: 0.78, metalness: 0, side: THREE.DoubleSide });
      const lashMat = new THREE.MeshStandardMaterial({ color: browTone.clone().multiplyScalar(0.45), roughness: 0.6, metalness: 0, side: THREE.DoubleSide });
      for (const ap of sockets) {
        const browGeom = buildBrowGeometry(cc0BodyGeom, ap);
        addSkinned(browGeom, browMat, ap.side > 0 ? 'brow-left' : 'brow-right', 'Head');
        const lashGeom = buildLashGeometry(cc0BodyGeom, ap);
        addSkinned(lashGeom, lashMat, ap.side > 0 ? 'lashes-left' : 'lashes-right', 'Head');
        disposables.push(browGeom, lashGeom);
      }
      disposables.push(browMat, lashMat);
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
    stats: { vertices, triangles: Math.round(triangles), ms: Math.round(performance.now() - t0), pushMoved, pushMax: +(pushMax * 1000).toFixed(2) },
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

/** One LUT per page: 8192 spectra, computed once. */
let pigmentLutOnce: ReturnType<typeof pigmentLut> | null = null;
function pigmentLutCache(): ReturnType<typeof pigmentLut> {
  if (!pigmentLutOnce) pigmentLutOnce = pigmentLut();
  return pigmentLutOnce;
}
