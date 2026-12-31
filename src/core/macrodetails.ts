/**
 * MakeHuman / MPFB2 macrodetails.
 *
 * A .target file is a list of `index dx dy dz` lines. The three numbers are a
 * delta in decimetres added to the base mesh vertex at that index, not a
 * position. Applying a target is therefore index and add: no fitting, no
 * rescaling, no reordering. The base mesh shipped here is byte-identical to
 * MPFB2's own src/mpfb/data/3dobjs/base.obj, which is what makes that true.
 *
 * Assets are CC0 1.0. See ATTRIBUTION.md.
 */

export interface TargetDelta {
  /** Vertex indices, ascending as they appear in the file. */
  index: Uint32Array;
  /** Flat x, y, z deltas in decimetres, three per index. */
  delta: Float32Array;
}

export interface MacrodetailAxes {
  race: Record<'african' | 'asian' | 'caucasian', number>;
  /** 0 female, 1 male. */
  gender: number;
  /** 0 baby, 1 child, 2 young, 3 old. */
  age: number;
  /** 0 min, 0.5 average, 1 max. */
  muscle: number;
  /** 0 min, 0.5 average, 1 max. */
  weight: number;
}

const AGES = ['baby', 'child', 'young', 'old'] as const;
const RACES = ['african', 'asian', 'caucasian'] as const;

/**
 * Every ancestry preset resolves to a MakeHuman race blend. Mixed presets are
 * blends, not a fourth invented race: there is no target behind a mixed race
 * in the CC0 set, so the closest honest answer is a weighted mix of the three.
 */
export const RACE_FOR_ANCESTRY: Record<string, { african: number; asian: number; caucasian: number }> = {
  'west-african': { african: 1, asian: 0, caucasian: 0 },
  'east-african': { african: 1, asian: 0, caucasian: 0 },
  'south-asian': { african: 0, asian: 1, caucasian: 0 },
  'east-asian': { african: 0, asian: 1, caucasian: 0 },
  'southeast-asian': { african: 0, asian: 1, caucasian: 0 },
  european: { african: 0, asian: 0, caucasian: 1 },
  'latin-american': { african: 0.25, asian: 0.15, caucasian: 0.6 },
  pacific: { african: 0.15, asian: 0.6, caucasian: 0.25 },
};

export const DEFAULT_AXES: MacrodetailAxes = {
  race: { african: 0, asian: 0, caucasian: 1 },
  gender: 1,
  age: 2,
  muscle: 0.5,
  weight: 0.5,
};

/** Parse one decompressed .target file into index and delta arrays. */
export function parseTarget(text: string): TargetDelta {
  const idx: number[] = [];
  const del: number[] = [];
  for (const line of text.split('\n')) {
    if (line.length === 0 || line.charCodeAt(0) === 35) continue; // '#'
    const parts = line.trim().split(/\s+/);
    if (parts.length !== 4) continue;
    const i = Number(parts[0]);
    if (!Number.isFinite(i)) continue;
    idx.push(i);
    del.push(Number(parts[1]), Number(parts[2]), Number(parts[3]));
  }
  return { index: new Uint32Array(idx), delta: new Float32Array(del) };
}

/** How far a target moves the mesh, for tests and diagnostics. */
export function targetStats(t: TargetDelta): { count: number; median: number; max: number } {
  const mags: number[] = [];
  for (let i = 0; i < t.index.length; i++) {
    const dx = t.delta[i * 3], dy = t.delta[i * 3 + 1], dz = t.delta[i * 3 + 2];
    mags.push(Math.sqrt(dx * dx + dy * dy + dz * dz));
  }
  mags.sort((a, b) => a - b);
  return {
    count: t.index.length,
    median: mags.length ? mags[Math.floor(mags.length / 2)] : 0,
    max: mags.length ? mags[mags.length - 1] : 0,
  };
}

/**
 * Blend the race / sex / age targets. The eight shapes are additive around the
 * neutral base, so each one is weighted by race x sex x age and summed.
 */
