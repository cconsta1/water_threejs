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
frame and drops to 36fps. Budgeting the frame down — and the mesh to 288
segments with it — puts the same display back near 70fps with no visible
softening. The budget is re-derived on resize, so moving the window between
displays re-tunes it.

Profiling at 2.6MP put islands at ~13fps, the ocean at ~15, the storm dome at
~8 and bloom at ~6: the cost is spread evenly across noise-heavy fragment
shaders with no single hotspot worth optimising away, which is why the budget
is the lever rather than any one pass.

## Notes

**Lightning is one source, three consumers.** `Sky` owns the flash value and
its decay; `Ocean` and `Islands` both read it each frame. Lighting only the
clouds makes strikes look painted onto the sky rather than happening in the
world.

**The rock is signed distance fields, marched into meshes.** The first version
displaced the vertices of a torus or cylinder, and it looked terrible: adjacent
vertices move independently, so faces stretch into spikes and pass through each
other. An SDF is watertight by construction and cannot self-intersect, and
polynomial smooth-minimum melts separate lumps into one continuous mass, so a
stack reads as eroded rock rather than a pile of primitives. `Utils/
MarchingCubes.js` polygonises them; erosion is noise *subtracted from the
field*, which eats into the surface everywhere at once instead of tearing it.

Two things that follow from this:

- Each formation is anchored against its own measured bounding box, not a
  fixed depth. Marching cubes does not reach the bottom of the sampling
  volume, so an assumed offset leaves the smaller formations hanging in the
  air.
- Surface crag is a normal perturbation in the fragment shader, not geometry.
  That keeps the triangle count low and the silhouette clean, and the fine
  pitting layer fades out past 420 units where it stops being visible.

The layout uses a seeded PRNG so the scene is identical on every reload, and
any formation landing within `cameraClearance` of the camera is rejected —
placing by distance from the origin is not enough when the camera itself sits
well off-centre.
