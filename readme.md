# Cyprus Sea

The sea at Petra tou Romiou, the rocks off the south west coast of Cyprus where
Aphrodite is said to have been born, in Three.js. It shows the place as it is
right now: wherever you open it, the sun, the moon and the stars stand where
they do over Cyprus at that moment, under the weather there is there, and the
sound follows the waves you see.

Live at [cconsta1.github.io/water_threejs](https://cconsta1.github.io/water_threejs/).

Drag to look around, scroll to move closer, and touch the water to stir it.
`M` turns the sound on and off.

To see another hour, add it to the address in Cyprus time: `?at=18:30` for
today, or `?at=2026-06-21T18:30` for another day. `?weather=clear`, `overcast`,
`rain` or `storm` shows other weather than the real one.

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
├── config.js              every tunable: waves, sky, rocks, foam, quality
├── Camera.js              orbit controls, riding the swell, staying above it
├── Renderer.js            WebGL renderer
├── Post.js                glare, night vision, tone curve and grain
├── Interface.js           the time in Cyprus, and the sound switch
├── Audio/
│   ├── Sound.js           on, off, remembered choice, looks ahead for crests
│   └── SeaSound.js        plays and mixes the recordings
├── World/
│   ├── World.js           builds the parts in order, updates them
│   ├── Textures.js        noise baked on the GPU at startup
│   ├── Spectrum.js        the sea state, as wave amplitudes
│   ├── WaveField.js       spectrum to surface by FFT, whitecaps, caustics
│   ├── Rocks.js           the rocks, their distance field, shadow, reflection
│   ├── Wash.js            ripples and foam around the rocks
│   ├── atmosphere.js      where the sun, moon and stars are
│   ├── Sky.js             sky map, stars, moon, the light they give
│   ├── Ocean.js           graded mesh and water material
│   ├── Surf.js            watches the waves, reports crests hitting rock
│   ├── Splash.js          water thrown up by those crests
│   ├── Rain.js            drops in the air, and where they land
│   └── Touch.js           a hand in the water
├── Shaders/
└── Utils/
    ├── Clock.js           the time in Cyprus, from anywhere
    ├── Weather.js         the weather there, turned into light, wind and waves
    └── ...
```

Shaders are separate `.glsl` files, loaded through `vite-plugin-glsl`, which
also resolves the `#include` directives.

## How it works

**Time.** `Clock.js` reads the time in Cyprus from the visitor's own clock.
`atmosphere.js` works out from it where the sun and moon are, to within half a
degree, and which way the stars are turned. The moon has its real phase, and a
full one drowns the faint stars.

**Weather.** `Weather.js` asks Open-Meteo for the cloud, wind, rain and waves
at the rocks, and again every quarter of an hour. The sky and the rain follow
as they change; the waves are set when the page opens, and kept lower than
those of a real storm. Without an answer it is a fair day. Lightning is some
kilometres off, and its thunder as late as that makes it.

**Waves.** `Spectrum.js` builds a JONSWAP wind sea and a long swell from the
south. Every frame the GPU turns it into a surface with an inverse FFT, in
three tiles of 250, 37 and 5.9 metres that each carry a separate band of
wavelengths.

**Splashes.** A crest that hits the rock goes up in jets, each strung out into
drops because its tip is faster than its root. A drop is written once, when
it is thrown, and the GPU works out its flight.

**Foam.** Crests that fold over leave whitecaps. Around the rocks a square of
sea is simulated on the GPU: foam is made where the swell breaks, drifts with
it, is pulled off the rock as each wave drains, and thins out into lace.
Bubbles below the surface turn the water milky under it.

**Rocks.** A scan of a real sea cliff, wrapped around shapes modelled on the
rocks of Petra tou Romiou. A small volume holds the distance to the rock at
every point around it. Reflections, foam, the places where waves break and the
camera all read from that.

**Sky.** Rayleigh, Mie and ozone scattering and ray marched clouds, drawn into a
map a few tiles at a time. The stars are the 4,530 brightest of the Yale
catalogue. At night the picture loses colour as eyes do in the dark.

**Sound.** The recordings are of real waves. The 260 strongest waves on screen
are also summed on the CPU, at the viewer and along the rocks. Reading the sea
3.6 seconds ahead shows when the next crest will pass, so a recording can start
early enough for its loudest moment to meet it. Waves on the rock are heard
from where they break, and the hiss of foam rises and falls with the foam.

**Resolution.** `Quality.js` starts inside a megapixel budget and measures the
frame rate. A fast display that asks for more frames than the GPU can draw gets
every second one, evenly spaced. Below that the pixel ratio is lowered. If fewer
pixels do not make it faster, as in Low Power Mode on an iPhone, it gives the
sharpness back.

**Phones and tablets.** There are three levels of detail in `config.js`, for
phones, tablets and desktops. The lower ones have a smaller FFT, sky map, sea
mesh and foam simulation, less spray and lighter rocks. In portrait the view
widens to keep the tall rock in frame.

## Credits

- Milky Way: [Deep Star Maps 2020](https://svs.gsfc.nasa.gov/4851), NASA/Goddard
  Space Flight Center Scientific Visualization Studio
- Moon: [CGI Moon Kit](https://svs.gsfc.nasa.gov/4720), NASA's Scientific
  Visualization Studio
- Stars: Yale Bright Star Catalogue, 5th edition
- Rocks: made from the scan [Coastal Cliff 02](https://polyhaven.com/a/coastal_cliff_02),
  and the sea bed from [Ganges River Pebbles](https://polyhaven.com/a/ganges_river_pebbles),
  both from Poly Haven (CC0)
- Rock detail: [Rock Boulder Dry](https://polyhaven.com/a/rock_boulder_dry)
  and [Rock Face 03](https://polyhaven.com/a/rock_face_03), Poly Haven (CC0)
- Weather: [Open-Meteo](https://open-meteo.com/) (CC BY 4.0)
- Recordings, all CC0 on Freesound: Night Cyprus Sea2 by dsound1977
  ([367356](https://freesound.org/s/367356/)), and waves and splashes by
  bruno.auzet ([654444](https://freesound.org/s/654444/),
  [654442](https://freesound.org/s/654442/),
  [525028](https://freesound.org/s/525028/)), lazymonk
  ([214317](https://freesound.org/s/214317/)), TRP
  ([574542](https://freesound.org/s/574542/),
  [717852](https://freesound.org/s/717852/)), Eelke
  ([279048](https://freesound.org/s/279048/)) and Znalac
  ([163696](https://freesound.org/s/163696/))
- Thunder and rain, also CC0 on Freesound: TRP ([574385](https://freesound.org/s/574385/)),
  Fission9 ([581125](https://freesound.org/s/581125/)) and Kragnour
  ([473864](https://freesound.org/s/473864/)), and rain by hz37
  ([393728](https://freesound.org/s/393728/))
- Typeface: [GFS Neohellenic](https://fonts.google.com/specimen/GFS+Neohellenic)
  by the Greek Font Society (SIL Open Font License)

## License

MIT, see [LICENSE](LICENSE).
