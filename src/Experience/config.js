import * as THREE from 'three'

// ═══════════════════════════════════════════════════════════════
// Simulation configuration
// Every tunable lives here so the classes stay about behaviour.
// Setting: a clear late-morning on the Cyprus coast. Deep blue sky with
// fair-weather cumulus, and gin-clear water over white sand — turquoise
// in the shallows, darkening to navy over the shelf.
//
// Colours are linear (the renderer converts to sRGB at the very end).
// Tone mapping is Khronos Neutral, which leaves anything under ~0.8
// untouched, so these values are close to what ends up on screen.
// ═══════════════════════════════════════════════════════════════

// ─── Gerstner spectrum ────────────────────────────────────────
// [directionX, directionZ, steepness (0-1), wavelength in metres]
// A calm Mediterranean day: a long low swell and light wind chop.
// Anything shorter than a few metres is left to the ripple normal maps;
// the mesh fades each wave out where its cells get too coarse for it.
export const waves = [
    // Swell, rolling in from the west
    [  1.00,  0.20, 0.050, 64.0 ],
    [  0.85, -0.35, 0.045, 41.0 ],

    // Wind chop
    [  0.70,  0.55, 0.060, 27.0 ],
    [  0.95, -0.10, 0.065, 17.5 ],
    [ -0.20,  1.00, 0.055, 13.0 ],
    [  0.55, -0.80, 0.070, 10.5 ],

    // Short chop
    [  0.88,  0.35, 0.075,  7.8 ],
    [ -0.60,  0.75, 0.065,  6.1 ],
    [  0.30, -0.95, 0.070,  4.9 ],
    [  0.98,  0.05, 0.060,  3.7 ]
]

// ─── Sea ──────────────────────────────────────────────────────
export const ocean = {
    // Graded grid: cells start this small at the centre and grow
    // geometrically outward, so the detail sits where the camera looks.
    extent: 7000,
    cellSize: 0.32,          // overridden per-display by Utils/Quality
    cellGrowth: 1.042,

    timeScale: 1.0,
    rippleStrength: 1.0,     // detail normal maps
    fresnelF0: 0.02,         // water, at normal incidence
    sunSpecular: 1.0,
    scatterStrength: 0.55,   // light through the thin wave crests
    fogDensity: 0.00010,

    // The shelf: shallow sand near the camera, falling away to deep water.
    // Depth in metres = depthMin + distance * depthSlope (+ noise).
    depthMin: 1.6,
    depthSlope: 0.11,
    causticStrength: 1.0,
    seagrass: 0.55           // Posidonia meadows on the sand
}

// ─── Sun ──────────────────────────────────────────────────────
// High and a little to the right of the default view, so the water is
// front-lit (that is what makes the shallows glow turquoise) while the
// glitter still reaches into frame from the side.
export const sun = {
    elevation: 48,
    azimuth: 152,
    intensity: 1.35
}

// ─── Clouds ───────────────────────────────────────────────────
export const clouds = {
    coverage: 0.40,          // 0 = clear, 1 = overcast
    softness: 0.24,
    scale: 0.75,             // larger = smaller clouds
    speed: 0.0035,
    cirrus: 0.45
}

// ─── Palette ──────────────────────────────────────────────────
export const colors = {
    // Sky — deep at the zenith, clear mid-blue, pale and hazy at the rim
    zenith:   new THREE.Color(0.012, 0.075, 0.34),
    sky:      new THREE.Color(0.055, 0.25,  0.66),
    horizon:  new THREE.Color(0.42,  0.60,  0.80),
    sunGlow:  new THREE.Color(1.00,  0.92,  0.80),
    sun:      new THREE.Color(1.00,  0.96,  0.90),

    cloudLit:    new THREE.Color(1.05, 1.03, 1.00),
    cloudShadow: new THREE.Color(0.44, 0.52, 0.64),

    // Water optics. Absorption is per metre: red goes first, which is
    // why white sand reads turquoise through a few metres of water.
    absorption: new THREE.Color(0.36, 0.055, 0.032),
    deep:       new THREE.Color(0.003, 0.034, 0.105), // what infinitely deep water scatters back
    scatter:    new THREE.Color(0.04,  0.42,  0.40),  // turquoise glow through the crests
    sand:       new THREE.Color(0.80,  0.72,  0.56),
    seagrass:   new THREE.Color(0.035, 0.055, 0.030)
}

// ─── Quality ──────────────────────────────────────────────────
// The frame starts inside a megapixel budget, then Quality adapts the
// pixel ratio at runtime to hold the target frame rate.
export const quality = {
    megapixelBudget: 4.2,    // starting point before measurements come in
    maxPixelRatio: 2,
    minPixelRatio: 0.6,
    targetFps: 55,           // step resolution down below this
    upgradeFps: 58,          // and back up when comfortably above it
    cellSizeLow: 0.45        // coarser mesh for small / weak devices
}

// ─── Renderer ─────────────────────────────────────────────────
export const renderer = {
    toneMappingExposure: 1.0,
    clearColor: '#6b98c7'
}

// ─── Camera ───────────────────────────────────────────────────
export const camera = {
    fov: 55,
    near: 0.5,
    far: 20000,
    // Just above the water, looking out to sea
    position: new THREE.Vector3(-2.5, 4.4, 19.5),
    target: new THREE.Vector3(0, 2.6, 0),
    minDistance: 4,
    maxDistance: 260,
    maxPolarAngle: Math.PI * 0.488
}
