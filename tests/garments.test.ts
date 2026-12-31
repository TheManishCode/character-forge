import { describe, expect, it } from 'vitest';
import { SDFField, polygonize } from '../src/core/sdf';
import { DEFAULT_PARAMS } from '../src/core/params';
import { bodyBlobs, bodyBounds, computeLandmarks } from '../src/core/anatomy';
import { garmentField, garmentSpecs } from '../src/core/garments';
import { buildHair } from '../src/core/hair';
import { buildHead } from '../src/core/head';

function bodyField(cells = 56) {
  const p = { ...DEFAULT_PARAMS };
  const L = computeLandmarks(p);
  const bounds = bodyBounds(p, L);
  const field = new SDFField(bounds.min, bounds.max, cells);
  for (const blob of bodyBlobs(p, L)) field.add(blob);
  return { field, p, L };
}

describe('clothing', () => {
  it('lists a garment per worn slot', () => {
    const specs = garmentSpecs(DEFAULT_PARAMS);
    // Trousers are built one leg per side, so 'bottom' appears twice.
    expect(specs.map((s) => s.slot)).toEqual(['top', 'bottom', 'bottom', 'shoes']);
    expect(specs.filter((s) => s.slot === 'bottom').map((s) => s.side).sort()).toEqual([-1, 1]);
  });

  it('adds an outer layer when one is selected', () => {
    const specs = garmentSpecs({ ...DEFAULT_PARAMS, outfit: { ...DEFAULT_PARAMS.outfit, outer: 'jacket' } });
    expect(specs.map((s) => s.slot)).toContain('outer');
  });

  it('generates a shirt surface that sits just outside the body', () => {
    const { field: body, p, L } = bodyField();
    const spec = garmentSpecs(p).find((s) => s.slot === 'top')!;
    const { field } = garmentField(p, L, spec, 52);
    const mesh = polygonize(field, 1);
    expect(mesh.positions.length).toBeGreaterThan(1500);

    let sum = 0;
    let n = 0;
    for (let i = 0; i < mesh.positions.length; i += 3) {
      const d = body.sample(mesh.positions[i], mesh.positions[i + 1], mesh.positions[i + 2]);
      if (!Number.isFinite(d)) continue;
      sum += d;
      n++;
    }
    const mean = sum / n;
    expect(mean).toBeGreaterThan(0);
    expect(mean).toBeLessThan(0.05);
  });

  it('fits the same garment to a heavier body without changing the code path', () => {
    const heavy = { ...DEFAULT_PARAMS, build: 0.95 };
    const L = computeLandmarks(heavy);
    const spec = garmentSpecs(heavy).find((s) => s.slot === 'top')!;
    const { field } = garmentField(heavy, L, spec, 44);
    const mesh = polygonize(field, 1);
    expect(mesh.positions.length).toBeGreaterThan(800);
  });
});

describe('hair', () => {
  it('grows strand cards for a carded style and none for bald', () => {
    const p = { ...DEFAULT_PARAMS, hairStyle: 'long-wavy' as const };
    const L = computeLandmarks(p);
    const head = buildHead(p, L);
    const wavy = buildHair(p, L, head, 48);
    expect(wavy.cards).not.toBeNull();
    expect(wavy.cards!.positions.length).toBeGreaterThan(9000);

    const bald = buildHair({ ...p, hairStyle: 'bald' }, L, head, 48);
    expect(bald.cards).toBeNull();
    expect(bald.cap).toBeNull();
  });

  it('makes a cap for short styles', () => {
    const p = { ...DEFAULT_PARAMS, hairStyle: 'buzz' as const };
    const L = computeLandmarks(p);
    const head = buildHead(p, L);
    const hair = buildHair(p, L, head, 48);
    expect(hair.cap).not.toBeNull();
    const mesh = polygonize(hair.cap!.field, 1);
    expect(mesh.positions.length).toBeGreaterThan(600);
  });

  it('keeps long hair above the waist, not draped past it', () => {
    const p = { ...DEFAULT_PARAMS, hairStyle: 'long-straight' as const };
    const L = computeLandmarks(p);
    const head = buildHead(p, L);
    const hair = buildHair(p, L, head, 40);
    const pos = hair.cards!.positions;
    let minY = Infinity;
    for (let i = 1; i < pos.length; i += 3) minY = Math.min(minY, pos[i]);
    expect(minY).toBeGreaterThan(L.hipY);
    expect(minY).toBeLessThan(L.shoulderY);
  });
});
