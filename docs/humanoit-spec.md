# Humanoit reference measurements at 1750 mm

A spec sheet extracted from the Humanoit editor's Measure panels, with our own
figure's numbers beside each one. It exists so the proportions we build can be
checked against a shipped MetaHuman-derived character instead of against taste.

Nothing here is copied geometry. These are measurements read off a third-party
character in a browser session: numbers only. No mesh, texture, rig, morph data
or screenshot from that tool is in this repository or the demo, and none may be.

## How this was captured

- Source: `humanoit.dev/editor.html`, template **Evan** (labelled "MetaHuman ·
  Full character"), the realistic adult male preset.
- The editor reports stature **1810.0 mm** for Evan at its default size. Every
  length below was read at that size and is scaled linearly by
  **1750 / 1810 = 0.96685** to give the 1750 mm figure this library targets.
  Uniform global scaling is linear, so the scaling is exact for these measures;
  it does not model how a real 1750 mm man differs in proportion from a 1810 mm
  one.
- Body panel: 42 rows, read by scrolling the virtualised list. The panel marks
  10 of its landmarks "Measured" and the remaining 32 "Estimated"; the capture
  did not preserve which row carries which badge, so treat the split as
  unknown per row.
- Face panel: 14 rows, same method.
- Angles are reported in degrees and are scale invariant.

## Body

| Measurement | Humanoit at 1810 mm | Humanoit at 1750 mm | Ours at 1750 mm | Ours vs Humanoit |
| --- | --- | --- | --- | --- |
| Stature | 1810.0 mm | 1750.0 mm | 1750.0 mm | +0.0% |
| Minimum waist breadth | 297.3 mm | 287.4 mm | — | — |
| Hip girth | 976.7 mm | 944.3 mm | — | — |
| Thigh girth | 634.5 mm | 613.5 mm | — | — |
| Calf girth | 433.3 mm | 418.9 mm | — | — |
| Forearm girth | 340.4 mm | 329.1 mm | — | — |
| Head breadth | 172.3 mm | 166.6 mm | 187.0 mm | +12.3% |
| Hand thickness | 36.4 mm | 35.2 mm | — | — |
| Foot length | 282.8 mm | 273.4 mm | — | — |
| Heel breadth | 76.5 mm | 74.0 mm | — | — |
| Suprasternal height | 1504.9 mm | 1455.0 mm | — | — |
| Iliac crest height | 1033.9 mm | 999.6 mm | — | — |
| Waist level | 1124.7 mm | 1087.4 mm | — | — |
| Iliac spine height | 931.3 mm | 900.4 mm | — | — |
| Symphyseal height | 814.7 mm | 787.7 mm | — | — |
| Trochanter height | 881.5 mm | 852.3 mm | — | — |
| Lateral knee height | 486.4 mm | 470.3 mm | — | — |
| Upper limb length | 791.4 mm | 765.2 mm | — | — |
| Upper arm length | 333.5 mm | 322.4 mm | — | — |
| Forearm length | 256.4 mm | 247.9 mm | — | — |
| Acromial breadth | 396.5 mm | 383.4 mm | 460.0 mm | +20.0% |
| Crest breadth | 311.7 mm | 301.4 mm | — | — |
| Humeral condyle breadth | 112.5 mm | 108.8 mm | — | — |
| Femoral condyle breadth | 126.1 mm | 121.9 mm | — | — |
| Chest girth | 1014.0 mm | 980.4 mm | — | — |
| Waist girth | 860.6 mm | 832.1 mm | — | — |
| Upper arm girth | 363.0 mm | 351.0 mm | — | — |
| Head length | 211.8 mm | 204.8 mm | — | — |
| Head height | 250.4 mm | 242.1 mm | 242.0 mm | -0.0% |
| Hand length from crease | 186.5 mm | 180.3 mm | — | — |
| Hand length from stylion | 210.8 mm | 203.8 mm | — | — |
| Hand breadth | 99.6 mm | 96.3 mm | — | — |
| Medial ankle height | 85.6 mm | 82.8 mm | — | — |
| Lateral ankle height | 72.2 mm | 69.8 mm | — | — |
| Foot girth | 267.4 mm | 258.5 mm | — | — |
| Foot breadth | 111.9 mm | 108.2 mm | — | — |
| Medial instep | 209.4 mm | 202.5 mm | — | — |
| Lateral instep | 175.2 mm | 169.4 mm | — | — |
| Ball angle | 72.2° | 72.2° | — | — |
| Ball breadth | 106.5 mm | 103.0 mm | — | — |
| First toe angle | 0.7° | 0.7° | — | — |
| Fifth toe angle | 13.1° | 13.1° | — | — |

## Face

| Measurement | Humanoit at 1810 mm | Humanoit at 1750 mm | Ours at 1750 mm | Ours vs Humanoit |
| --- | --- | --- | --- | --- |
| Head width | 167.8 mm | 162.2 mm | 187.0 mm | +15.3% |
| Forehead to chin | 167.8 mm | 162.3 mm | 242.0 mm | +49.1% |
| Cheekbone span | 156.4 mm | 151.2 mm | 184.0 mm | +21.7% |
| Jaw width | 143.5 mm | 138.8 mm | — | — |
| Inner eye distance | 37.6 mm | 36.4 mm | — | — |
| Outer eye distance | 94.9 mm | 91.8 mm | — | — |
| Eye width left | 29.5 mm | 28.5 mm | — | — |
| Eye width right | 29.5 mm | 28.5 mm | — | — |
| Nose bridge to tip | 33.0 mm | 31.9 mm | — | — |
| Nose width | 42.8 mm | 41.3 mm | — | — |
| Mouth width | 54.7 mm | 52.9 mm | — | — |
| Lip height | 18.5 mm | 17.9 mm | — | — |
| Philtrum length | 17.4 mm | 16.8 mm | — | — |
| Chin height | 29.2 mm | 28.2 mm | — | — |

## Decisions

- **Head breadth stops at 164.7 mm, not 166.6.** The remaining 1.9 mm would need
  the crown knot at 1.16 instead of 1.14, and at that point the forehead reads as
  a brow ridge. A skull 1.1% narrow is closer to a person than a skull that is
  right in one number and wrong in the shape. Decided by main, 31 December 2026.
  Do not "fix" this without looking at a face render first.

## What our column means

The five numbers in the table above were measured by hand before the harness
existed and are kept only so the panel readings stay traceable. They are
superseded: `scripts/measure.mjs` now measures both meshes with one set of
definitions and writes the delta, and `docs/shape-profile.md` is its output for
the current figure. Where the two disagree, the harness is right.

Measured that way, at a common stature of 1750 mm, our figure against the
MakeHuman base it is cut from:

| Measurement | Base | Ours | Delta |
| --- | --- | --- | --- |
| Head breadth | 184.1 mm | 168.8 mm | -8.3% |
| Head depth | 202.1 mm | 202.0 mm | -0.1% |
| Crown to neck minimum | 221.5 mm | 225.0 mm | +1.6% |
| Neck breadth | 95.2 mm | 87.6 mm | -8.0% |
| Shoulder section breadth | 560.0 mm | 557.9 mm | -0.4% |
| Chest breadth | 299.0 mm | 303.9 mm | +1.6% |
| Waist breadth | 253.2 mm | 253.0 mm | -0.1% |
| Hip breadth | 397.9 mm | 397.5 mm | -0.1% |

That is the lateral warp doing exactly what it was asked to do and nothing else:
the head and neck came in, the body below the shoulder is untouched.

Against the panel numbers, head breadth is now 168.8 mm against 166.6, a 1.3%
difference. The shoulder figure cannot be compared: the panel reports a bony
acromion width and the harness reports the widest section below the neck, which
on an A-posed figure is the deltoid line. Those are different measurements and
the harness will not pretend otherwise.
