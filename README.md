# Character Forge

A parametric 3D human character library that runs in the browser. A character is
a small object of numbers, not a stored mesh: change a parameter and the body,
face, hair and clothing are regenerated from scratch.

- **Live demo (head customiser):**
  https://raw.githack.com/TheManishCode/character-forge/gh-pages/index.html
  First visit shows githack's "External Content Notice" with an "Open the page"
  button, then the demo runs. The same files are on the `gh-pages` branch, ready
  for GitHub Pages: the branch is pushed and Pages only needs to be switched on
  in Settings, Pages, Source: branch `gh-pages`, folder `/`. It is off today
  because the token used for the push has no Pages permission.
- **Live demo (single-file build), viewable through htmlpreview:**
  https://htmlpreview.github.io/?https://raw.githubusercontent.com/TheManishCode/character-forge/main/demo.html
- **Library source:** `src/core` (framework-free, no runtime dependencies except three.js)
- **Demo:** `src/web` (vanilla TypeScript, no UI framework)

## What is real, what is texture, what is faked

This table covers the head customiser (`demo/index.html`), which is what the live
link opens. It is deliberately unkind: these are the things a buyer will find.

| Part | Real geometry | Texture | Faked, or absent | What a buyer notices |
| --- | --- | --- | --- | --- |
| Skull and face | yes, one mesh, 84,934 vertices, reshaped by 14 fields and 16 sliders | none | the female presets are the same male mesh driven by a field, not a second topology | the female heads read as male; the cheekbones and jaw are the male ones with a narrower setting |
| Skin colour | per-vertex | none | the pigment model is baked to vertex colours, so there is no pore or freckle detail at any distance | smooth, clay-like skin in close-up; no texture to zoom into |
| Skin shine | none | none | a shader patch in the demo (oil, lid crease and lip weights); the exported GLB carries a clearcoat layer instead | the GLB looks flatter than the demo; a viewer that ignores the clearcoat extension shows dry skin |
| Eyes | yes, eyeball geometry plus lids | 1024x1024 iris and pupil, drawn in code | the wet highlight is an environment-mapped dome in the demo and a baked emissive spot in the export | eyes look right at head scale; up close the iris is flat and the highlight does not move with the light |
| Brows | yes, one card per brow | 1024x512 whole-brow texture, drawn in code | nothing above the surface: a brow is a card, not hair | correct at head scale; at grazing angles and in close-up the card edge can be seen |
| Lashes | yes, cards along the lid | atlas, alpha tested | not individual lashes | reads as a lash line at head scale; it is a fringe of cards |
| Hair | yes, card geometry, about 83,000 vertices | procedural strand texture with clumps | only one short style, and only on the male presets; there is no long style in use and no hair on the female heads | the back of the head reads as grouped strokes rather than hair; there is nothing to style |
| Lips | none | none | vertex colour plus the shader's lip term; the export uses clearcoat | lips are painted onto the skin, so there is no lip edge or volume change from any angle |
| Ears | yes, part of the head mesh | none | no inner-ear detail beyond the base mesh | fine at head scale, simple in close-up |
| Neck and shoulders | yes, cut at the base | none | the body is not there | the model ends at the collarbone; this is a head, not a character |
| Inside of the mouth, teeth, tongue | none | none | absent | the mouth is closed; it cannot open |
| Rig, skeleton, blendshapes | none | none | absent from this build | nothing can be animated; a buyer who wants a game character has to rig it |
| Lighting and camera | none | none | demo-only: the GLB carries no lights and no camera | the file looks different in every viewer |
| Export | 15.0 MB binary GLB, 168,920 triangles for the head alone | four embedded PNGs | the demo's scene, lighting and tone mapping are not in the file | heavy for web delivery; fine for a desktop viewer |

In one line: the head shape is real geometry, the eyes are real geometry, the
brows, lashes and hair are cards with drawn textures, the skin and lips are
painted, and the female half, the body, the rig and the mouth do not exist yet.

## What it actually does

