/**
 * The head is its own field, sampled far finer than the body because a face is
 * where the eye goes first. Everything here is expressed as fractions of head
 * height, so a bigger head is the same head scaled, and the shape parameters
 * move landmarks rather than adding arbitrary bumps.
 */

import { Blob, sdCapsule, sdEllipsoid, sdRoundCone, Vec3 } from './sdf';
import { CharacterParams } from './params';
import { Landmarks } from './anatomy';

export interface HeadGeometry {
  blobs: Blob[];
  bounds: { min: Vec3; max: Vec3 };
  /** Eye centres in world space, for the eyeball meshes. */
  eyes: { centre: Vec3; radius: number; side: -1 | 1 }[];
  /** Beard region reference: chin point and jaw width, for stubble shading. */
  beard: { chin: Vec3; jawHalf: number; mouth: Vec3 };
}

export function buildHead(p: CharacterParams, L: Landmarks): HeadGeometry {
  const hh = L.headHeight;
  const cz = L.headCentre[2];
  const baseY = L.chinY;

  const faceW = 0.92 + 0.17 * p.faceWidth;
  const width = hh * 0.72 * faceW;
  const depth = hh * 0.88;
  const halfW = width * 0.5;

  const blobs: Blob[] = [];
  const add = (sdf: Blob['sdf'], min: Vec3, max: Vec3, blend = hh * 0.03, subtract = false) =>
    blobs.push({ sdf, min, max, blend, subtract });
  const box = (c: Vec3, r: Vec3): { min: Vec3; max: Vec3 } => ({
    min: [c[0] - r[0], c[1] - r[1], c[2] - r[2]],
    max: [c[0] + r[0], c[1] + r[1], c[2] + r[2]],
  });

  // Cranium: the mass above and behind the face.
  const craniumC: Vec3 = [0, baseY + hh * 0.62, cz - hh * 0.03];
  const craniumR: Vec3 = [halfW, hh * 0.40, depth * 0.47];
  add(sdEllipsoid(craniumC[0], craniumC[1], craniumC[2], craniumR[0], craniumR[1], craniumR[2]), ...(Object.values(box(craniumC, craniumR)) as [Vec3, Vec3]));

  // Forehead plane, slightly forward of the cranium.
  const foreC: Vec3 = [0, baseY + hh * 0.74, cz + hh * 0.10];
  const foreR: Vec3 = [halfW * 0.86, hh * 0.16, hh * 0.16];
  add(sdEllipsoid(foreC[0], foreC[1], foreC[2], foreR[0], foreR[1], foreR[2]), ...(Object.values(box(foreC, foreR)) as [Vec3, Vec3]), hh * 0.05);

  // Mid face: maxilla and cheekbones.
  const midC: Vec3 = [0, baseY + hh * 0.40, cz + hh * 0.10];
  const midR: Vec3 = [halfW * 0.80, hh * 0.19, hh * 0.20];
  add(sdEllipsoid(midC[0], midC[1], midC[2], midR[0], midR[1], midR[2]), ...(Object.values(box(midC, midR)) as [Vec3, Vec3]), hh * 0.05);

  for (const s of [-1, 1] as const) {
    const cb: Vec3 = [s * halfW * (0.62 + 0.10 * p.cheekbone), baseY + hh * 0.46, cz + hh * 0.06];
    const cbr: Vec3 = [halfW * 0.24, hh * 0.075, hh * 0.09];
    add(sdEllipsoid(cb[0], cb[1], cb[2], cbr[0], cbr[1], cbr[2]), ...(Object.values(box(cb, cbr)) as [Vec3, Vec3]), hh * 0.04);
  }

  // Jaw and chin.
  const jawW = halfW * (0.74 + 0.26 * p.jawWidth);
  const jawC: Vec3 = [0, baseY + hh * 0.22, cz + hh * 0.055];
  const jawR: Vec3 = [jawW, hh * 0.15, hh * 0.19];
  add(sdEllipsoid(jawC[0], jawC[1], jawC[2], jawR[0], jawR[1], jawR[2]), ...(Object.values(box(jawC, jawR)) as [Vec3, Vec3]), hh * 0.06);

  const chinC: Vec3 = [0, baseY + hh * 0.075 + hh * 0.03 * p.chinLength, cz + hh * (0.14 + 0.03 * p.chinLength)];
  const chinR: Vec3 = [halfW * 0.34, hh * 0.065, hh * 0.075];
  add(sdEllipsoid(chinC[0], chinC[1], chinC[2], chinR[0], chinR[1], chinR[2]), ...(Object.values(box(chinC, chinR)) as [Vec3, Vec3]), hh * 0.05);

  // Brow ridge.
  const browC: Vec3 = [0, baseY + hh * (0.55 + 0.02 * p.browRidge), cz + hh * (0.20 + 0.03 * p.browRidge)];
  const browR: Vec3 = [halfW * 0.72, hh * 0.035, hh * 0.05];
  add(sdEllipsoid(browC[0], browC[1], browC[2], browR[0], browR[1], browR[2]), ...(Object.values(box(browC, browR)) as [Vec3, Vec3]), hh * 0.05);

  // Nose: bridge ridge, then a tapered tip with wings.
  const noseBaseY = baseY + hh * (0.34 + 0.03 * p.noseLength);
  const noseTopY = baseY + hh * 0.52;
  const noseW = halfW * (0.16 + 0.16 * p.noseWidth);
  const bridgeZ = cz + hh * (0.20 + 0.06 * p.noseBridge);
  const tipZ = cz + hh * (0.28 + 0.07 * p.noseLength + 0.03 * p.noseBridge);
  add(sdRoundCone([0, noseTopY, bridgeZ], [0, noseBaseY + hh * 0.012, tipZ], hh * 0.028, hh * 0.038),
    [-noseW * 2, noseBaseY - hh * 0.05, bridgeZ - hh * 0.06], [noseW * 2, noseTopY + hh * 0.04, tipZ + hh * 0.05], hh * 0.03);
  for (const s of [-1, 1] as const) {
    const wing: Vec3 = [s * noseW, noseBaseY + hh * 0.005, tipZ - hh * 0.02];
    const wr: Vec3 = [noseW * 0.62, hh * 0.028, hh * 0.032];
    add(sdEllipsoid(wing[0], wing[1], wing[2], wr[0], wr[1], wr[2]), ...(Object.values(box(wing, wr)) as [Vec3, Vec3]), hh * 0.03);
  }

  // Lips.
  const lipY = baseY + hh * (0.20 + 0.01 * p.lipFullness);
  const lipZ = cz + hh * (0.19 + 0.01 * p.chinLength);
  const lipHalf = halfW * (0.26 + 0.10 * p.lipFullness);
  const lipT = hh * (0.014 + 0.022 * p.lipFullness);
  const upper: Vec3 = [0, lipY + lipT * 1.15, lipZ];
  const lower: Vec3 = [0, lipY - lipT * 1.25, lipZ - hh * 0.004];
  add(sdEllipsoid(upper[0], upper[1], upper[2], lipHalf, lipT, hh * 0.03), ...(Object.values(box(upper, [lipHalf, lipT * 1.5, hh * 0.04])) as [Vec3, Vec3]), hh * 0.02);
  add(sdEllipsoid(lower[0], lower[1], lower[2], lipHalf * 0.92, lipT * 1.15, hh * 0.032), ...(Object.values(box(lower, [lipHalf, lipT * 1.5, hh * 0.04])) as [Vec3, Vec3]), hh * 0.02);

  // Eye sockets, carved, then the brow shelf above them.
  const eyeY = baseY + hh * 0.475;
  const eyeX = halfW * (0.36 + 0.10 * p.eyeSpacing);
  const eyeR = hh * (0.085 + 0.02 * p.eyeSize);
  const eyeZ = cz + hh * 0.155;
  for (const s of [-1, 1] as const) {
    const socket: Vec3 = [s * eyeX, eyeY, eyeZ];
    const sr: Vec3 = [eyeR * 1.25, eyeR * 0.92, eyeR * 1.2];
    add(sdEllipsoid(socket[0], socket[1], socket[2], sr[0], sr[1], sr[2]), ...(Object.values(box(socket, sr)) as [Vec3, Vec3]), hh * 0.02, true);
  }

  // Ears.
  for (const s of [-1, 1] as const) {
    const ear: Vec3 = [s * halfW * 0.96, baseY + hh * 0.45, cz - hh * 0.06];
    const er: Vec3 = [hh * 0.035 * (0.8 + 0.5 * p.earSize), hh * 0.10 * (0.8 + 0.5 * p.earSize), hh * 0.055];
    add(sdEllipsoid(ear[0], ear[1], ear[2], er[0], er[1], er[2], 0, s * 0.22), ...(Object.values(box(ear, er)) as [Vec3, Vec3]), hh * 0.03);
  }

  // Neck stub so the head field meets the body's neck without a gap.
  const neckR = hh * 0.24;
  const neckBottom = baseY - hh * 0.30;
  add(sdCapsule([0, neckBottom, cz - hh * 0.05], [0, baseY + hh * 0.16, cz - hh * 0.03], neckR),
    [-neckR * 2.2, neckBottom - neckR, cz - neckR * 2.4], [neckR * 2.2, baseY + hh * 0.3, cz + neckR * 1.2], hh * 0.04);

  const bounds = {
    min: [-halfW * 1.25, neckBottom - hh * 0.06, cz - depth * 0.62] as Vec3,
    max: [halfW * 1.25, baseY + hh * 1.03, cz + hh * 0.42] as Vec3,
  };

  const eyes = ([-1, 1] as const).map((side) => ({
    centre: [side * eyeX, eyeY + hh * 0.004, eyeZ - hh * 0.035] as Vec3,
    radius: hh * 0.052 * (0.94 + 0.16 * p.eyeSize),
    side,
  }));

  return {
    blobs,
    bounds,
    eyes,
    beard: { chin: chinC, jawHalf: jawW, mouth: [0, lipY, lipZ] as Vec3 },
  };
}
