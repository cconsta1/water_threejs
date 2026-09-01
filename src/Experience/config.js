import * as THREE from 'three'

// ═══════════════════════════════════════════════════════════════
// Simulation configuration
// Every tunable lives here so the classes stay about behaviour.
// Setting: a dead world weathering to nothing. A dense corrosive ocean
// under a permanent storm, with wind-carved stone arches as the only
// things left standing above the waterline.
// ═══════════════════════════════════════════════════════════════

// ─── Gerstner spectrum ────────────────────────────────────────
// [directionX, directionZ, steepness (0-1), wavelength]
// Wavelengths stay >= 16 so the mesh can actually resolve them.
export const waves = [
    // Primary swells — a dense liquid carries long heavy energy
    [ 1.00,  0.15, 0.085, 155.0 ],
    [ 0.80, -0.30, 0.078, 108.0 ],
    [ 0.55,  0.60, 0.062,  78.0 ],

    // Cross swells — the storm drives chop in from several quarters
    [ -0.20,  1.00, 0.100, 52.0 ],
    [  0.70, -0.55, 0.115, 39.0 ],
    [ -0.85,  0.25, 0.105, 30.0 ],

    // Medium chop — wind-driven, steep and unpleasant
    [  0.92,  0.40, 0.140, 25.0 ],
    [  0.35, -0.88, 0.125, 21.0 ],
    [ -0.45,  0.80, 0.110, 18.5 ],

    // Short chop — a viscous liquid damps the smallest scales
    [  0.78,  0.20, 0.100, 17.0 ],
    [  0.20,  0.95, 0.082, 16.5 ],
    [ -0.55, -0.70, 0.070, 16.0 ]
]

// ─── Acid ocean ───────────────────────────────────────────────
export const ocean = {
    size: 4000,
    segments: 512,         // overridden per-display by Utils/Quality
    noiseHeight: 2.0,
    noiseScale: 0.014,
    crestSoftness: 3.0,
    foamThreshold: 0.30,
    rippleStrength: 0.20,
    foamAmount: 1.25,      // heavy corrosive scum, whipped up by the storm
    starIntensity: 0.55,   // the sun is buried behind cloud; little direct glint
    fogDensity: 0.00072,   // dense corrosive haze
    depthFalloff: 2.1,     // opaque, but the troughs still need to go dark
    reflectionStrength: 0.34, // a dense murky liquid is a poor mirror
    fresnelF0: 0.021,
    timeScale: 0.9,
    emissionStrength: 0.16 // faint chemiluminescence in the troughs
}

// ─── Sun & storm ──────────────────────────────────────────────
// The sun never really appears — it is a diffuse smear behind the cloud
// deck. High turbidity does most of the work of burying it.
export const sky = {
    elevation: 17,
    azimuth: 158,
    turbidity: 9.5,        // thick, filthy atmosphere
    rayleigh: 0.9,         // little clean scattering; the sky is not blue
    mieCoefficient: 0.021,
    mieDirectionalG: 0.72,
    tintStrength: 0.90,
    scale: 10000
}

// ─── Palette ──────────────────────────────────────────────────
// A dense corrosive liquid: strongly absorbing, so it is opaque and takes
// its colour from what it scatters back rather than from any depth tone.
export const colors = {
    deep:    new THREE.Color(0.012, 0.030, 0.014), // near-black bile
    shallow: new THREE.Color(0.30,  0.46,  0.055), // sickly yellow-green
    scatter: new THREE.Color(0.40,  0.60,  0.09),  // acid glow through the crests
    emission:new THREE.Color(0.28,  0.52,  0.12),  // faint chemical luminescence
    foam:    new THREE.Color(0.86,  0.90,  0.60),  // dirty yellow scum
    fog:     new THREE.Color(0.30,  0.29,  0.22),  // brown-grey corrosive haze
    sun:     new THREE.Color(0.95,  0.86,  0.62),  // filtered, sickly warm
    skyTint: new THREE.Color(0.30,  0.26,  0.20),  // bruised brown-grey storm
    cloudDark: new THREE.Color(0.055, 0.052, 0.048), // the thick cores
    cloudLight:new THREE.Color(0.44,  0.41,  0.35),  // thin, backlit patches

    // The companion world: a cold rust-and-ochre gas giant
    planetDark:  new THREE.Color(0.13,  0.065, 0.048),
    planetLight: new THREE.Color(0.86,  0.56,  0.32)
}

// ─── Companion planet ─────────────────────────────────────────
// A banded gas giant low over the horizon. Sits just inside the storm
// dome so it reads as far off rather than as scenery in the scene.
export const planet = {
    radius: 1500,
    distance: 8200,
    // The camera looks toward the sun at azimuth 158. Sitting the planet on
    // that same bearing shows its night side, so it is offset far enough to
    // catch the light across its face and still stay comfortably in frame.
    azimuth: 132,
    elevation: 4.2,           // degrees above the horizon — low, so it looms
    tilt: 14,                 // pole tilt, so the bands are not level
    haze: 0.30,               // how far it is pushed back into the storm haze
    ambient: 0.06,            // night side, lit only by scattered light
    terminatorSoftness: 0.34  // a thick atmosphere blurs the day/night edge
}

// ─── Storm ────────────────────────────────────────────────────
export const storm = {
    coverage: 0.42,          // higher = thicker, more oppressive deck
    timeScale: 1.0,
    flashStrength: 2.4,
    flashDecay: 7.5,         // exponential falloff per second
    strikeIntervalMin: 1.4,  // seconds between strikes
    strikeIntervalMax: 7.0
}

// ─── Quality ──────────────────────────────────────────────────
// Large Retina displays ask for far more pixels than the ocean shader can
// fill at 60fps. These bound the frame rather than trusting devicePixelRatio.
export const quality = {
    // Measured on an M4 Pro at 3024x1964: a 5.9 megapixel frame ran at 36fps,
    // so the budget has to be well under that. The ocean fragment shader is
    // the cost centre — several octaves of simplex noise for every pixel.
    // Profiled on an M4 Pro at 3024x1964: the cost is spread across the
    // ocean, storm and bloom passes with no single hotspot to optimise away —
    // the scene is simply noise-heavy per pixel, so the budget is the lever.
    megapixelBudget: 3.0,
    maxPixelRatio: 2,
    minPixelRatio: 0.7,
    oceanSegmentsHigh: 512,
    oceanSegmentsLow: 320
}

// ─── Renderer ─────────────────────────────────────────────────
export const renderer = {
    toneMappingExposure: 0.52,
    clearColor: '#2a2820'
}

// ─── Bloom ────────────────────────────────────────────────────
export const bloom = {
    strength: 0.42,
    radius: 0.70,
    threshold: 0.72   // lets the acid glow bloom, not just the specular
}

// ─── Colour grade ─────────────────────────────────────────────
export const grade = {
    saturation: 1.32,
    contrast: 1.15,
    skyTint: new THREE.Color(0.52, 0.46, 0.36),
    skyTintStrength: 0.30,
    vignette: 0.55
}

// ─── Camera ───────────────────────────────────────────────────
export const camera = {
    fov: 58,
    near: 1,
    far: 20000,
    // Low and close to the surface, so the arches loom and the storm
    // ceiling presses down from above.
    position: new THREE.Vector3(-92, 26, 132),
    target: new THREE.Vector3(0, 46, 0),
    minDistance: 20,
    maxDistance: 600,
    maxPolarAngle: Math.PI * 0.495
}
