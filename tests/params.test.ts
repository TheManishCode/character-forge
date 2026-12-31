import { describe, expect, it } from 'vitest';
import { ANCESTRY_PRESETS, BUILD_PRESETS, DEFAULT_PARAMS, MONK_TONES, applyPresets, normaliseParams, skinToneHex } from '../src/core/params';

describe('parameters', () => {
  it('clamps every field into the range the generator supports', () => {
    const wild = normaliseParams({
      ...DEFAULT_PARAMS,
      height: 9,
      build: -4,
      skinTone: 42,
      limbLength: 3,
      headScale: 0.1,
      eyeSize: 2,
    });
    expect(wild.height).toBeLessThanOrEqual(2.05);
    expect(wild.build).toBe(0);
    expect(wild.skinTone).toBe(10);
    expect(wild.limbLength).toBe(1.1);
    expect(wild.headScale).toBe(0.9);
    expect(wild.eyeSize).toBe(1);
  });

  it('keeps the outfit when a preset patch has none', () => {
    const out = applyPresets(DEFAULT_PARAMS, [{ height: 1.9 }]);
    expect(out.height).toBeCloseTo(1.9, 5);
    expect(out.outfit.top).toBe(DEFAULT_PARAMS.outfit.top);
  });

  it('applies presets in order, later winning', () => {
    const out = applyPresets(DEFAULT_PARAMS, [BUILD_PRESETS[0].patch, BUILD_PRESETS[2].patch]);
    expect(out.build).toBeCloseTo(BUILD_PRESETS[2].patch.build!, 5);
  });

  it('has ten Monk swatches and resolves every step to a colour', () => {
    expect(MONK_TONES).toHaveLength(10);
    for (const tone of MONK_TONES) {
      expect(skinToneHex(tone.step)).toBe(tone.hex);
      expect(tone.hex).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it('ships presets that survive normalisation unchanged', () => {
    for (const preset of ANCESTRY_PRESETS) {
      const out = normaliseParams({ ...DEFAULT_PARAMS, ...preset.patch });
      for (const [key, value] of Object.entries(preset.patch)) {
        if (typeof value === 'number') {
          expect(out[key as keyof typeof out]).toBeCloseTo(value, 5);
        }
      }
    }
  });
});
