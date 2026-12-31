# Character Forge

A parametric 3D human character library that runs in the browser. A character is
a small object of numbers, not a stored mesh: change a parameter and the body,
face, hair and clothing are regenerated from scratch.

- **Live demo:** https://themanishcode.github.io/character-forge/
- **Library source:** `src/core` (framework-free, no runtime dependencies except three.js)
- **Demo:** `src/web` (vanilla TypeScript, no UI framework)

## What it actually does

| Area | Coverage |
| --- | --- |
| Body | sex, stature 1.45–2.05 m, build, muscle, shoulder and hip width, limb and torso length, head scale |
| Face | face width, jaw, chin, cheekbones, brow ridge, nose width/bridge/length, lips, eye size/spacing/tilt, ears, facial hair |
| Skin | the ten Monk Skin Tone Scale swatches, plus a skin shader with sheen and a light clearcoat |
| Hair | twelve styles (buzz to braids, cap-plus-strand-card) in eleven natural colours; currently switched off while the CC0 head is in use, since the old styles were grown on the procedural skull |
| Clothing | tops, outer layers, bottoms and shoes as separate skinned meshes, with per-garment colours |
| Rig | 22-bone standard humanoid hierarchy, four-influence skin weights, exported in the GLB |
| Animation | idle, walk, run, turn, sit, wave, nod, point, generated on the rig's bone names |
| Export | binary GLB with skeleton, skin weights, eyes and every garment as its own node |

## How it works

The body is a signed-distance field: ellipsoids, tapered capsules and round cones
blended with a smooth minimum, sampled on a grid and converted to triangles with
surface nets. Normals come from the field gradient. Skinning is inverse-distance
weighting to the bone segments, four strongest bones, normalised.

Three consequences are worth knowing:

1. **Clothes fit by construction.** A garment is the same body field pushed out
   by a fabric thickness and cut to a region, so a t-shirt fits a 1.98 m body and
   a 1.55 m body with no retopo step.
2. **Nothing is baked.** There are no base meshes, textures, morph targets or
   scanned assets in this repository. Every vertex is computed from the
   parameters at load time.
3. **The base is swappable.** `src/core/adapter.ts` defines `BaseProvider`. The
   shipped base is `proceduralBase`; `GlbBaseProvider` maps the same parameter
   object onto a rigged GLB whose morph targets follow the naming convention in
   `MORPH_CONVENTION`. A licensed scanned base plugs in there and the customiser
   does not change.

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

The rest of the body, the hands, feet, clothing, hair and rig are ours, generated
in this repository.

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
- The face is a fine field (roughly 3 mm voxels) so eyes, lips and nose read, but
  it will not survive a close-up at 4K.
- Hair is card-based, not strand-based; there is no physics or cloth simulation.
- The body and the head are two fields that overlap inside the neck. It is
  invisible at normal viewing distances and it is not a seamless single surface.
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

Code and generated geometry: MIT (see [LICENSE](LICENSE)). The bundled Inter font
is SIL OFL 1.1. three.js is MIT. Nothing else ships in this repository.
