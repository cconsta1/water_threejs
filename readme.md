# Cyprus Sea

Limestone stacks in clear water off the coast of Cyprus, in Three.js. The
light runs from early morning to sunset, and the sound of the sea is made
live from the same waves you are looking at.

Live at [water-threejs.vercel.app](https://water-threejs.vercel.app).

Drag to look around, scroll to move closer. The slider sets the time of day.
The sound button, or `M`, turns the sea on.

## Setup

Download [Node.js](https://nodejs.org/en/download/), then:

``` bash
# Install dependencies (only the first time)
npm install

# Run the local server at localhost:5173
npm run dev

# Build for production in the dist/ directory
npm run build
```

`npm run dev` also prints a Network address. Open that one on a phone or
tablet on the same Wi-Fi to try the scene there.

Append `#debug` to the URL for the tweak panel and the frame rate.

## Structure

Bruno Simon's `Experience` pattern: one singleton owns the scene, with
`Sizes` and `Time` driving everything through `EventEmitter`.

```
src/Experience/
├── Experience.js          singleton, owns setup, update, resize, destroy
├── config.js              every tunable: waves, water, sky, rocks, quality
├── Camera.js              orbit controls, plus riding the swell
├── Renderer.js            WebGL renderer, straight to the canvas
├── Interface.js           sound button and time of day
├── Audio/
│   ├── Sound.js           on, off, remembered choice, tab visibility
│   └── SeaSound.js        the synthesiser
├── World/
│   ├── World.js           builds the parts in order, updates them
│   ├── Textures.js        noise baked on the GPU at startup
│   ├── Spectrum.js        the sea state, as wave amplitudes
│   ├── WaveField.js       spectrum to surface by FFT, foam, caustics
│   ├── atmosphere.js      solar position and the colour of sunlight
│   ├── Sky.js             sky map with clouds, owns the sun
│   ├── Rocks.js           the stacks, their height map and reflection
│   ├── Ocean.js           graded mesh and water material
│   ├── Surf.js            watches the waves, reports crests hitting rock
│   └── Spray.js           water thrown up by those crests
├── Shaders/
└── Utils/
```

Shaders are separate `.glsl` files, loaded through `vite-plugin-glsl`, which
also resolves the `#include` directives.

## How it works

**Waves.** `Spectrum.js` builds a JONSWAP wind sea and a long westerly swell.
Every frame the GPU turns it into a surface with an inverse FFT, in three
tiles of 250, 37 and 5.9 metres that each carry a separate band of
wavelengths. Whitecaps appear where the surface folds over itself.

**Sound.** The 260 strongest waves are also summed on the CPU, at the viewer
and at points along the waterline of the stacks. Those heights move the
camera, throw the spray and play the sound, so all three agree. There are no
recordings: filtered noise and bubbles are shaped by the passing crests, foam
hiss drains after them, and each hit on the rock is placed in space and
delayed by the speed of sound.

**Water.** The view ray is refracted down to a sandy bed, which is lit by
sunlight that came down through the same water. Absorption takes red first,
which is why the shallows are turquoise and the deep water is navy. Caustics
are traced through the actual surface.

**Sky.** Rayleigh, Mie and ozone scattering, then a ray march through a layer
of cumulus. It is drawn into a map one tile per frame and cross-faded, so the
clouds move without being marched for every pixel. The reflections and the
haze on the horizon read the same map.

**Time of day.** The sun follows its real path for mid September at 34.7° N,
in solar time.

**Resolution.** `Quality.js` starts inside a megapixel budget, measures the
frame rate and adjusts the pixel ratio to hold it. If fewer pixels do not make
it faster, as in Low Power Mode on an iPhone, it gives the sharpness back.

**Phones and tablets.** There are three levels of detail in `config.js`, for
phones, tablets and desktops. The lower ones have a smaller FFT, sky map, sea
mesh and shadow map, less spray and a lighter rock model (1.1 MB rather than
3 MB). A phone frame costs about half of what it would at the desktop level.
In portrait the view widens to keep the stacks in frame.

## Performance

Uncapped, on an M4 Pro in Chrome, with adaptive resolution switched off:

| Frame          | fps |
|----------------|-----|
| 1512x982 @1.42 | 155 |
| 1512x982 @2    | 113 |
| 2560x1440 @2   | 68  |

## Credits

The stacks are instances of [Boulder 01](https://polyhaven.com/a/boulder_01)
from Poly Haven (CC0), simplified and recoloured. The typeface is
[Commissioner](https://fonts.google.com/specimen/Commissioner) (SIL Open Font
License).

## License

MIT, see [LICENSE](LICENSE).