| Area | Coverage |
| --- | --- |
| Body | the MakeHuman CC0 mesh, driven by parameters: sex, stature 1.45–2.05 m, build, muscle, shoulder and hip width, limb and torso length, head scale |
| Head and face | the same mesh, reshaped in code to measured proportions: cranium, brow, cheekbone, jaw and neck widths are set as fractions of head height and checked against a reference measurement table (`docs/humanoit-spec.md`) |
| Skin | a pigment model, not a painted map: melanin and haemoglobin absorption over the visible spectrum, Kubelka-Munk dermis, precomputed to a 32x32x8 LUT and driven by the ten Monk tones |
| Eyes | a 24 mm ball with an 11.7 mm iris, seated behind a lid opening cut from the body, with brows and lashes draped onto the surface |
| Hair | MakeHuman's own hair proxies, cut to the skull: cap plus strand cards, keyed to the parameter set |
| Base layer | a neutral shell 1.8 mm off the body surface, so the figure is never undressed |
| Clothing | **not available on this body.** The procedural garments were cut around the old SDF body and are switched off; there is no t-shirt, trousers or shoes on the MakeHuman mesh yet |
| Rig | 22-bone standard humanoid hierarchy, skin weights from MakeHuman's own `.mhw` file, exported in the GLB |
| Animation | idle, walk, run, turn, sit, wave, nod, point, generated on the rig's bone names |
| Export | binary GLB with skeleton, skin weights, eyes, hair and the base layer as their own nodes |

## How it works

The character is a parameter object. The body it drives is the MakeHuman CC0
mesh, cut, welded, re-seated and reshaped in code (`src/core/cc0Head.ts`): the
lateral profile of the head, the eye openings, the brows, the lashes and the
base layer are all computed from the parameters and from measurements, not
stored as variants.

Three consequences are worth knowing:

1. **The mesh is CC0, the shaping is ours.** The base mesh ships in
   `public/base/` under CC0 (see the licence section below). Everything done to
   it - fitting, narrowing, cheek volume, eye apertures, brows, lashes, hair
   cut, base layer, skin material - is generated here.
2. **Nothing is authored by hand.** There are no sculpts, painted textures or
   morph targets in this repository. Skin colour is computed from published
   absorption data; the eye map is drawn to a canvas at load time.
3. **The base is swappable in principle.** `src/core/adapter.ts` defines
   `BaseProvider`, and `GlbBaseProvider` maps the same parameter object onto a
   rigged GLB. The demo does not use that path today: it builds on the CC0 mesh
   directly.

## The head base

The face is not generated from primitives. It is the **MakeHuman base mesh**, a
modelled human head with real eyelids, nose wings and lips, cut above the
shoulders, welded, Loop-subdivided and fitted to our landmarks, then skinned to
our rig and shaded with our material.

**Licence, verified at the source:** MakeHuman's `LICENSE.md`, section C, states
that the bundled assets — "the base mesh and proxies, targets and modifiers,
textures, clothes, poses and expressions" — "have been released under CC0 1.0
Universal". The asset file itself carries the same notice in its header ("This
asset was explicitly released as CC0 in september 2020"). MakeHuman's
application code is AGPL; none of it is used or linked here. Only the CC0 mesh
data is used, copied unmodified to `public/base/makehuman-base.obj`.
Source: https://github.com/makehumancommunity/makehuman

The whole body is that mesh, hands and feet included. What is ours, generated in
this repository, is everything done to it: the parameter-driven reshaping, the
eye apertures and eyeballs, brows, lashes, the hair cut, the base layer, the
pigment skin material, the rig, and the animations.

## The head customiser demo (`demo/`)

`demo/` is a single page: twelve people, fourteen characteristic sliders, a skin
tone control and an age control, with GLB export. It is not the MakeHuman body
above. It builds on Meta's **Momentum Human Rig** at LOD 0 (Apache 2.0,
attribution in `ATTRIBUTION.md`).

The page loads four kinds of data and does all the work in the browser:

| file | what it is |
| --- | --- |
| `character.glb` | the head with the eye apertures cut, and the two eyeballs. Vertex normals, per-vertex colour, no textures. |
| `weights.bin` | 14 weight fields per vertex, one byte each: how much each characteristic slider moves that vertex. |
| `presets.bin` | one int16 delta per preset: the identity change only. The sliders carry the rest. |
| `agefield.bin` | one int16 vector per vertex: how a face at age 1 differs from the same face at 0. |
| `masks.bin` | six byte masks per vertex: two brow shapes, lips, lash line and lid crease, shade young, shade aged. |
| `eyes.bin` | per-eye-vertex class (sclera, iris, pupil, limbal ring) and a shade multiplier. |
| `manifest.json` | the field list with ranges and units, the skin ramp, the preset table, the eye placement. |

