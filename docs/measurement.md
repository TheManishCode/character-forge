# Measuring a figure

`scripts/measure.mjs` measures a human mesh from the outside: stature, a
horizontal section every 10 mm from crown to sole, and the widths and depths
derived from those sections. It writes numbers only.

The reason it exists is that "it looks right" is not a specification. Any
reference mesh we are given, and our own figure, are measured by the same code
on the same representation, so a difference in the output is a difference in
shape rather than a difference in how the two were read.

## The boundary

A reference mesh is measured and never stored. Nothing about it - vertices,
triangles, UVs, weights, morph data - enters this repository, the demo, the
build or any document. The harness enforces the part it can: it writes scalars,
and `--compare` refuses an input that carries raw vertex data. What lands in the
repository is a table of millimetres.

## Running it

```sh
# measure any mesh: .glb, .gltf (self-contained) or .obj
node scripts/measure.mjs --input reference.glb --out /tmp/reference.json

# our own figure, exported from the same code the demo renders
node scripts/bundle-ours.mjs          # bundles scripts/export-ours.ts to /tmp/ours.mjs
node /tmp/ours.mjs /tmp/ours.obj      # writes the generated body
node scripts/measure.mjs --input /tmp/ours.obj --out /tmp/ours.json

# both at one stature, with the delta on every line
node scripts/measure.mjs --compare /tmp/reference.json,/tmp/ours.json --out docs/shape-profile.md
```

Re-run all three after any change to the shape code: the bundle is cheap and the
comparison is the check.

## Options

| Flag | Effect |
| --- | --- |
| `--step` | Section spacing in metres, default 0.01 |
| `--keep-all` | Measure every surface, including helper shells |
| `--min-fraction` | Keep surfaces at least this fraction of the largest, default 1 (largest only) |
| `--at` | Stature in metres to compare at, default 1.75 |
| `--profile-step` | Spacing of the section table in `--compare`, default 0.05 |

## What the numbers mean

Every landmark is defined by a rule, not by a joint, because a plain mesh has no
joints:

- **Stature** - highest vertex minus lowest.
- **Section** - a plane at one height, intersected with the triangles. Breadth is
  left to right, depth front to back, and the surface is split into runs wherever
  there is a gap, so a torso, two arms and two legs are separate runs.
- **Head breadth** - widest torso run above the neck minimum.
- **Crown to neck minimum** - head height by this harness. It is *not*
  crown-to-chin: finding the chin needs a landmark the mesh does not carry.
- **Shoulder section breadth** - widest torso run between 0.72 and 0.83 of
  stature. This is the deltoid line on an A-posed figure, not a biacromial
  width.
- **Waist breadth** - narrowest torso run between 0.55 and 0.66 of stature.
- **Crotch height** - walking down from the waist, the last section where the
  body is still one mass.
- **Foot length and breadth** - taken from the sections below 0.045 of stature.

Girths are deliberately absent. The perimeter of a section is the convex hull of
its outline, which over-reads a real tape measurement across any concavity, so
the harness reports section breadth and depth and leaves girth to a proper
contour when one is added.

## Assumptions

- Standing, facing +Z, arms clear of the body. The tallest axis is taken as up,
  so a Z-up export is rotated rather than mis-measured.
- Units are detected from the height and scaled into human range; the factor is
  reported as `unitDetected`.
- Helper shells (lashes, teeth, hair cards) are dropped by connected component,
  keeping the largest surface by default.

## What it found in our own figure

Two defects, both fixed in the commit that added this harness:

- The body was 1720 mm tall, not 1750, and its feet floated 29 mm above the
  floor: the base file carries helper geometry below the soles, so scaling the
  whole file to 1750 mm and then dropping those helpers left the body short and
  hovering. It is now re-seated and re-scaled on the surface actually kept.
- The mesh is fragmented into about 500 disconnected shells, the largest of
  which is the head. Rendering does not care; measurement does, so runs on our
  own mesh pass `--min-fraction 0.02`. Welding it is open work.