export function raceSexAgeWeights(axes: MacrodetailAxes): { name: string; weight: number }[] {
  const out: { name: string; weight: number }[] = [];
  const sexLow = 1 - axes.gender;
  const sexHigh = axes.gender;
  const ageLow = Math.max(0, Math.min(2, Math.floor(axes.age)));
  const ageFrac = Math.max(0, Math.min(1, axes.age - ageLow));
  for (const race of RACES) {
    const wr = axes.race[race] ?? 0;
    if (wr <= 0) continue;
    for (const [sex, ws] of [['female', sexLow], ['male', sexHigh]] as const) {
      if (ws <= 0) continue;
      const a0 = AGES[ageLow];
      const a1 = AGES[Math.min(3, ageLow + 1)];
      if (ageFrac < 1) out.push({ name: `${race}-${sex}-${a0}`, weight: wr * ws * (1 - ageFrac) });
      if (ageFrac > 0) out.push({ name: `${race}-${sex}-${a1}`, weight: wr * ws * ageFrac });
    }
  }
  return out.filter((t) => t.weight > 0.001);
}

/**
 * Blend the universal muscle / weight targets for one sex and age. Average
 * muscle and average weight is the neutral shape and ships as an empty file,
 * so it contributes nothing.
 */
export function muscleWeightWeights(axes: MacrodetailAxes): { name: string; weight: number }[] {
  const sex = axes.gender >= 0.5 ? 'male' : 'female';
  const age = AGES[Math.max(0, Math.min(3, Math.round(axes.age)))];
  const axis = (v: number, min: string, avg: string, max: string) => {
    if (v < 0.5) return [{ name: min, weight: 1 - v * 2 }, { name: avg, weight: v * 2 }];
    return [{ name: avg, weight: 2 - v * 2 }, { name: max, weight: v * 2 - 1 }];
  };
  const out: { name: string; weight: number }[] = [];
  for (const m of axis(axes.muscle, 'minmuscle', 'averagemuscle', 'maxmuscle')) {
    for (const w of axis(axes.weight, 'minweight', 'averageweight', 'maxweight')) {
      const weight = m.weight * w.weight;
      if (weight <= 0.001) continue;
      out.push({ name: `universal-${sex}-${age}-${m.name}-${w.name}`, weight });
    }
  }
  return out;
}

/**
 * Apply weighted deltas to a copy of the base positions.
 *
 * A target indexes the base OBJ's own vertex order. Our parsed mesh is split
 * per texture coordinate, so a split vertex carries the original index in
 * `sourceVertex`; the delta is resolved through that map. Applying a target by
 * split index instead mangles the body, which is exactly what it looks like.
 */
export function applyMacrodetails(
  positions: Float32Array,
  targets: { delta: TargetDelta; weight: number }[],
  sourceVertex?: Int32Array | Uint32Array,
): Float32Array {
  let maxIndex = 0;
  for (const { delta } of targets) {
    const { index } = delta;
    for (let i = 0; i < index.length; i++) if (index[i] > maxIndex) maxIndex = index[i];
  }
  const byOriginal = new Float32Array((maxIndex + 1) * 3);
  for (const { delta, weight } of targets) {
    const { index, delta: d } = delta;
    for (let i = 0; i < index.length; i++) {
      const v = index[i] * 3;
      byOriginal[v] += d[i * 3] * weight;
      byOriginal[v + 1] += d[i * 3 + 1] * weight;
      byOriginal[v + 2] += d[i * 3 + 2] * weight;
    }
  }
  const out = positions.slice();
  const count = positions.length / 3;
  for (let i = 0; i < count; i++) {
    const original = sourceVertex ? sourceVertex[i] : i;
    if (original * 3 + 2 >= byOriginal.length) continue;
    out[i * 3] += byOriginal[original * 3];
    out[i * 3 + 1] += byOriginal[original * 3 + 1];
    out[i * 3 + 2] += byOriginal[original * 3 + 2];
  }
  return out;
}

/** Gunzip and parse, in the browser or in Node 18+. */
export async function loadTarget(url: string): Promise<TargetDelta> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  const buf = new Uint8Array(await res.arrayBuffer());
  // The macrodetails set ships gzipped; the human target pack does not.
  if (!url.endsWith('.gz')) return parseTarget(new TextDecoder().decode(buf));
  const stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
  return parseTarget(await new Response(stream).text());
}
