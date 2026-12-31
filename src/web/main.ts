import './styles.css';
import * as THREE from 'three';
import {
  ANCESTRY_PRESETS, BUILD_PRESETS, CharacterParams, DEFAULT_PARAMS, HAIR_COLORS, MONK_TONES,
  OUTFIT_PRESETS, applyPresets, normaliseParams,
} from '../core/params';
import { HAIR_STYLE_LABELS } from '../core/hair';
import { CHARACTERS, findCharacter } from '../core/library';
import { CLIP_LIST, ClipName } from '../core/animations';
import { BuiltCharacter, Quality, buildCharacter } from '../core/character';
import { ParsedObj, parseObj } from '../core/cc0Head';
import { parseProxyFit, ProxyFit } from '../core/cc0Head';
import {
  MacrodetailAxes,
  RACE_FOR_ANCESTRY,
  TargetDelta,
  applyMacrodetails,
  loadTarget,
  muscleWeightWeights,
  raceSexAgeWeights,
} from '../core/macrodetails';
import { MhWeights, parseMhWeights } from '../core/mhWeights';
import { eyeSurfaceTexture } from '../core/materials';
import { downloadBuffer, exportGLB } from '../core/export';
import { ViewAngle, Viewer } from './viewer';
import { chips, colourRow, el, section, slider, swatches } from './ui';

const viewport = document.getElementById('viewport')!;
const railBody = document.getElementById('rail-body')!;
const readout = {
  verts: document.getElementById('stat-verts')!,
  tris: document.getElementById('stat-tris')!,
  time: document.getElementById('stat-time')!,
};
const nameEl = document.getElementById('character-name')!;
const subEl = document.getElementById('character-sub')!;
const downloadBtn = document.getElementById('download-glb') as HTMLButtonElement;
const exportNote = document.getElementById('export-note')!;

const viewer = new Viewer(viewport);

const requestedCharacter = new URLSearchParams(window.location.search).get('character');
const startCharacter = requestedCharacter ? findCharacter(requestedCharacter) : undefined;
let activeCharacter: string | null = startCharacter ? startCharacter.id : null;
let params: CharacterParams = loadFromHash()
  ?? (startCharacter
    ? normaliseParams({ ...startCharacter.params, outfit: { ...startCharacter.params.outfit } })
    : { ...DEFAULT_PARAMS, outfit: { ...DEFAULT_PARAMS.outfit } });
let built: BuiltCharacter | null = null;
/** How many builds have finished, and at what quality. A capture is only
 *  comparable if it waited for the last one: the draft pass is a different
 *  mesh (fewer subdivisions), so a screenshot taken during it is not the same
 *  figure as the final one. */
let buildCount = 0;
let lastQuality: Quality | null = null;
/** The macrodetails have been applied to the base at least once. Until they
 *  have, the first build is the raw base and a second build follows, which is
 *  what put two different meshes on one screen. */
let shapedOnce = false;
/** True while blends are being loaded ahead of a click; no globals are touched then. */
let prewarming = false;
/**
 * One reshape per macrodetail blend, no matter how many callers ask at once.
 *
 * shapedBase only writes its cache at the end, so calling it from every rebuild
 * started a fresh download of the same target set each time, and the page sat in
 * "started" with dozens of parallel fetches while builds ran on whatever base was
 * current. Same key means same promise.
 */
const shapedInFlight = new Map<string, Promise<void>>();
/** The blend the body currently on screen was built from, and when it was built. */
let shapedFor = '';
function ensureShaped(p: CharacterParams): Promise<void> {
  const key = JSON.stringify(axesFor(p));
  let running = shapedInFlight.get(key);
  if (!running) {
    // A reshape that never lands must not stop a character from loading: the
    // figure is drawn either way, and a page that waits forever is worse than a
    // page that says the reshape timed out.
    running = Promise.race([
      shapedBase(p),
      new Promise<void>((resolve) => {
        setTimeout(() => {
          if (!shapedCache.has(key)) document.body.dataset.macrodetails = 'timeout';
          resolve();
        }, 9000);
      }),
    ]).finally(() => shapedInFlight.delete(key));
    shapedInFlight.set(key, running);
  }
  return running.then(() => { if (shapedCache.has(key)) shapedFor = key; });
}
// The CC0 head base loads once, then every rebuild uses it.
let cc0Head: ParsedObj | null = null;
// MakeHuman's CC0 skin weights, loaded beside the base mesh.
let mhWeights: MhWeights | null = null;
// MakeHuman's own eyeballs and their sclera/iris texture.
let cc0EyeTexture: THREE.Texture | null = null;
// A hair proxy from the CC0 system kit, modelled for this skull.
let cc0Hair: { parsed: ParsedObj; texture: THREE.Texture | null; fit: ProxyFit | null } | null = null;
let cc0Garment: { parsed: ParsedObj; texture: THREE.Texture | null; fit: ProxyFit | null } | null = null;
let cc0Pants: { parsed: ParsedObj; texture: THREE.Texture | null; fit: ProxyFit | null } | null = null;
let cc0Socks: { parsed: ParsedObj; texture: THREE.Texture | null; fit: ProxyFit | null } | null = null;
/** Diagnostic switch: false mounts garments unskinned. */
let garmentSkin_ = true;
let garmentSubdiv = true;
let pushSkipBoundary = false;
// The CC0 subsurface map that drives the skin's backlight term.
let cc0SssMap: THREE.Texture | null = null;
type SkinOverlays = {
  face: HTMLImageElement | null;
  lips: HTMLImageElement | null;
  eyelids: HTMLImageElement | null;
  ears: HTMLImageElement | null;
  fingernails: HTMLImageElement | null;
  toenails: HTMLImageElement | null;
  insideMouth: HTMLImageElement | null;
};
let cc0Overlays: SkinOverlays | null = null;

