import * as THREE from 'three'

// Every tunable. Units are metres, seconds and radians unless noted.
// Light is in arbitrary units with the sun at `sky.sunIrradiance` above the
// atmosphere; `sky.moods` says how far the eye opens to it.

export const waves = {
    seed: 7,

    // Three FFT tiles. Each one covers a separate band of wavelengths, so
    // their sizes only need to be unrelated enough to hide the repetition.
    tiles: [ 250, 37, 5.9 ],

    // Sea raised by the local breeze (JONSWAP)
    windSpeed: 5.4,
    windHeading: 36,         // compass bearing the wind blows towards
    fetch: 30000,

    // Long swell from the open Mediterranean, arriving in sets
    swellHeight: 0.60,       // significant height
    swellPeriod: 6.4,
    swellHeading: 352,

    choppiness: 1.08,        // horizontal pull that sharpens the crests

    // Whitecaps start where the surface folds tighter than this
    foamThreshold: [ 0.86, 0.70, 0.0 ],
    foamGain: 3.4,
    foamLife: 4.2
}

export const ocean = {
    // Reach of the sea mesh. Its cells are small near the viewer and grow
    // towards the horizon, by amounts set per device in `quality`.
    extent: 9000,

    // Depth of the bed: depthMin near the viewer, deepening with distance
    depthMin: 1.9,
    depthSlope: 0.062,

    causticDepth: 10.0,      // depth the caustic pattern is focused at
    foamTile: 5.2            // size of the foam texture on the water
}

export const sky = {
    // Petra tou Romiou, on the south west coast
    latitude: 34.6632,
    longitude: 32.6274,
    timeZone: 'Asia/Nicosia',
    viewBearing: 272,        // compass bearing of the opening view, -Z

    moonRadius: 0.0062,      // a little larger than life

    sunIrradiance: 20,
    moonIrradiance: 0.13,    // when full
    starlight: 1.7,
    milkyWay: 0.030,

    cloudCoverage: 0.36,     // when the weather is not known

    // Height of the sun in degrees: light from the whole sky, exposure
    moods: [
        [  60, [ 3.10, 4.10, 6.00 ], 0.250 ],
        [  30, [ 2.70, 3.50, 5.20 ], 0.300 ],
        [  12, [ 1.90, 2.45, 3.70 ], 0.400 ],
        [   4, [ 1.05, 1.25, 1.95 ], 0.62 ],
        [   0, [ 0.50, 0.60, 0.86 ], 1.05 ],
        [  -4, [ 0.140, 0.200, 0.330 ], 2.6 ],
        [  -8, [ 0.036, 0.060, 0.112 ], 6.0 ],
        [ -13, [ 0.0150, 0.0230, 0.0420 ], 8.0 ],
        [ -18, [ 0.0110, 0.0170, 0.0300 ], 8.2 ]
    ]
}

export const rocks = {
    // Volume holding the distance to the rock at every point around it
    fieldMin: [ -24, -4, -32 ],
    fieldSize: [ 56, 20, 38 ],
    fieldCells: [ 112, 40, 76 ],

    // Sphere that holds everything above the water
    centre: [ 5, 4, -14 ],
    radius: 28
}

// Square of sea around the rocks that remembers what disturbs it
export const wash = {
    centre: [ 1, -8 ],
    size: 80,
    rippleSpeed: 2.5,
    foamLife: 7.5,           // seconds the foam lasts
    sparkle: 0.30            // light of the plankton on the darkest nights
}

export const colors = {
    // Absorption of clear coastal water per metre. Red goes first, which is
    // why pale stones turn turquoise under a few metres of it.
    absorption: new THREE.Color(0.34, 0.058, 0.050),
    // Fraction of light that very deep water sends back up
    deep: new THREE.Color(0.0026, 0.0190, 0.0300),
    seagrass: new THREE.Color(0.026, 0.040, 0.020),
    background: '#0b1622'
}

export const quality = {
    maxPixelRatio: 2,
    targetFps: 55,
    upgradeFps: 58,

    // Chosen once at startup: phones, tablets and weak computers, the rest.
    // `megapixels` is where the resolution starts before anything is measured.
    levels: {
        low: {
            megapixels: 1.15, minPixelRatio: 0.9, samples: 0,
            cellSize: 0.5, cellGrowth: 1.07, fftSize: 128, halfFloat: true,
            skyWidth: 1536, cloudSteps: 64, shadowSize: 1024,
            washSize: 384, mirrorScale: 0.33, spray: 260,
            rocks: 'rock/rocks-small.glb', rockColor: 'rock/color-small.webp', rockNormal: 'rock/normal-small.webp',
            milkyWay: 'sky/milky-way-small.webp'
        },
        medium: {
            megapixels: 2.0, minPixelRatio: 0.75, samples: 2,
            cellSize: 0.42, cellGrowth: 1.062, fftSize: 128, halfFloat: true,
            skyWidth: 2048, cloudSteps: 80, shadowSize: 2048,
            washSize: 512, mirrorScale: 0.4, spray: 420,
            rocks: 'rock/rocks-small.glb', rockColor: 'rock/color-small.webp', rockNormal: 'rock/normal-small.webp',
            milkyWay: 'sky/milky-way-small.webp'
        },
        high: {
            megapixels: 3.0, minPixelRatio: 0.6, samples: 2,
            cellSize: 0.34, cellGrowth: 1.055, fftSize: 256, halfFloat: false,
            skyWidth: 3072, cloudSteps: 112, shadowSize: 2048,
            washSize: 768, mirrorScale: 0.4, spray: 640,
            rocks: 'rock/rocks.glb', rockColor: 'rock/color-small.webp', rockNormal: 'rock/normal-small.webp',
            milkyWay: 'sky/milky-way-small.webp'
        }
    }
}

export const camera = {
    fov: 50,
    // Portrait screens open up vertically until they see this much sideways
    minHorizontalFov: 38,
    maxFov: 70,
    near: 0.3,
    far: 20000,
    position: new THREE.Vector3(-3.5, 2.7, 15),
    target: new THREE.Vector3(-0.5, 3.9, -13),
    minDistance: 9,
    maxDistance: 70,
    minPolarAngle: Math.PI * 0.12,
    maxPolarAngle: Math.PI * 0.53,
    // The least height above the water around the viewer
    clearance: 1.5,
    // How much of the passing swell the viewer rides
    heave: 0.5,
    // Waves with a greater deviation than this rock the viewer no more
    steadiness: 0.20
}
