# Motion notes

Notes kept from a Blender reel Manish sent. They are **not** instructions for the
realistic adult figure.

Source: instagram.com/reel/Dha5bmayHWM by hazy_moon_games, Blender 5.3, posted
four days before this note was written (31 Dec 2026).

## The four tips, in Manish's words

1. Take shorter steps. Long strides read as a march; keep the feet closer under
   the body.
2. Rock side to side. Shift weight through the hips each step instead of
   tracking straight.
3. Let the head follow late. The head's rotation trails the body by a few frames
   rather than turning with it.
4. Loosen up the arms. They swing freely from the shoulders instead of a locked,
   straight-armed swing.

## What they are for

**A chibi character.** The reel demonstrates a stylised, big-headed figure, and
these four changes are what makes that kind of character read as cute. Applied
to a realistic adult they read as a cartoon: a short-stepped, hip-swinging walk
with a lagging head is a toddler's gait or a runway model's, not a person
walking down a street.

So this note is kept for a future stylised character only. It does not apply to
the adult figure and the adult walk is not built from it.

Two further limits, so nobody goes looking for them: the "cuteness" slider in
the video is an overlay graphic, not a Blender control, and the reel gives
directions without values. If a chibi character is ever built, the sway amount,
the head lag in frames and the arm swing weight are ours to choose and to write
down at that point.

## The realistic walk, which is a different thing

The adult walk follows ordinary human gait:

- heel strike, then the foot rolls flat as weight transfers
- the arm swings opposite the leg on the same side
- a slight vertical bob of the hips, lowest at double support
- the pelvis rotates with the stride and the shoulders counter-rotate
- the head stays level and looks where the body is going

`walk1.bvh`, which ships with MakeHuman, is a better starting point than any
rule set: it is a captured walk, so the timing and the weight transfer are
already right, and it can be retargeted onto our rig instead of being authored
joint by joint.

That work comes after the shape spec.