const cc0Url = (import.meta.env.VITE_CC0_BASE as string | undefined) ?? `${import.meta.env.BASE_URL}base/makehuman-base.obj`;
const cc0Fallbacks = [cc0Url];
const weightsUrl = cc0Url.replace(/makehuman-base\.obj$/, 'makehuman-weights.mhw');
const targetsRoot = cc0Url.replace(/makehuman-base\.obj$/, 'targets/macrodetails/');
const humanTargetsRoot = cc0Url.replace(/makehuman-base\.obj$/, 'targets/human/');
// One cache for the .target files, one for the shaped base at a given blend.
const targetCache = new Map<string, TargetDelta>();
const shapedCache = new Map<string, ParsedObj>();
const rawParts = cc0Url.match(/^https:\/\/raw\.githubusercontent\.com\/([^/]+)\/([^/]+)\/([^/]+)\/(.+)$/);
if (rawParts) cc0Fallbacks.push(`https://cdn.jsdelivr.net/gh/${rawParts[1]}/${rawParts[2]}@${rawParts[3]}/${rawParts[4]}`);
async function loadCc0Base(): Promise<void> {
  const problems: string[] = [];
  for (const url of cc0Fallbacks) {
    try {
      const r = await fetch(url);
      if (!r.ok) { problems.push(`${r.status} ${url.slice(0, 60)}`); continue; }
      const text = await r.text();
      if (!text.startsWith('#') && !text.includes(' v ')) { problems.push(`bad body ${url.slice(0, 60)}`); continue; }
      cc0Head = parseObj(text);
      document.body.dataset.cc0 = 'loaded';
      try {
        const sssUrl = cc0Url.replace(/makehuman-base\.obj$/, 'textures/sss.png');
        cc0SssMap = await new THREE.TextureLoader().loadAsync(sssUrl);
        cc0SssMap.colorSpace = THREE.NoColorSpace;
        cc0SssMap.wrapS = THREE.RepeatWrapping;
        cc0SssMap.wrapT = THREE.RepeatWrapping;
        document.body.dataset.sss = 'loaded';
      } catch {
        document.body.dataset.sss = 'failed';
      }
      try {
        const root = cc0Url.replace(/makehuman-base\.obj$/, 'textures/');
        const loadImg = async (name: string) => {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.src = `${root}${name}`;
          await img.decode();
          return img;
        };
        const safe = async (name: string) => { try { return await loadImg(name); } catch { return null; } };
        cc0Overlays = {
          face: await safe('mpfb_face.jpg'),
          lips: await safe('mpfb_lips.jpg'),
          eyelids: await safe('mpfb_eyelids.jpg'),
          ears: await safe('mpfb_ears.jpg'),
          fingernails: await safe('mpfb_fingernails.jpg'),
          toenails: await safe('mpfb_toenails.jpg'),
          insideMouth: await safe('mpfb_inside-mouth.jpg'),
        };
        document.body.dataset.overlays = 'loaded';
      } catch {
        document.body.dataset.overlays = 'failed';
      }
      // Eyes are ours: a smooth ball and a drawn iris. The asset's eye mesh is
      // an eight-sided ball and its maps are flat grey with no iris in them.
      cc0EyeTexture = eyeSurfaceTexture();
      document.body.dataset.eyes = cc0EyeTexture ? 'loaded' : 'failed';
      try {
        const hairBase = cc0Url.replace(/makehuman-base\.obj$/, 'hair/short01');
        const hr = await fetch(`${hairBase}.obj`);
        if (hr.ok) {
          const parsed = parseObj(await hr.text());
          let tex: THREE.Texture | null = null;
          try {
            tex = await new THREE.TextureLoader().loadAsync(`${hairBase}_diffuse.png`);
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.anisotropy = 4;
          } catch { tex = null; }
          let fit: ProxyFit | null = null;
          try {
            const mr = await fetch(`${hairBase}.mhclo`);
            if (mr.ok) fit = parseProxyFit(await mr.text());
          } catch { fit = null; }
          cc0Hair = { parsed, texture: tex, fit };
          document.body.dataset.hair = 'loaded';
        }
      } catch {
        document.body.dataset.hair = 'failed';
      }
      try {
        // ?garment=labcoat mounts a second garment from the same kit through the
        // identical path, so a fit fault can be told apart from a badly authored
        // asset without changing any code.
        const wantCoat = new URLSearchParams(location.search).get('garment') === 'labcoat';
        const gDir = wantCoat ? 'clothes/male_crude_labcoat/male_crude_labcoatop' : 'clothes/male_crude_tshirt/crude_male_shirt';
        const gTex = wantCoat ? 'clothes/male_crude_labcoat/whiteclothtile.png' : 'clothes/male_crude_tshirt/crude_male_tex.png';
        const gBase = cc0Url.replace(/makehuman-base\.obj$/, gDir);
        const gr = await fetch(`${gBase}.obj`);
        if (gr.ok) {
          const parsed = parseObj(await gr.text());
          let tex: THREE.Texture | null = null;
          try {
            tex = await new THREE.TextureLoader().loadAsync(cc0Url.replace(/makehuman-base\.obj$/, gTex));
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.anisotropy = 4;
          } catch { tex = null; }
          let fit: ProxyFit | null = null;
          try {
            const mr = await fetch(`${gBase}.mhclo`);
            if (mr.ok) fit = parseProxyFit(await mr.text());
          } catch { fit = null; }
          cc0Garment = { parsed, texture: tex, fit };
          document.body.dataset.garment = 'loaded';
        }
      } catch {
        document.body.dataset.garment = 'failed';
      }
      try {
        // Socks, same kit and the same three files, worn under the trousers.
        const pDir = 'clothes/crude_low_socks/crudelowsocks';
        const pBase = cc0Url.replace(/makehuman-base\.obj$/, pDir);
        const pr = await fetch(`${pBase}.obj`);
        if (pr.ok) {
          const parsed = parseObj(await pr.text());
          let tex: THREE.Texture | null = null;
          try {
            tex = await new THREE.TextureLoader().loadAsync(cc0Url.replace(/makehuman-base\.obj$/, 'clothes/crude_low_socks/CrudeLowSocksDiffuse.png'));
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.anisotropy = 4;
          } catch { tex = null; }
          let fit: ProxyFit | null = null;
          try {
            const mr = await fetch(`${pBase}.mhclo`);
            if (mr.ok) fit = parseProxyFit(await mr.text());
          } catch { fit = null; }
          cc0Socks = { parsed, texture: tex, fit };
          document.body.dataset.socks = 'loaded';
        }
      } catch {
        document.body.dataset.socks = 'failed';
      }
      try {
        // Legs, from the same kit. Same three files, same fit path.
        const pDir = 'clothes/crude_loose_pants/crudeloosepants';
        const pBase = cc0Url.replace(/makehuman-base\.obj$/, pDir);
        const pr = await fetch(`${pBase}.obj`);
        if (pr.ok) {
          const parsed = parseObj(await pr.text());
          let tex: THREE.Texture | null = null;
          try {
            tex = await new THREE.TextureLoader().loadAsync(cc0Url.replace(/makehuman-base\.obj$/, 'clothes/crude_loose_pants/CrudeLoosePantsDiffuse.png'));
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.anisotropy = 4;
          } catch { tex = null; }
          let fit: ProxyFit | null = null;
          try {
            const mr = await fetch(`${pBase}.mhclo`);
            if (mr.ok) fit = parseProxyFit(await mr.text());
          } catch { fit = null; }
          cc0Pants = { parsed, texture: tex, fit };
          document.body.dataset.pants = 'loaded';
        }
      } catch {
        document.body.dataset.pants = 'failed';
      }
      try {
        const wr = await fetch(weightsUrl);
        if (wr.ok) {
          mhWeights = parseMhWeights(await wr.text());
          document.body.dataset.weights = 'loaded';
        }
      } catch {
        document.body.dataset.weights = 'failed';
      }
      // Shape the base before building, not after: applying the macrodetails
      // used to trigger a second build, so the page showed one mesh and then
      // replaced it, and a capture could land on either.
      await shapedBase(params);
      if (buildCount === 0) rebuild('final');
      void prewarmCharacters();
      return;
    } catch (err) {
      problems.push(`${String(err).slice(0, 60)} ${url.slice(0, 40)}`);
    }
  }
  // Falls back to the procedural head; the demo still works.
  document.body.dataset.cc0 = `failed: ${problems.join(' | ')}`;
}
// Errors the page swallowed, so a stuck async step can name itself.
const pageErrors: string[] = [];
window.addEventListener('error', (e) => pageErrors.push(`error: ${String(e.message).slice(0, 160)}`));
window.addEventListener('unhandledrejection', (e) => pageErrors.push(`rejection: ${String((e as PromiseRejectionEvent).reason).slice(0, 160)}`));
/**
 * Load every library character's blend before anyone clicks one.
 *
 * The reshape is a few hundred kilobytes of target files per blend, and doing it
 * on the click meant the click waited on the network. Doing it once at boot, in
 * the background, makes a switch arithmetic on a base that is already in memory.
 */
