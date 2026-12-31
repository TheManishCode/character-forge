# Realism checklist

Every keyword from the realism sheet, in weight order, with the state of our build against it.
One lever, or a small group that can be attributed, per commit. Each row records what changed and
which frame the before and after were judged on. A row stays open until a render shows the change.

101 entries: High 44, Medium 46, Low 11.

States: `open` not attempted, `wip` attempted and not yet judged, `better` a judged frame improved,
`no-change` attempted with no visible effect, `worse` attempted and the frame got worse, `n/a` does not apply to three.js or to our asset route.

| ID | Group | Parameter | Weight | State | What changed | Judged on |
| --- | --- | --- | --- | --- | --- | --- |
| K001 | Skin | Subsurface scattering (SSS) | High | open | | |
| K002 | Skin | Scattering radius / mean free path | High | open | | |
| K003 | Skin | Diffusion profile | High | open | | |
| K004 | Skin | Albedo / base colour | High | open | | |
| K005 | Skin | Roughness map | High | open | | |
| K008 | Skin | Micro-displacement / pore scale | High | open | | |
| K015 | Skin | Wrinkle maps | High | open | | |
| K020 | Eyes | Sclera | High | open | | |
| K022 | Eyes | Iris | High | open | | |
| K025 | Eyes | Cornea | High | open | | |
| K026 | Eyes | Corneal refraction / iris parallax | High | open | | |
| K030 | Eyes | Specular highlight position | High | open | | |
| K031 | Eyes | Eye wetness / clearcoat | High | open | | |
| K036 | Hair | Strand versus card | High | open | | |
| K037 | Hair | Hair density | High | open | | |
| K038 | Hair | Clumping | High | open | | |
| K039 | Hair | Flyaways | High | open | | |
| K040 | Hair | Hairline | High | open | | |
| K041 | Hair | Groom shape / flow | High | open | | |
| K042 | Hair | Anisotropy along the strand | High | open | | |
| K050 | Hair | Hair shadow on the face | High | open | | |
| K051 | Face and head | Asymmetry | High | open | | |
| K052 | Face and head | Eyelid geometry | High | partial | Eyelid mask darkens the crease; lid geometry still uncut | |
| K053 | Face and head | Lip seal | High | partial | MPFB2 lip mask tints the lip body; no seam or corner modelling yet | |
| K055 | Face and head | Ear thickness and helix | High | partial | Ear mask adds shading only; helix is still the base mesh shape | |
| K056 | Face and head | Age cues | High | open | | |
| K057 | Face and head | Micro-expression | High | open | | |
| K059 | Face and head | Blink timing and rate | High | open | | |
| K060 | Face and head | Gaze micro-motion / saccades | High | open | | |
| K066 | Light | HDRI environment | High | open | | |
| K067 | Light | Key light | High | open | | |
| K069 | Light | Rim / kicker light | High | open | | |
| K070 | Light | Light size | High | open | | |
| K072 | Light | Contact shadow | High | open | | |
| K077 | Light | Specular highlight placement | High | open | | |
| K080 | Camera, lens and post | Focal length | High | open | | |
| K081 | Camera, lens and post | Aperture / f-stop | High | open | | |
| K082 | Camera, lens and post | Focus distance | High | open | | |
| K083 | Camera, lens and post | Depth of field / defocus blur | High | open | | |
| K086 | Camera, lens and post | ACES tone mapping | High | open | | |
| K088 | Camera, lens and post | Film grain | High | open | | |
| K095 | What a browser three.js pipeline cannot do | True subsurface scattering | High | open | | |
| K096 | What a browser three.js pipeline cannot do | Strand hair rendering | High | open | | |
| K097 | What a browser three.js pipeline cannot do | Corneal refraction of the iris | High | open | | |
| K006 | Skin | Specular intensity map | Medium | open | | |
| K007 | Skin | Dual lobe specular | Medium | open | | |
| K009 | Skin | Cavity map | Medium | open | | |
| K010 | Skin | Curvature map | Medium | open | | |
| K011 | Skin | Fuzz / vellus hair | Medium | open | | |
| K012 | Skin | Sheen | Medium | open | | |
| K014 | Skin | IOR (index of refraction) | Medium | open | | |
| K016 | Skin | Translucency / backlight | Medium | open | | |
| K017 | Skin | Thickness map | Medium | open | | |
| K018 | Skin | Pigment-based colour (melanin, haemoglobin) | Medium | open | | |
| K019 | Skin | Subsurface shadow softness | Medium | open | | |
| K021 | Eyes | Limbus | Medium | open | | |
| K023 | Eyes | Iris normal map / concavity | Medium | open | | |
| K024 | Eyes | Pupil | Medium | open | | |
| K028 | Eyes | Tear film / meniscus | Medium | open | | |
| K029 | Eyes | Caruncle | Medium | open | | |
| K032 | Eyes | Sclera roughness variation | Medium | open | | |
| K033 | Eyes | Eyelid shadow on the eyeball | Medium | open | | |
| K034 | Eyes | Eye bulge geometry | Medium | open | | |
| K043 | Hair | Primary specular (R) | Medium | open | | |
| K044 | Hair | Secondary specular (TRT) | Medium | open | | |
| K045 | Hair | TT transmission | Medium | open | | |
| K046 | Hair | Strand roughness | Medium | open | | |
| K047 | Hair | Pigment / melanin concentration | Medium | open | | |
| K049 | Hair | Alpha and depth sorting | Medium | open | | |
| K054 | Face and head | Vermillion border | Medium | open | | |
| K058 | Face and head | Action units (FACS) | Medium | open | | |
| K061 | Face and head | Pore distribution | Medium | open | | |
| K062 | Face and head | Nasolabial fold | Medium | open | | |
| K063 | Face and head | Jaw and neck | Medium | open | | |
| K064 | Face and head | Teeth | Medium | open | | |
| K068 | Light | Fill light | Medium | open | | |
| K071 | Light | Bounce / indirect light | Medium | open | | |
| K073 | Light | Ambient occlusion, baked | Medium | open | | |
| K074 | Light | Screen-space ambient occlusion | Medium | open | | |
| K075 | Light | Shadow softness / penumbra | Medium | open | | |
| K076 | Light | Colour temperature and white balance | Medium | open | | |
| K078 | Light | Exposure | Medium | open | | |
| K084 | Camera, lens and post | Bokeh shape | Medium | open | | |
| K087 | Camera, lens and post | Output colour space | Medium | open | | |
| K091 | Camera, lens and post | Bloom / glare | Medium | open | | |
| K092 | Camera, lens and post | Motion blur | Medium | open | | |
| K093 | Camera, lens and post | Shutter angle | Medium | open | | |
| K099 | What a browser three.js pipeline cannot do | Sub-surface transmission shadows | Medium | open | | |
| K100 | What a browser three.js pipeline cannot do | Area lights casting soft shadows | Medium | open | | |
| K101 | What a browser three.js pipeline cannot do | Sub-pixel pore displacement | Medium | open | | |
| K013 | Skin | Specular tint | Low | open | | |
| K027 | Eyes | Iris caustics | Low | open | | |
| K035 | Eyes | Boundary bleed | Low | open | | |
| K048 | Hair | Root to tip taper | Low | open | | |
| K065 | Face and head | Head proportions | Low | open | | |
| K079 | Light | Inverse-square falloff | Low | open | | |
| K085 | Camera, lens and post | Realistic lens system | Low | open | | |
| K089 | Camera, lens and post | Chromatic aberration | Low | open | | |
| K090 | Camera, lens and post | Vignetting | Low | open | | |
| K094 | Camera, lens and post | Lens distortion | Low | open | | |
| K098 | What a browser three.js pipeline cannot do | Per-wavelength dispersion in a lens | Low | open | | |

## Already in the build before this list existed

These are recorded so the list does not restart them, and so each one is judged on a frame rather than assumed:

- Skin material carries a warm rim term at grazing angles as the stand-in for subsurface scattering. It is an approximation, not a scattering model, and the README says so.
- Skin albedo, roughness and bump are painted in the base mesh UV space.
- Eyes are the MakeHuman CC0 eyeball mesh with its own sclera and iris texture; brows and lashes are modelled.
- Short hair is groomed cards plus a scalp shell cut from the base mesh.
- Standing idle is driven by MakeHuman CC0 skin weights.

