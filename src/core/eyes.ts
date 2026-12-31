/**
 * Eyeballs.
 *
 * The asset's own low-poly eye is an eight-sided ball: at the scale an eye is
 * seen on screen its silhouette is a visible octagon, which reads as a bead
 * stuck on the face. This builds a smooth ball instead, with a UV layout that
 * puts the gaze direction at the centre of the map, so the iris is a circle by
 * construction rather than by aligning islands.
 */

import * as THREE from 'three';

/** Angular radius of a real iris: an 11.7 mm iris on a 24 mm eyeball. */
export const IRIS_SIN = 5.85 / 12;

/**
 * A sphere whose +Z pole is the centre of the texture.
 *
 * UVs are an orthographic projection of the ball onto the XY plane, so a point
 * at angle t from the gaze axis lands at radius 0.5 * sin(t) in UV. The iris
 * then occupies exactly 0.5 * IRIS_SIN in map units, whatever the radius is.
 */
export function buildEyeball(radius: number, widthSegments = 56, heightSegments = 40): THREE.BufferGeometry {
  const geom = new THREE.SphereGeometry(radius, widthSegments, heightSegments);
  const pos = geom.getAttribute('position') as THREE.BufferAttribute;
  const uv = geom.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    // Clamp to the disc so the hidden back hemisphere never samples outside.
    const r = Math.hypot(x, y);
    const s = r > radius ? radius / r : 1;
    uv.setXY(i, 0.5 + 0.5 * (x * s) / radius, 0.5 + 0.5 * (y * s) / radius);
  }
  uv.needsUpdate = true;
  geom.computeVertexNormals();
  return geom;
}

/** Map radius the iris occupies in `buildEyeball`'s UV layout. */
export const IRIS_UV_RADIUS = 0.5 * IRIS_SIN;