async function prewarmCharacters(): Promise<void> {
  prewarming = true;
  try {
    for (const c of CHARACTERS) {
      await ensureShaped(normaliseParams({ ...c.params }));
    }
  } finally {
    prewarming = false;
    document.body.dataset.prewarm = 'done';
  }
}
void loadCc0Base();

/** Which MakeHuman targets this character is made of. */
function axesFor(p: CharacterParams): MacrodetailAxes {
  return {
    race: RACE_FOR_ANCESTRY[p.ancestry] ?? { african: 0, asian: 0, caucasian: 1 },
    gender: Math.max(0, Math.min(1, p.sex)),
    age: 2,
    muscle: Math.max(0, Math.min(1, p.muscle)),
    weight: Math.max(0, Math.min(1, p.build)),
  };
}

/**
 * The base mesh with this character's macrodetails applied. Every shape in the
 * viewer is a MakeHuman target blend; nothing here invents a number.
 */
async function shapedBase(p: CharacterParams): Promise<void> {
  document.body.dataset.macrodetails = 'started';
  try {
  if (!cc0Head) return;
  const axes = axesFor(p);
  const key = JSON.stringify(axes);
  const cached = shapedCache.get(key);
  if (cached) {
    if (prewarming) return;
    shapedOnce = true;
    if (cc0Head !== cached) { cc0Head = cached; rebuild('final'); }
    return;
  }
  const wants = [...raceSexAgeWeights(axes), ...muscleWeightWeights(axes)];
  // Head shape from the pack's own head targets, chosen per character, never
  // globally. The reference character is one petite woman, so her cheek and jaw
  // calibrate the female heads only; the male heads come from the male targets,
  // which sit wider at the jaw as they should.
  const headTargetName = (() => {
    const male = axes.gender >= 0.5;
    const a = p.ancestry;
    if (a === 'west-african' || a === 'east-african') return male ? 'african_male_head' : 'african_female_head';
    if (a === 'south-asian' || a === 'east-asian' || a === 'southeast-asian' || a === 'pacific') return male ? 'asian_male_head' : 'asian_female_head';
    return male ? 'caucasian_male_head' : 'caucasian_female_head';
  })();
  // Mass and shoulder shape are separate targets in the human pack: the
  // macrodetails set the frame, these put a man's mass on it.
  const extras: { name: string; weight: number; url: string }[] = [
    { name: headTargetName, weight: 1, url: `${humanTargetsRoot}head_shape_human/${headTargetName}.target` },
  ];
  if (axes.gender > 0.01) {
    // male_body_v1 leaves a step where its region ends, so the shoulder shape
    // carries the mass instead.
    extras.push({ name: 'Shoulder_Shape', weight: 0.9 * axes.gender, url: `${humanTargetsRoot}human_details/Shoulder_Shape.target` });
  }
  const loaded: { delta: TargetDelta; weight: number }[] = [];
  for (const want of wants) {
    let delta = targetCache.get(want.name);
    if (!delta) {
      try {
        delta = await loadTarget(`${targetsRoot}${want.name}.target.gz`);
        targetCache.set(want.name, delta);
      } catch {
        continue;
      }
    }
    loaded.push({ delta, weight: want.weight });
  }
  for (const extra of extras) {
    let delta = targetCache.get(extra.name);
    if (!delta) {
      try {
        delta = await loadTarget(extra.url);
        targetCache.set(extra.name, delta);
      } catch {
        continue;
      }
    }
    loaded.push({ delta, weight: extra.weight });
  }
  if (loaded.length === 0) {
    document.body.dataset.macrodetails = 'no targets loaded';
    return;
  }
  const shaped: ParsedObj = { ...cc0Head, positions: applyMacrodetails(cc0Head.positions, loaded, cc0Head.sourceVertex) };
  shapedCache.set(key, shaped);
  document.body.dataset.macrodetails = [...wants, ...extras]
    .map((w) => `${w.name}:${w.weight.toFixed(2)}`)
    .join(',');
  if (prewarming) return;
  cc0Head = shaped;
  shapedOnce = true;
  rebuild('final');
  } catch (err) {
    document.body.dataset.macrodetails = `error: ${String(err).slice(0, 120)}`;
  }
}
let buildTimer: number | null = null;
let pendingQuality: Quality = 'final';
let lastPreset = 'average';

