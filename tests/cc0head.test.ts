import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildCc0Head, normaliseBase, parseObj } from '../src/core/cc0Head';
import { DEFAULT_PARAMS } from '../src/core/params';
import { computeLandmarks } from '../src/core/anatomy';

const text = readFileSync(new URL('../public/base/makehuman-base.obj', import.meta.url), 'utf8');
const parsed = parseObj(text);

describe('CC0 head base', () => {
  it('parses the MakeHuman base mesh', () => {
    expect(parsed.vertexCount).toBeGreaterThan(15000);
    expect(parsed.triangleCount).toBeGreaterThan(15000);
    expect(parsed.positions.length).toBe(parsed.vertexCount * 3);
  });

  it('normalises to metres, feet on the ground, facing +Z', () => {
    const base = normaliseBase(parsed, 1.75);
    let minY = Infinity, maxY = -Infinity;
    for (let i = 1; i < base.positions.length; i += 3) {
      minY = Math.min(minY, base.positions[i]);
      maxY = Math.max(maxY, base.positions[i]);
    }
    expect(minY).toBeCloseTo(0, 2);
    expect(maxY).toBeCloseTo(1.75, 1);
  });

  it('fits a head onto our landmarks', () => {
    const L = computeLandmarks(DEFAULT_PARAMS);
    const { geometry } = buildCc0Head(parsed, L);
    const pos = geometry.getAttribute('position');
    expect(pos.count).toBeGreaterThan(2000);
    let minY = Infinity, maxY = -Infinity, minX = Infinity, maxX = -Infinity;
    for (let i = 0; i < pos.count; i++) {
      minY = Math.min(minY, pos.getY(i));
      maxY = Math.max(maxY, pos.getY(i));
      minX = Math.min(minX, pos.getX(i));
      maxX = Math.max(maxX, pos.getX(i));
    }
    const height = maxY - minY;
    const width = maxX - minX;
    expect(minY).toBeCloseTo(L.chinY, 1);
    expect(height).toBeGreaterThan(L.headHeight * 0.5);
    expect(height).toBeLessThan(L.headHeight * 1.1);
    expect(width).toBeGreaterThan(L.headHeight * 0.45);
    expect(width).toBeLessThan(L.headHeight * 0.8);
    expect(maxY).toBeLessThan(L.crownY + 0.02);
  });
});
