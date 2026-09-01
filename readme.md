# Cyprus Sea

Real-time ocean surface simulation in Three.js — Gerstner waves on the GPU,
Fresnel sky reflection, subsurface scattering and procedural foam, tuned for
the bright sun and blue water of Cyprus.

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
│   ├── Sky.js             Preetham sky, owns the sun direction
│   ├── Environment.js     renders the sky into a cubemap for reflections
│   └── Ocean.js           the wave mesh and its ShaderMaterial
├── Shaders/
│   ├── includes/          gerstnerWave, simplexNoise3d, valueNoise3d, fresnel
│   ├── ocean/             vertex + fragment
│   └── grade/             vertex + fragment
└── Utils/                 EventEmitter, Sizes, Time, Resources, Debug, Stats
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

## Note on the colour

The Preetham sky model is physically pale and desaturated. `Sky.setTint()`
patches its fragment shader through `onBeforeCompile` rather than grading in
post, so the environment cubemap picks the tint up too — otherwise the water
would reflect a grey sky while the sky itself looked blue.