function rebuild(quality: Quality): void {
  pendingQuality = quality;
  if (buildTimer !== null) window.clearTimeout(buildTimer);
  const delay = quality === 'draft' ? 90 : 0;
  buildTimer = window.setTimeout(() => {
    buildTimer = null;
    const t0 = performance.now();
    const next = buildCharacter(params, { quality, cc0Head, mhWeights, cc0EyeTexture, cc0Hair, cc0Garment, cc0Pants, cc0Socks, cc0SssMap, cc0Overlays, noGarmentSkin: !garmentSkin_, noGarmentSubdiv: !garmentSubdiv, pushSkipBoundary });
    built = next;
    buildCount += 1;
    lastQuality = quality;
    viewer.setCharacter(next, true);
    readout.verts.textContent = `${next.stats.vertices.toLocaleString()} vertices`;
    readout.tris.textContent = `${next.stats.triangles.toLocaleString()} triangles`;
    readout.time.textContent = `${Math.round(performance.now() - t0)} ms build`;
    document.body.dataset.building = 'false';
    if (!viewer.activeClip()) viewer.playClip('idle');
    saveToHash();
  }, delay);
  // Keep the base in step with the shape parameters; the shaped base is cached
  // per blend, so this is a no-op until the parameters actually change.
  if (!shapedOnce) void shapedBase(params);
  document.body.dataset.building = 'true';
}

function scheduleDraft(): void {
  rebuild('draft');
}

function scheduleFinal(): void {
  rebuild('final');
}

function patch(next: Partial<CharacterParams>, final = true): void {
  params = normaliseParams({ ...params, ...next, outfit: { ...params.outfit, ...(next.outfit ?? {}) } });
  // The macrodetail blend depends on ancestry, sex, build and muscle, so the
  // base has to follow the sliders, not just the first load. Cached per blend.
  void ensureShaped(params);
  if (final) scheduleFinal();
  else scheduleDraft();
  subEl.textContent = describe();
}

/**
 * Load one library character in full. It replaces the parameter set rather than
 * patching the current one, so the same id always gives the same person.
 */
/**
 * Load a library character.
 *
 * `reshape` is the diagnostic switch. The shaped base - the macrodetails blend
 * that gives the body its race, sex and mass - used to be computed once, at
 * boot, and never again: `rebuild` only re-applied it while `shapedOnce` was
 * false. So loading a character changed the cheap parameters (height, build,
 * limb proportions) and the label, while the body and head stayed the first
 * character's. Passing reshape: false reproduces that, so the two paths can be
 * measured side by side instead of argued about.
 */
