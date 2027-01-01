# Character Forge

A parametric 3D human character library that runs in the browser. A character is
a small object of numbers, not a stored mesh: change a parameter and the body,
face, hair and clothing are regenerated from scratch.

- **Live demo:** the single-file build, viewable through htmlpreview:
  https://htmlpreview.github.io/?https://raw.githubusercontent.com/TheManishCode/character-forge/main/demo.html
  (GitHub Pages is not serving this repository yet: the Pages URL returns 404,
  and the deploy workflow has never produced a deployment.)
- **Library source:** `src/core` (framework-free, no runtime dependencies except three.js)
- **Demo:** `src/web` (vanilla TypeScript, no UI framework)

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

`demo/` is a second, separate demo: a single-page head customiser with six
presets, five sliders and a GLB export. It is not the MakeHuman body above. It
builds on Meta's **Momentum Human Rig** head.

- `demo/character.glb` - the head mesh and the two eyeballs, vertex coloured, with
  vertex normals and a material that states metalness 0.0 and roughness 0.95 (the
  eyes 0.62). 8.25 MB, most of it normals: without them three.js shades the head
  flat and the specular breaks into facets.
- `demo/weights.bin` - five per-vertex weight fields (jaw, cheek, head scale, neck, nose).
- `demo/presets.bin` - six preset deltas, each a full displacement of every vertex.
- `demo/index.html` - the page: three.js from a CDN, six presets, five sliders, export.

**What is ours:** the eye aperture (a boolean subtraction of two ellipsoids per
eye, where the step between them is the lid thickness), the eyeballs and iris,
the weight fields, the six preset identities (coefficient mixes of MHR's own 117
identity directions), and the page.

**What is MHR's:** the base head and eyeball geometry, and the identity
directions. Apache 2.0, Copyright Meta Platforms, Inc. and affiliates. The
attribution is in `ATTRIBUTION.md`; the licence text is Apache 2.0, not MIT.

**What it is not:** there are no textures. Colour is per-vertex; the skin is matte
and lit flat, so it reads as painted clay rather than skin. There is no hair in
the demo. The eyes are separate meshes seated in the openings, not blended into
the lids. It is a clean stylised head that can be reshaped and exported, not a
photoreal face.

**Known faults, inherited rather than rediscovered:**

- The upper lid margin is a thin strip of triangles; where it meets the sclera it
  renders as a fine comb at close zoom. Fixing it means rebuilding the strip.
- The sclera shows a little too much above the iris, so the eyes read slightly
  wide.
- The brow ridge and the lip line are shading only: a 5% and 7% darkening in
  vertex colour. There is no brow or lash geometry.

**Running it:** it needs to be served as HTML, not opened through a raw-file
viewer: the page uses ES modules. GitHub Pages is the intended host and is not
enabled on this repository yet.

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
