# Neckline: cover the cut, do not polish it

Decision (from review, 31 Dec): stop trying to make the cut line smooth. Even a
perfectly smooth cut edge on a single-sided shell reads as torn paper, because
the surface has no thickness and no inside. The neckline is to be covered by a
ribbed band with real thickness that runs along the cut, so the boundary sits
inside the band and is never the silhouette. Same for the hem and sleeve
openings. The shell itself also needs thickness, a couple of millimetres, so it
reads as cloth from every angle rather than as paper.

## State of the implementation

- `clipToSurface` splits the crossed triangles and returns the boundary edge
  list. The cut field is smoothed across the surface first, and the boundary
  loop's own heights are smoothed along the loop.
- A band is generated from the boundary loop: rails at +3 mm (above the cut,
  over skin) and -18 mm (down onto the chest), each at +3 mm and -1 mm from the
  surface, stitched into four strips. Triangles are emitted in both windings so
  a wrong winding cannot cull the band away.
- **Known defect, 31 Dec (a0963a0):** the band renders as a thin dark seam
  rather than a 21 mm rib, which means the loop walk is fragmenting. The walk
  breaks whenever the boundary graph branches or a vertex is reached from two
  directions; loops shorter than 12 vertices are dropped. The boundary of a
  clipped triangle soup is not guaranteed to be a single simple cycle, and it
  is not being recovered as one.
- Next: recover the boundary as ordered cycles properly (walk by directed
  boundary edge, i.e. the edges that have no twin in the clipped index buffer,
  rather than by undirected adjacency), then the band rails follow a single
  cycle and the strip is continuous. After that, give the shell an inner
  surface and rim so it has thickness.

## Not to be done

Do not spend further runs smoothing the cut line itself. That path was tried
twice and made the sawtooth smaller without addressing why it reads as paper.

## Superseded (31 Dec, second review)

The cut-and-band path is abandoned entirely, not repaired. A garment is not a
hole in a body mesh: it is its own mesh with its own topology, collar, sleeves
and hem. The shell-cut code path is to be deleted and the garment taken from the
CC0 asset set instead, fitted from the same parameters that drive the body.

### Licence check, first pass (31 Dec)

- The MakeHuman application repository, which is where our body, hair proxies,
  eyes and eyebrows come from, ships `LICENSE.ASSETS.md`. Its whole content is
  the CC0 1.0 Universal legal text, with no carve-outs and no per-asset
  exceptions. That is the licence covering the assets in that repository,
  including the hair proxies already in `public/base/hair/`.
- That repository's bundled `makehuman/data/` directory contains 3dobjs,
  animations, eyebrows, eyes, hair, materials, modifiers, poses, proxymeshes,
  rigs, skins, targets, textures and uvs. **There is no clothes directory in
  it.** So the CC0 clothing has to come from the separate community asset pack,
  which is distributed outside that repository.
- Not yet established: which pack, whether a shirt in it fits the figure, and
  what the licence file inside that pack says. That check is the next step and
  must be done against the pack itself before anything is committed from it.