async function useCharacter(id: string, reshape = true): Promise<string> {
  const found = findCharacter(id);
  if (!found) return 'no character';
  activeCharacter = found.id;
  params = normaliseParams({ ...found.params, outfit: { ...found.params.outfit } });
  if (reshape) await ensureShaped(params);
  rebuild('final');
  subEl.textContent = describe();
  nameEl.textContent = found.name;
  return found.name;
}

function describe(): string {
  const tone = MONK_TONES[params.skinTone - 1];
  const who = activeCharacter ? (findCharacter(activeCharacter)?.name ?? '') : '';
  const tail = `${tone.name} · ${params.height.toFixed(2)} m · ${params.hairStyle.replace(/-/g, ' ')}`;
  return who ? `${who} · ${tail}` : tail;
}

function loadFromHash(): CharacterParams | null {
  const hash = window.location.hash.replace(/^#c=/, '');
  if (!hash) return null;
  try {
    const json = JSON.parse(decodeURIComponent(escape(atob(hash))));
    return normaliseParams({ ...DEFAULT_PARAMS, ...json, outfit: { ...DEFAULT_PARAMS.outfit, ...(json.outfit ?? {}) } });
  } catch {
    return null;
  }
}

let saveTimer: number | null = null;
function saveToHash(): void {
  if (saveTimer !== null) window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    const encoded = btoa(unescape(encodeURIComponent(JSON.stringify(params))));
    history.replaceState(null, '', `#c=${encoded}`);
  }, 400);
}

function pct(v: number): string {
  return `${Math.round(v * 100)}%`;
}

function metres(v: number): string {
  return `${v.toFixed(2)} m`;
}

// ---- Presets -------------------------------------------------------------

{
  const s = section('Presets', true);
  s.body.append(el('div', { class: 'field-row' }, [el('label', {}, ['Characters'])]));
  s.body.append(chips(CHARACTERS.map((c) => ({ id: c.id, label: c.name })), activeCharacter, (id) => {
    useCharacter(id);
  }));
  s.body.append(el('div', { class: 'field-row' }, [el('label', {}, ['Ancestry and face'])]));
  s.body.append(chips(ANCESTRY_PRESETS.map((p) => ({ id: p.id, label: p.label })), null, (id) => {
    const preset = ANCESTRY_PRESETS.find((p) => p.id === id)!;
    patch(preset.patch);
  }));
  s.body.append(el('div', { class: 'field-row' }, [el('label', {}, ['Build'])]));
  s.body.append(chips(BUILD_PRESETS.map((p) => ({ id: p.id, label: p.label })), 'average', (id) => {
    const preset = BUILD_PRESETS.find((p) => p.id === id)!;
    lastPreset = preset.label.toLowerCase();
    patch(preset.patch);
  }));
  // No Outfit row until garments exist on the MakeHuman body. The procedural
  // garments are cut around the SDF body, which is no longer the body we render,
  // so the control would set parameters that build nothing.
  railBody.append(s.el);
}

// ---- Body ----------------------------------------------------------------

{
  const s = section('Body', true);
  s.body.append(slider({ label: 'Height', min: 1.45, max: 2.05, step: 0.01, value: params.height, format: metres, onInput: (v) => patch({ height: v }, false), onCommit: (v) => patch({ height: v }) }));
  s.body.append(slider({ label: 'Sex', min: 0, max: 1, step: 0.05, value: params.sex, format: (v) => (v < 0.35 ? 'female' : v > 0.65 ? 'male' : 'androgynous'), onInput: (v) => patch({ sex: v }, false), onCommit: (v) => patch({ sex: v }) }));
  s.body.append(slider({ label: 'Build', min: 0, max: 1, step: 0.02, value: params.build, format: pct, onInput: (v) => patch({ build: v }, false), onCommit: (v) => patch({ build: v }) }));
  s.body.append(slider({ label: 'Muscle', min: 0, max: 1, step: 0.02, value: params.muscle, format: pct, onInput: (v) => patch({ muscle: v }, false), onCommit: (v) => patch({ muscle: v }) }));
  s.body.append(slider({ label: 'Shoulder width', min: 0, max: 1, step: 0.02, value: params.shoulderWidth, format: pct, onInput: (v) => patch({ shoulderWidth: v }, false), onCommit: (v) => patch({ shoulderWidth: v }) }));
  s.body.append(slider({ label: 'Hip width', min: 0, max: 1, step: 0.02, value: params.hipWidth, format: pct, onInput: (v) => patch({ hipWidth: v }, false), onCommit: (v) => patch({ hipWidth: v }) }));
  s.body.append(slider({ label: 'Limb length', min: 0.9, max: 1.1, step: 0.01, value: params.limbLength, format: pct, onInput: (v) => patch({ limbLength: v }, false), onCommit: (v) => patch({ limbLength: v }) }));
  s.body.append(slider({ label: 'Torso length', min: 0.92, max: 1.08, step: 0.01, value: params.torsoLength, format: pct, onInput: (v) => patch({ torsoLength: v }, false), onCommit: (v) => patch({ torsoLength: v }) }));
  s.body.append(slider({ label: 'Head size', min: 0.9, max: 1.12, step: 0.01, value: params.headScale, format: pct, onInput: (v) => patch({ headScale: v }, false), onCommit: (v) => patch({ headScale: v }) }));
  railBody.append(s.el);
}

// ---- Face ----------------------------------------------------------------

