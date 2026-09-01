# Caustic

A corrosive ocean on a dead world, in Three.js. Gerstner waves on the GPU, a
churning storm ceiling with lightning that lights the whole scene, and a ringed
ice giant overhead casting its own cold track across the water.

Branches: `main` is a Mediterranean sea, `acid-world` is this. The engine is
shared — most of the difference is `config.js` and the palette.

## Setup
Download [Node.js](https://nodejs.org/en/download/).
Run this followed commands:

``` bash
# Install dependencies (only the first time)
npm install

# Run the local server at localhost:5173
npm run dev

# Build for production in the dist/ directory
npm run build
```

Append `#debug` to the URL for the lil-gui tweak panel.

## Structure

Bruno Simon's `Experience` pattern: one singleton owning the scene, with
`Sizes` / `Time` driving everything through `EventEmitter`.

```
src/Experience/
├── Experience.js          singleton, owns setup + update/resize/destroy
├── config.js              every tunable — waves, palette, sun, camera
├── Camera.js              perspective camera + OrbitControls
├── Renderer.js            WebGL renderer + EffectComposer chain
├── Passes/
│   └── GradePass.js       final saturation / vignette pass
├── World/
│   ├── World.js           builds the world once resources are ready
│   ├── Sky.js             storm dome + lightning, owns the sun direction
│   ├── Environment.js     renders the sky into a cubemap for reflections
│   ├── Ocean.js           the wave mesh and its ShaderMaterial
│   └── Planet.js          the companion ice giant, its rings and moons
├── Shaders/
│   ├── includes/          gerstnerWave, simplexNoise3d, valueNoise3d, fresnel
│   ├── ocean/             vertex + fragment
│   ├── storm/             vertex + fragment
│   ├── planet/            vertex + fragment
│   ├── rings/             vertex + fragment
│   └── grade/             vertex + fragment
└── Utils/                 EventEmitter, Sizes, Time, Resources, Debug, Stats,
                        Quality
```

Shaders are separate `.glsl` files, loaded through `vite-plugin-glsl`, which
also resolves the `#include` directives that share the noise functions.

## How it renders

1. **Vertex** — twelve Gerstner waves are summed into a displacement, with FBM
   turbulence layered on to break their periodicity. `tanh` compression rounds
   the crests off. Tangent and binormal accumulate alongside, giving an
   analytic normal for free.
2. **Fragment** — five octaves of domain-warped ripple perturb that normal.
   Fresnel mixes the water body colour against the sky cubemap, subsurface
   scattering lights the wave backs, and anisotropic wind-stretched noise
   builds the foam.
3. **Post** — bloom on the sun glints, then the grade pass.

## Performance

Two things keep the frame rate up.

**`Utils/Quality.js` sizes the frame to a megapixel budget** rather than
trusting `devicePixelRatio`. On a 3024x1964 Retina panel at `devicePixelRatio`
2 the naive path renders a 5.9 megapixel frame; the fragment shaders here are
noise-heavy, so cost scales almost linearly with that number. The budget is
re-derived on resize, so moving the window between displays re-tunes it.

**The ocean shader fades its own detail with distance.** It ran five octaves of
ripple normal plus four foam layers for every pixel, including pixels near the
horizon where each octave covers well under one pixel and simply averages out.
Gating the fine octaves on view distance removed most of that cost for free:
profiled at 1512x982 @2x, hiding the ocean entirely gained 32fps before the
change and almost nothing after it.

Measured end to end on that display: **32fps at the start of this work, 65fps
now** — and at a sharper pixel ratio than the intermediate versions ran at.

## Notes

**Lightning is one source, two consumers.** `Sky` owns the flash value and its
decay; `Ocean` reads it each frame. Lighting only the clouds makes strikes look
painted onto the sky rather than happening in the world.

**The storm replaces the physical sky model.** `Sky` is a dome with its own
multi-octave sheared FBM rather than three.js's `Sky` object — there is no
clear atmosphere here to scatter, just a permanent overcast deck.

**The planet is cold on purpose.** The obvious choice for a gas giant is warm
ochre banding, and it disappears: the storm and the sea are already brown and
green, so an ochre planet sits in the same value range as its own backdrop and
reads as a muddy lump. Cyan-white against acid green is a complementary pair,
and it is the only clean thing in frame.

**It is placed by bearing, not by eye.** Its azimuth is offset from the sun's
so the terminator falls across its face; sitting it on the same bearing as the
sun shows only the night side. Limb darkening is measured against the real view
direction — an object-space axis darkens a fixed hemisphere no matter where the
camera is, which is a tempting shortcut and a wrong one.

**Aerial perspective on the planet is additive, not a mix.** Mixing toward the
fog colour pulls the planet *down* toward the storm's value, which is exactly
what stops it reading as the brightest thing in the sky.

**The planet writes depth; the rings do not.** The planet is opaque, so it
writes to the depth buffer and the transparent rings test against it — that is
what hides the far half of the annulus behind the disc. With the planet on
`depthWrite: false` the rings drew straight across its face, which read as the
whole thing being made of glass. Render order runs storm dome (-10), planet
(-3), moons (-2), rings (-1), sea (0).

**The ring tilt was chosen by measurement, not taste.** The rings shadow the
planet only where the sun crosses their plane steeply enough; at the original
13 degrees the sun was nearly coplanar and the shadow missed the disc
entirely. Sweeping the tilt against the fraction of the lit face that falls in
shadow peaks around 35-45 degrees, so it sits at 35 — a real shadow band, and
an ellipse that still looks elegant rather than a wide open disc.

**Nothing on the planet is sampled through longitude.** `atan(z, x)` is
discontinuous at the antimeridian, and every noise field fed through it tore
along that line — the great storm most visibly, into hard rectangular blocks.
All of it is driven from the direction vector instead, which is continuous
over the whole sphere.

**The rings antialias themselves.** Their ringlet frequencies run far above the
pixel rate near the ansae, which aliases into moire. `fwidth` gives the pixel's
footprint in ring-radius, and each band fades out once its period drops below
it — much cheaper than supersampling the annulus.

**The planet lights the sea.** A second specular track, cold against the sun's
warm one. Without it the planet reads as a matte painting hung behind the scene
rather than a body in the same sky.

## License

MIT — see [LICENSE](LICENSE).