Colour is per-vertex and computed live: the demo multiplies the shade and the
masks by the skin tone, so one GLB renders every complexion from very pale to
deep. Age blends the young shade into the aged one, which adds the creases and
drops the tone.

### Rebuilding it

    python3 rig/build_demo.py --out ../character-forge/demo     # from character-studio

It needs the MHR LOD 0 release asset (`mhr-assets-v1-lod0.zip`, 105 MB, unzipped
to `/tmp/lod0.npz`) and `shape_vectors.npy` extracted from it. The pipeline is
`rig/face.py` (identity, fields, age, aperture, eyes, colour), `rig/presets.py`
(the twelve people) and `rig/build_demo.py` (the assets above).

### Checking it

    python3 scripts/demo_check.py --demo demo --out /tmp/shots

Serves the page, drives it in headless Chrome through its own controls, and
writes one screenshot per preset and per slider, plus the exported GLB. The
cloud browser cannot reach this machine's localhost, so this runs a local server
and launches Chrome with `channel="chrome"` and `--enable-unsafe-swiftshader`.

## What this is not

**It is not photoreal, and it does not claim to be.** These are semi-realistic
mannequin-grade characters: the silhouette, proportions and clothing read as a
person at a glance, but the skin has no pores or wrinkles, there is no true
subsurface scattering, and the hands and face are simplified relative to a
scanned asset. Photoreal human characters come from scanned or hand-sculpted
bases with measured skin shading; generating one from primitives in a browser is
not a thing that exists today.

Known limits, stated plainly:

- Hands have four fingers and a thumb with two segments each; nails and knuckle
  creases are absent.
- The head is a scanned-grade mesh, but it is reshaped by a lateral warp, so the
  face holds up at a distance and not in a 4K close-up: the cheeks and temples
  carry the marks of the warp.
- Hair is card-based, not strand-based; there is no physics or cloth simulation.
- The body mesh arrives fragmented into several hundred disconnected shells. It
  renders smoothly, but anything that needs a watertight surface - measurement,
  offsets, cloth - has to cope with the seams.
- Rebuild cost is real: a full-quality character takes a second or two on a
  laptop. The demo builds a cheap draft while a slider is moving and a full
  quality mesh when it is released.

## Reference material

The look and the customisation ideas were studied from four Instagram reels
(Claude Code plus Blender, a Blender sculpt, the open-source Humanoit editor, and
a custom path-traced hand render), and from the user's own reference assets. What
was taken from them is proportion, framing, silhouette and the list of controls a
character customiser should have. **No geometry, texture, rig or file from any of
them is in this repository**, including no game-ripped meshes. Everything here is
generated by the code in `src/core`.

See [ATTRIBUTION.md](ATTRIBUTION.md) for the full licence position.

## Run it

```sh
npm install
npm run dev        # http://localhost:5173
npm run test       # geometry, rig, clothing and hair invariants
npm run typecheck
npm run build      # static build in dist/
```

The demo is deployed to GitHub Pages by `.github/workflows/deploy.yml` on every
push to `main`.

## Using the library

```ts
import { buildCharacter, DEFAULT_PARAMS, exportGLB } from './src/core';

const character = buildCharacter({ ...DEFAULT_PARAMS, height: 1.82, skinTone: 7 });
scene.add(character.root);

const mixer = new THREE.AnimationMixer(character.root);
mixer.clipAction(character.clips.walk).play();

const glb = await exportGLB(character.root, 'character.glb');
```

`buildCharacter` returns the root group, the rig, the skeleton, the meshes, the
clips and per-build statistics. `character.dispose()` frees the geometries and
materials of that build.

## Licence

Split by what each part is:

- **Code** (the library in `src/`, the pages, the generators): MIT, see [LICENSE](LICENSE).
- **The head in `demo/`**: the base head geometry and the identity directions are
  Meta's Momentum Human Rig, Apache 2.0, Copyright Meta Platforms, Inc. and
  affiliates - see [ATTRIBUTION.md](ATTRIBUTION.md). Apache 2.0 applies to those
  files and to the GLB built from them, not MIT.
- **The MakeHuman body** in `public/base/`: CC0 1.0, as its own header states.
- The bundled Inter font is SIL OFL 1.1. three.js is MIT.