{
  const s = section('Face', false);
  const faceSliders: { key: keyof CharacterParams; label: string }[] = [
    { key: 'faceWidth', label: 'Face width' },
    { key: 'jawWidth', label: 'Jaw width' },
    { key: 'chinLength', label: 'Chin' },
    { key: 'cheekbone', label: 'Cheekbones' },
    { key: 'browRidge', label: 'Brow ridge' },
    { key: 'noseWidth', label: 'Nose width' },
    { key: 'noseBridge', label: 'Nose bridge' },
    { key: 'noseLength', label: 'Nose length' },
    { key: 'lipFullness', label: 'Lips' },
    { key: 'eyeSize', label: 'Eye size' },
    { key: 'eyeSpacing', label: 'Eye spacing' },
    { key: 'eyeTilt', label: 'Eye tilt' },
    { key: 'earSize', label: 'Ears' },
    { key: 'facialHair', label: 'Facial hair' },
  ];
  for (const f of faceSliders) {
    s.body.append(slider({
      label: f.label, min: 0, max: 1, step: 0.02, value: params[f.key] as number, format: pct,
      onInput: (v) => patch({ [f.key]: v } as Partial<CharacterParams>, false),
      onCommit: (v) => patch({ [f.key]: v } as Partial<CharacterParams>),
    }));
  }
  railBody.append(s.el);
}

// ---- Skin ----------------------------------------------------------------

{
  const s = section('Skin', true);
  s.body.append(el('div', { class: 'field-row' }, [el('label', {}, ['Monk Skin Tone Scale'])]));
  s.body.append(swatches(MONK_TONES.map((t) => ({ hex: t.hex, name: t.name })), MONK_TONES[params.skinTone - 1].hex, (hex) => {
    const tone = MONK_TONES.find((t) => t.hex === hex)!;
    patch({ skinTone: tone.step });
  }));
  railBody.append(s.el);
}

// ---- Hair ----------------------------------------------------------------

{
  const s = section('Hair', true);
  s.body.append(chips(HAIR_STYLE_LABELS.map((h) => ({ id: h.id, label: h.label })), params.hairStyle, (id) => {
    patch({ hairStyle: id as CharacterParams['hairStyle'] });
  }));
  s.body.append(el('div', { class: 'field-row' }, [el('label', {}, ['Colour'])]));
  s.body.append(swatches(HAIR_COLORS, params.hairColor, (hex) => patch({ hairColor: hex })));
  railBody.append(s.el);
}

// ---- Clothing ------------------------------------------------------------

{
  const s = section('Clothing', true);
  const rows: { key: 'top' | 'outer' | 'bottom' | 'shoes'; label: string; options: { id: string; label: string }[] }[] = [
    { key: 'top', label: 'Top', options: [{ id: 'none', label: 'None' }, { id: 'tshirt', label: 'T-shirt' }, { id: 'shirt', label: 'Shirt' }, { id: 'tank', label: 'Tank' }, { id: 'hoodie', label: 'Hoodie' }] },
    { key: 'outer', label: 'Outer layer', options: [{ id: 'none', label: 'None' }, { id: 'jacket', label: 'Jacket' }, { id: 'blazer', label: 'Blazer' }] },
    { key: 'bottom', label: 'Bottom', options: [{ id: 'none', label: 'None' }, { id: 'trousers', label: 'Trousers' }, { id: 'shorts', label: 'Shorts' }, { id: 'skirt', label: 'Skirt' }] },
    { key: 'shoes', label: 'Shoes', options: [{ id: 'none', label: 'None' }, { id: 'sneakers', label: 'Sneakers' }, { id: 'boots', label: 'Boots' }] },
  ];
  for (const row of rows) {
    s.body.append(el('div', { class: 'field-row' }, [el('label', {}, [row.label])]));
    s.body.append(chips(row.options, params.outfit[row.key], (id) => {
      patch({ outfit: { ...params.outfit, [row.key]: id } as CharacterParams['outfit'] });
    }));
  }
  s.body.append(colourRow('Top colour', params.outfit.topColor, (hex) => patch({ outfit: { ...params.outfit, topColor: hex } }, false)));
  s.body.append(colourRow('Outer colour', params.outfit.outerColor, (hex) => patch({ outfit: { ...params.outfit, outerColor: hex } }, false)));
  s.body.append(colourRow('Bottom colour', params.outfit.bottomColor, (hex) => patch({ outfit: { ...params.outfit, bottomColor: hex } }, false)));
  s.body.append(colourRow('Shoe colour', params.outfit.shoesColor, (hex) => patch({ outfit: { ...params.outfit, shoesColor: hex } }, false)));
  railBody.append(s.el);
}

// ---- Animation -----------------------------------------------------------

{
  const s = section('Animation', true);
  s.body.append(chips(CLIP_LIST.map((c) => ({ id: c.id, label: c.label })), 'idle', (id) => {
    viewer.playClip(id as ClipName);
  }));
  railBody.append(s.el);
}

// ---- View ----------------------------------------------------------------

{
  const s = section('View', false);
  s.body.append(chips([
    { id: 'front', label: 'Front' },
    { id: 'three-quarter', label: 'Three quarter' },
    { id: 'side', label: 'Side' },
    { id: 'back', label: 'Back' },
    { id: 'face', label: 'Face' },
    { id: 'face-three-quarter', label: 'Face 3/4' },
  ], 'three-quarter', (id) => viewer.setView(id as ViewAngle)));
  railBody.append(s.el);
}

// ---- Export --------------------------------------------------------------

