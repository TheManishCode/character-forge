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
