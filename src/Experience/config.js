import * as THREE from 'three'

// Every tunable. Units are metres, seconds and radians unless noted.
// Light is in arbitrary radiometric units with the sun at `sky.sunIrradiance`
// above the atmosphere; `exposure` brings it down to display range.

export const waves = {
    seed: 7,

    // Three FFT tiles. Each one covers a separate band of wavelengths, so
    // their sizes only need to be unrelated enough to hide the repetition.
    tiles: [ 250, 37, 5.9 ],

    // Sea raised by the local breeze (JONSWAP)
    windSpeed: 5.6,
    windHeading: 96,         // compass bearing the wind blows towards
    fetch: 32000,

    // Long swell from the open Mediterranean, arriving in sets
    swellHeight: 0.62,       // significant height
    swellPeriod: 6.2,
    swellHeading: 56,

    choppiness: 1.05,        // horizontal pull that sharpens the crests

    // Whitecaps start where the surface folds tighter than this
    foamThreshold: [ 0.84, 0.68, 0.0 ],
    foamGain: 3.2,
    foamLife: 3.4
}

export const ocean = {
    // Reach of the sea mesh. Its cells are small near the viewer and grow
    // towards the horizon, by amounts set per device in `quality`.
    extent: 9000,

    // Depth of the sand: depthMin near the viewer, deepening with distance
    depthMin: 2.3,
    depthSlope: 0.075,

    causticDepth: 10.0,       // depth the caustic pattern is focused at
    seagrass: 0.85           // Posidonia meadows
}

export const sky = {
    latitude: 34.7,          // Petra tou Romiou
    declination: 2,          // mid September
    viewBearing: 262,        // compass bearing of the opening view, -Z

    hour: 10.75,
    minHour: 7,
    maxHour: 17.95,

    sunIrradiance: 20,

    cloudCoverage: 0.43,
    cloudWind: 4.5
}

export const rocks = {
    // [ x, z, base height, scale, turn, tilt ]
    placements: [
        [  12.0, -29.0, -5.4, 16.5, 0.61,  0.04 ],
        [  28.0, -20.0, -3.6,  8.4, 3.69, -0.10 ],
        [  -6.5, -38.0, -2.5,  5.4, 0.96,  0.12 ],
        [  -9.5, -29.5, -1.7,  2.5, 2.06,  0.05 ]
    ],
    // Square area of the height map around them
    mapCentre: [ 10, -28 ],
    mapSize: 84,
    mapResolution: 320
}

export const colors = {
    // Absorption of clear coastal water per metre. Red goes first, which is
    // why white sand turns turquoise under a few metres of it.
    absorption: new THREE.Color(0.33, 0.052, 0.036),
    // Fraction of light that very deep water sends back up
    deep: new THREE.Color(0.0022, 0.0165, 0.036),
    sand: new THREE.Color(0.66, 0.58, 0.44),
    seagrass: new THREE.Color(0.030, 0.045, 0.022),
    background: '#7fa3c4'
}

export const quality = {
    maxPixelRatio: 2,
    targetFps: 55,
    upgradeFps: 58,

    // Chosen once at startup: phones, tablets and weak computers, the rest.
    // `megapixels` is where the resolution starts before anything is measured.
    levels: {
        low: {
            megapixels: 1.3, minPixelRatio: 0.9, antialias: false,
            cellSize: 0.5, cellGrowth: 1.07, fftSize: 128, halfFloat: true,
            skyWidth: 1536, cloudSteps: 72,
            shadowSize: 1024, mirrorScale: 0.4, spray: 2000,
            model: 'models/sea-stack-small.glb'
        },
        medium: {
            megapixels: 2.4, minPixelRatio: 0.75, antialias: true,
            cellSize: 0.42, cellGrowth: 1.062, fftSize: 128, halfFloat: true,
            skyWidth: 2048, cloudSteps: 96,
            shadowSize: 1024, mirrorScale: 0.4, spray: 3200,
            model: 'models/sea-stack-small.glb'
        },
        high: {
            megapixels: 4.2, minPixelRatio: 0.6, antialias: true,
            cellSize: 0.34, cellGrowth: 1.055, fftSize: 256, halfFloat: false,
            skyWidth: 3072, cloudSteps: 128,
            shadowSize: 2048, mirrorScale: 0.5, spray: 5200,
            model: 'models/sea-stack.glb'
        }
    }
}

export const camera = {
    fov: 50,
    // Portrait screens open up vertically until they see this much sideways
    minHorizontalFov: 42,
    maxFov: 72,
    near: 0.3,
    far: 20000,
    position: new THREE.Vector3(-8, 2.9, 17),
    target: new THREE.Vector3(-2, 4.2, -8),
    minDistance: 6,
    maxDistance: 220,
    maxPolarAngle: Math.PI * 0.497,
    // How much of the passing swell the viewer rides
    heave: 0.45
}