downloadBtn.addEventListener('click', async () => {
  if (!built) return;
  downloadBtn.disabled = true;
  exportNote.textContent = 'Packaging GLB…';
  try {
    const result = await exportGLB(built.root, `character-${Math.round(params.height * 100)}cm.glb`);
    downloadBuffer(result.buffer, result.filename);
    exportNote.textContent = `GLB written, ${(result.bytes / 1024 / 1024).toFixed(2)} MB, skeleton and skin weights included.`;
  } catch (error) {
    exportNote.textContent = `Export failed: ${(error as Error).message}`;
  } finally {
    downloadBtn.disabled = false;
  }
});

const panelToggle = document.getElementById('panel-toggle')!;
panelToggle.addEventListener('click', () => {
  const rail = document.getElementById('rail')!;
  const collapsed = rail.classList.toggle('collapsed');
  panelToggle.setAttribute('aria-expanded', String(!collapsed));
  if (collapsed) railBody.style.display = 'none';
  else railBody.style.display = '';
});

// Keep the build cheap while the tab is hidden.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) viewer.stopClip();
  else if (built) viewer.playClip('idle');
});

nameEl.textContent = 'Character';
subEl.textContent = describe();
// Do not build here. The base mesh, the garment and the weights all arrive
// asynchronously, so a build at boot is a build of the unshaped procedural
// figure, and the real one replaces it a second later. That is what put two
// different meshes on one screen and made every capture a coin toss.
// loadCc0Base() builds once, after everything is in.
if (cc0Head) rebuild('final');
else document.body.dataset.building = 'true';

/**
 * A tiny scripting surface. Used by the screenshot script and handy in the
 * console; it changes nothing the UI cannot do.
 */
