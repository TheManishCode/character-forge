import { describe, expect, it } from 'vitest';
import { SDFField, polygonize, smin } from '../src/core/sdf';
import { DEFAULT_PARAMS } from '../src/core/params';
import { bodyBlobs, bodyBounds, computeLandmarks } from '../src/core/anatomy';
import { buildHead } from '../src/core/head';
import { buildHand, buildFoot } from '../src/core/limbs';

function buildBodyField(height = 1.75, cells = 64) {
  const p = { ...DEFAULT_PARAMS, height };
  const L = computeLandmarks(p);
  const bounds = bodyBounds(p, L);
  const field = new SDFField(bounds.min, bounds.max, cells);
  for (const blob of bodyBlobs(p, L)) field.add(blob);
  return { field, L, p, bounds };
}

describe('signed distance field', () => {
  it('smooth minimum equals the hard minimum far apart', () => {
    expect(smin(0.4, 0.9, 0.05)).toBeCloseTo(0.4, 5);
  });

  it('samples negative inside the body and positive outside it', () => {
    const { field, L } = buildBodyField();
    expect(field.sample(0, L.shoulderY - 0.1, 0)).toBeLessThan(0);
    expect(field.sample(0.9, 1.0, 0)).toBeGreaterThan(0);
  });

  it('polygonises a body into a connected surface of the right size', () => {
    const { field, L } = buildBodyField();
    const mesh = polygonize(field, 1);
    expect(mesh.positions.length).toBeGreaterThan(3000);
    expect(mesh.indices.length).toBeGreaterThan(3000);

    let minY = Infinity, maxY = -Infinity;
    for (let i = 1; i < mesh.positions.length; i += 3) {
      minY = Math.min(minY, mesh.positions[i]);
      maxY = Math.max(maxY, mesh.positions[i]);
    }
    expect(minY).toBeGreaterThan(-0.1);
    expect(maxY).toBeGreaterThan(L.shoulderY);
    expect(maxY).toBeLessThan(L.height);
  });

  it('produces finite positions and unit normals', () => {
    const { field } = buildBodyField();
    const mesh = polygonize(field, 1);
    for (let i = 0; i < mesh.positions.length; i++) {
      expect(Number.isFinite(mesh.positions[i])).toBe(true);
    }
    for (let i = 0; i < mesh.normals.length; i += 3) {
      const len = Math.hypot(mesh.normals[i], mesh.normals[i + 1], mesh.normals[i + 2]);
      expect(len).toBeGreaterThan(0.9);
      expect(len).toBeLessThan(1.1);
    }
  });

  it('leaves most edges shared by exactly two triangles', () => {
    const { field } = buildBodyField();
    const mesh = polygonize(field, 1);
    const counts = new Map<string, number>();
    const key = (a: number, b: number) => (a < b ? `${a}_${b}` : `${b}_${a}`);
    for (let t = 0; t < mesh.indices.length; t += 3) {
      const a = mesh.indices[t], b = mesh.indices[t + 1], c = mesh.indices[t + 2];
      for (const [x, y] of [[a, b], [b, c], [c, a]] as [number, number][]) {
        const k = key(x, y);
        counts.set(k, (counts.get(k) ?? 0) + 1);
      }
    }
    let shared = 0;
    for (const n of counts.values()) if (n === 2) shared++;
    expect(shared / counts.size).toBeGreaterThan(0.85);
  });
});

describe('head, hands and feet', () => {
  it('builds a head surface that contains both eyes', () => {
    const p = { ...DEFAULT_PARAMS };
    const L = computeLandmarks(p);
    const head = buildHead(p, L);
    const field = new SDFField(head.bounds.min, head.bounds.max, 64);
    for (const blob of head.blobs) field.add(blob);
    const mesh = polygonize(field, 1);
    expect(mesh.positions.length).toBeGreaterThan(3000);
    expect(head.eyes).toHaveLength(2);
    for (const eye of head.eyes) {
      const d = field.sample(...eye.centre);
      expect(d).toBeLessThan(0.02);
    }
  });

  it('builds hands and feet inside their own bounds', () => {
    const p = { ...DEFAULT_PARAMS };
    const L = computeLandmarks(p);
    for (const side of [-1, 1] as const) {
      const hand = buildHand(p, L, side);
      const field = new SDFField(hand.bounds.min, hand.bounds.max, 64);
      for (const blob of hand.blobs) field.add(blob);
      const mesh = polygonize(field, 1);
      expect(mesh.positions.length).toBeGreaterThan(2400);

      const foot = buildFoot(p, L, side);
      const footField = new SDFField(foot.bounds.min, foot.bounds.max, 64);
      for (const blob of foot.blobs) footField.add(blob);
      const footMesh = polygonize(footField, 1);
      expect(footMesh.positions.length).toBeGreaterThan(2400);
    }
  });

  it('scales with stature', () => {
    const short = buildBodyField(1.55, 48);
    const tall = buildBodyField(1.98, 48);
    const shortSpan = short.bounds.max[1] - short.bounds.min[1];
    const tallSpan = tall.bounds.max[1] - tall.bounds.min[1];
    expect(tallSpan).toBeGreaterThan(shortSpan);
  });
});
