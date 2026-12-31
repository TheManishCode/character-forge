# The eye, measured

Open work. This file records what was measured so the next pass does not start
from impressions.

## Scale in the reference frame

Face view of the live demo, 1280x720. Head crown to chin is 395 px for 242 mm,
so 1 px = 0.613 mm. Cross-check: the two pupil centres are 89 px apart, which is
54.5 mm, against the model's own interpupillary distance of 57.36 mm (eye centres
at +/-28.68 mm, read out of the built mesh).

## What renders against what is built

| Item | Built | Rendered | Rendered px |
| --- | --- | --- | --- |
| Iris diameter | 11.7 mm | ~7.0 mm | 11.5 |
| Opening height | 9.2 mm | ~6.4 mm | 10.5 |
| Opening width | 20.4 mm | ~18.7 mm | 29 |

Both the iris and the opening render at roughly 60-70% of their constructed size,
and by nearly the same factor, so this is not "iris too small for the ball" and
not "aperture in the wrong place". The eye as a whole is coming out small.

## Ruled out

- Bone scale: `src/core/skeleton.ts` sets no scale on any bone, including Head,
  so nothing is shrinking the eyeball through its parent.
- Sclera brightness: that was wrong (painted 230,230,229, now 205-220 with a lid
  shadow) and is fixed, but it does not change the size.

## Next measurement, not next guess

Project the eyeball's own vertices through the same camera that produced the
frame and compare the projected iris radius in pixels against the 11.5 px
measured. That separates the three remaining candidates in one step: the ball is
built small, the ball is placed further from the camera than assumed, or the
iris disc in the texture is smaller than the radius the UV layout assumes.