(window as unknown as Record<string, unknown>).characterForge = {
  get params() { return params; },
  set(next: Partial<CharacterParams>) { patch(next); },
  /** Everything a screenshot needs before it can be trusted. */
  settled() {
    return {
      building: document.body.dataset.building,
      quality: lastQuality,
      buildCount,
      verts: built?.stats.vertices ?? 0,
      tris: built?.stats.triangles ?? 0,
      pushMoved: built?.stats.pushMoved ?? 0,
      pushMaxMm: built?.stats.pushMax ?? 0,
      clip: viewer.activeClip() ?? null,
      camera: viewer.cameraState(),
    };
  },
  /** Diagnostic switches for the garment fit, then rebuild. */
  garmentDebug(opts: { subdiv?: boolean; pushBoundary?: boolean }) {
    if (opts.subdiv !== undefined) garmentSubdiv = opts.subdiv;
    if (opts.pushBoundary !== undefined) pushSkipBoundary = !opts.pushBoundary;
    rebuild('final');
    return { subdiv: garmentSubdiv, pushBoundary: !pushSkipBoundary };
  },
  /** Diagnostic: mount garments without skinning, then rebuild. */
  garmentSkin(on: boolean) { garmentSkin_ = on; rebuild('final'); return on; },
  /** Stop the idle clip so two captures differ only by what was changed. */
  still() { viewer.stopClip(); return 'still'; },
  /** Load one of the library characters by id, and say which. */
  use(id: string) { return useCharacter(id); },
  /** Diagnostic: load a character without reshaping the base, the pre-fix path. */
  useBase(id: string) { return useCharacter(id, false); },
  /**
   * Measure the body that is actually on screen, in metres, from its own
   * vertices. Nothing here reads the parameters: the numbers come from the
   * geometry, so they can contradict the sliders.
   */
  measure() {
    if (!built) return null;
    const L = built.landmarks;
    let body: THREE.Mesh | null = null;
    built.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      if (/body|skin/i.test(m.name) && !/garment|hair|eye|brow|lash|teeth|tongue/i.test(m.name)) body = m;
    });
    if (!body) return { error: 'no body mesh' };
    const mesh = body as THREE.Mesh;
    const pos = mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    let yMin = Infinity;
    let yMax = -Infinity;
    let sum = 0;
    const xs = new Float64Array(pos.count);
    const ys = new Float64Array(pos.count);
    const zs = new Float64Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      xs[i] = x; ys[i] = y; zs[i] = z;
      if (y < yMin) yMin = y;
      if (y > yMax) yMax = y;
      sum += Math.abs(x) + Math.abs(y) + Math.abs(z);
    }
    /**
     * Width of the slice of the body that contains the centre line, at one height.
     *
     * A plain min-to-max across a horizontal band measures the arms whenever the
     * hands hang beside the hips, which is how a 0.31 m hip read 1.27 m. The
     * limbs are separated from the torso by air at that height, so the numbers are
     * clustered and the cluster straddling the centre line is the torso.
     */
    const torsoWidth = (centre: number, half: number, gap = 0.02) => {
      const inBand: number[] = [];
      for (let i = 0; i < pos.count; i++) {
        if (ys[i] < centre - half || ys[i] > centre + half) continue;
        inBand.push(xs[i]);
      }
      if (!inBand.length) return null;
      inBand.sort((a, b) => a - b);
      // Walk out from the centre line until a real gap, so the run that contains
      // x = 0 is the torso and the arms beyond the gap are left out.
      let k = 0;
      while (k < inBand.length && inBand[k] < 0) k++;
      if (k >= inBand.length) k = inBand.length - 1;
      let lo = k;
      let hi = k;
      while (lo > 0 && inBand[lo] - inBand[lo - 1] <= gap) lo--;
      while (hi < inBand.length - 1 && inBand[hi + 1] - inBand[hi] <= gap) hi++;
      return +(inBand[hi] - inBand[lo]).toFixed(4);
    };
    /** Width across the face plane only, so ears cannot be read as cheekbones. */
    const faceWidth = (centre: number, half: number) => {
      const zMid = L.headCentre[2];
      let lo = Infinity;
      let hi = -Infinity;
      for (let i = 0; i < pos.count; i++) {
        if (ys[i] < centre - half || ys[i] > centre + half) continue;
        if (Math.abs(zs[i] - zMid) > 0.045) continue;
        if (xs[i] < lo) lo = xs[i];
        if (xs[i] > hi) hi = xs[i];
      }
      return Number.isFinite(lo) ? +(hi - lo).toFixed(4) : null;
    };
    const headHeight = L.crownY - L.chinY;
    return {
      character: activeCharacter,
      name: nameEl.textContent,
      stature: +(yMax - yMin).toFixed(4),
      verts: pos.count,
      fingerprint: +sum.toFixed(2),
      shoulderBreadth: torsoWidth(L.shoulderY, 0.012, 0.05),
      hipBreadth: torsoWidth(L.hipY, 0.012),
      cheekSpan: faceWidth(L.chinY + headHeight * 0.45, 0.008),
      headWidth: torsoWidth(L.chinY + headHeight * 0.6, 0.008, 0.05),
      headBandWidth: torsoWidth(L.chinY + headHeight * 0.45, 0.008, 0.05),
      // What the macrodetails blend says it did for this character.
      macrodetails: document.body.dataset.macrodetails ?? null,
      shapedFor: shapedFor || null,
      errors: pageErrors.slice(-4),
      params: { height: params.height, sex: params.sex, build: params.build, ancestry: params.ancestry },
    };
  },
  characters() { return CHARACTERS.map((c) => ({ id: c.id, name: c.name, differs: c.differs })); },
  build(quality: Quality = 'final') { rebuild(quality); return built?.stats; },
  view(angle: ViewAngle) { viewer.setView(angle); },
  clip(name: ClipName) { viewer.playClip(name); },
  lens(mm: number) { viewer.setLens(mm); },
  /** Rotate one bone in degrees about a world axis. Used to find the rig's arm axes. */
  poseTest(bone: string, axis: 'x' | 'y' | 'z', deg: number) {
    const b = built?.rig.bones[bone];
    if (!b) return 'no bone';
    viewer.stopClip();
    b.rotation[axis] = (deg * Math.PI) / 180;
    b.updateMatrixWorld(true);
    return bone + ' ' + axis + ' ' + deg;
  },
  greybox(on: boolean) { viewer.setGreybox(on); },
  /** Every mesh in the build, with its triangle count and material colour. */
  meshes() {
    if (!built) return null;
    const out: unknown[] = [];
    built.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const mat = m.material as THREE.MeshStandardMaterial;
      const g = m.geometry;
      out.push({
        name: m.name,
        tris: g.getIndex() ? g.getIndex()!.count / 3 : g.getAttribute('position').count / 3,
        color: mat.color ? `#${mat.color.getHexString()}` : null,
        visible: m.visible,
      });
    });
    return out;
  },
  /** Show or hide one named mesh, so a frame can be judged part by part. */
  show(name: string, on: boolean) {
    if (!built) return 'no build';
    let hit = 0;
    built.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.name === name) { m.visible = on; hit++; }
    });
    return `${name} ${on ? 'on' : 'off'} (${hit})`;
  },
  /** The eye map's own iris radius, measured off the drawn canvas. */
  eyeMap() {
    if (!cc0EyeTexture) return null;
    const img = cc0EyeTexture.image as HTMLCanvasElement | HTMLImageElement | undefined;
    if (!img) return null;
    const w = (img as HTMLCanvasElement).width ?? 0;
    const h = (img as HTMLCanvasElement).height ?? 0;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    if (!g) return null;
    g.drawImage(img as CanvasImageSource, 0, 0);
    const mid = g.getImageData(0, Math.floor(h / 2), w, 1).data;
    // Walk out from the centre until the pixel stops being iris-coloured
    // (the iris is warm brown, the sclera is neutral and bright).
    let lastIris = 0;
    for (let x = Math.floor(w / 2); x < w; x++) {
      const i = x * 4;
      const r = mid[i], gg = mid[i + 1], b = mid[i + 2];
      if (r > gg + 12 && gg > b && r < 205) lastIris = x;
    }
    return { mapSize: [w, h], irisRadiusPx: lastIris - w / 2, irisRadiusUv: +(((lastIris - w / 2) / w).toFixed(4)) };
  },
  /** Where the eyeballs actually end up: world scale, position and radius. */
  eyes() {
    if (!built) return null;
    const out: unknown[] = [];
    built.root.updateMatrixWorld(true);
    built.root.traverse((o) => {
      if (o.name !== 'eyeball') return;
      const p = new THREE.Vector3();
      const q = new THREE.Quaternion();
      const sc = new THREE.Vector3();
      o.matrixWorld.decompose(p, q, sc);
      const g = (o as THREE.Mesh).geometry;
      g.computeBoundingSphere();
      out.push({
        world: [p.x, p.y, p.z].map((v) => +v.toFixed(4)),
        scale: [sc.x, sc.y, sc.z].map((v) => +v.toFixed(4)),
        radius_mm: +((g.boundingSphere?.radius ?? 0) * 1000).toFixed(2),
      });
    });
    return out;
  },
  stats() { return built?.stats; },
  THREE,
};
