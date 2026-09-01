# Caustic

A corrosive ocean on a dead world, in Three.js. Gerstner waves on the GPU,
a churning storm ceiling with lightning that lights the scene, and eroded
stone arches as the only things still standing above the waterline.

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
│   └── Islands.js         procedurally eroded arches, stacks and mesas
├── Shaders/
│   ├── includes/          gerstnerWave, simplexNoise3d, valueNoise3d, fresnel
│   ├── ocean/             vertex + fragment
│   ├── storm/             vertex + fragment
│   ├── rock/              vertex + fragment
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

`Utils/Quality.js` sizes the frame to a megapixel budget rather than trusting
`devicePixelRatio`. The ocean fragment shader runs several octaves of simplex
noise per pixel, so cost scales directly with the pixel count: on a 3024x1964
Retina panel at `devicePixelRatio` 2 the naive path renders a 5.9 megapixel
frame and drops to 36fps. Budgeting the frame to 2.6 megapixels — and the mesh
to 288 segments with it — puts the same display back at 72fps with no visible
softening. The budget is re-derived on resize, so moving the window between
displays re-tunes it.

## Notes

**Lightning is one source, three consumers.** `Sky` owns the flash value and
its decay; `Ocean` and `Islands` both read it each frame. Lighting only the
clouds makes strikes look painted onto the sky rather than happening in the
world.

**The arches are primitives, eroded.** An arch is a half-torus, a stack is a
tapered cylinder, and both get the same noise displacement pass, scaled by
height so the base stays broad while the crown is eaten away. The layout uses
a seeded PRNG so the scene is identical on every reload, and any formation
landing within `cameraClearance` of the camera is rejected — placing by
distance from the origin is not enough when the camera itself sits well
off-centre.
