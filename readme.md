# Cyprus Sea

A clear late morning on the Cyprus coast, in Three.js. Deep blue sky with
fair-weather cumulus, and gin-clear water over white sand — turquoise in the
shallows, caustics dancing on the bottom, Posidonia meadows showing through,
and the colour falling away to navy as the shelf drops off.

Branches: `main` is the original Mediterranean sea, `acid-world` is a
corrosive ocean under a storm, `cyprus` is this.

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
├── config.js              every tunable — waves, palette, sun, clouds, quality
├── Camera.js              perspective camera + OrbitControls
├── Renderer.js            WebGL renderer, straight to the canvas
├── World/
│   ├── World.js           builds the world once resources are ready
│   ├── Textures.js        one-off GPU bakes: noise, ripple normals, caustics
│   ├── Sky.js             sky dome + clouds, owns the sun and atmosphere
│   ├── Environment.js     live sky-only cubemap for reflections
│   └── Ocean.js           graded wave mesh and its ShaderMaterial
├── Shaders/
│   ├── includes/          gerstnerWave, atmosphere, fresnel, tileableNoise
│   ├── bake/              the startup texture bakes
│   ├── sky/               vertex + fragment
│   └── ocean/             vertex + fragment
└── Utils/                 EventEmitter, Sizes, Time, Resources, Debug, Stats,
                           Quality
```

Shaders are separate `.glsl` files, loaded through `vite-plugin-glsl`, which
also resolves the `#include` directives.

## How it renders

1. **Startup bakes** — tileable noise, a ripple normal map and two caustic
   nets are rendered once into mipmapped textures. Everything per-frame reads
   from these instead of evaluating noise.
2. **Sea, vertex** — ten Gerstner waves on a graded grid. Each wave fades out
   where the local cells are too coarse to resolve it.
3. **Sea, fragment** — three scrolling layers of the ripple map perturb the
   normal. The view ray is refracted down to the seabed, the bed is lit by the
   sun through the water (with caustics), and the result is filtered by
   per-channel absorption on the way back up. Fresnel mixes that with the
   reflected sky cubemap, then sun glints and distance haze go on top.
4. **Sky** — analytic gradient and sun, a cumulus layer from six texture
   fetches, and thin cirrus. Drawn last, so the depth test skips every pixel
   the sea covers.

Tone mapping (Khronos Neutral) and the sRGB conversion run at the end of each
shader. There is no post-processing chain.

## Performance

Measured on the same machine at identical resolutions, vsync off, against the
`acid-world` version this was rebuilt from:

| Frame               | before  | after    |
|---------------------|---------|----------|
| 1512x982 @1.42      | 59 fps  | 382 fps  |
| 1512x982 @2         | 32 fps  | 231 fps  |
| 2560x1440 @2        | 14 fps  | 113 fps  |

Where it came from:

**No per-pixel noise.** The old sea ran ~40 simplex evaluations per pixel and
the storm sky ~24. Baked into tileable, mipmapped textures the same kind of
detail costs a handful of fetches — and the mipmaps antialias it for free,
which the procedural version had to fake with distance fades.

**No post chain.** A 4x MSAA half-float target, a luminosity pass, ten bloom
blurs, an output pass and a grade pass meant five full-screen trips through
memory before anything was shaded. Rendering straight to the canvas removes
all of them; multisampling comes from the default framebuffer.

**A graded mesh.** The old 512x512 plane spent most of its 262k vertices on
water hundreds of metres away. The new grid grows its cells geometrically from
0.32m under the camera to ~300m at the horizon: about a third of the vertices,
and far more detail where it is visible.

**Sky last, sea first.** The sky dome is pinned to the far plane and drawn
after the sea, so the depth test rejects covered sky pixels before they shade.

**A live but cheap reflection.** The cubemap is 256px and sky-only, and one
face is re-rendered per frame: the drifting clouds stay in the reflection for
a sixth of the cost of a full capture.

**Adaptive resolution.** `Utils/Quality.js` starts the frame inside a
megapixel budget, then measures. Below 55fps it steps the pixel ratio down,
aiming straight for the target; with sustained headroom it steps back up, but
never to a ratio that already failed in the last 20s, so it does not bounce.

**Snappier controls.** OrbitControls damping is per frame. At 0.05 the camera
kept coasting for over a second after the mouse stopped, and longer at low
frame rates, which read as lag. It is 0.14 now.

## Notes

**The colour is physics, not a gradient.** Water absorbs red within a few
metres, green more slowly, blue hardly at all. Running sunlight down to white
sand and back up through `exp(-absorption * path)` is all it takes for the
shallows to read turquoise and the deep water navy — and the transition
follows the actual depth, so sandbanks and Posidonia meadows show through on
their own.

**The far sea is darker than the sky above it.** Mipmapping averages distant
ripples flat, and a flat sea at grazing angles mirrors the pale horizon. Real
distant water still has facets tilted toward the viewer, reflecting higher,
bluer sky. The shader puts that back with distance, which is why the sea line
reads as the deep band it is in photographs.

**Clouds are lit from the raw field, not the mask.** Lighting comes from the
difference between offset samples — toward the sun for self-shadowing, toward
the camera for flat grey bases. Taken from the thresholded mask, those offset
copies print their hard edges into the cloud as terraced bands.

**The sun is not in the reflection capture.** The sea draws its own glints
from a rougher sparkle normal. A sun baked into the cubemap reflected as one
soft blob instead of breaking into glitter.

**The bakes are half-float where it shows.** At 8 bits the cloud edges and the
glints, which both amplify small differences, stepped visibly.

## License

MIT — see [LICENSE](LICENSE).
