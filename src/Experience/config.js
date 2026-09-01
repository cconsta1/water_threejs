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
    emissionStrength: 0.16, // faint chemiluminescence in the troughs
    planetLightStrength: 0.52 // cold sheen the companion casts on the sea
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
    fog:     new THREE.Color(0.21,  0.205, 0.155), // brown-grey corrosive haze
    sun:     new THREE.Color(0.95,  0.86,  0.62),  // filtered, sickly warm
    skyTint: new THREE.Color(0.30,  0.26,  0.20),  // bruised brown-grey storm
    cloudDark: new THREE.Color(0.030, 0.029, 0.026), // the thick cores
    cloudLight:new THREE.Color(0.185, 0.175, 0.145), // thin, backlit patches

    // The companion world: a cold ice giant, chosen against the scene's
    // green and brown rather than with it
    planetDark:       new THREE.Color(0.20,  0.46,  0.66),
    planetLight:      new THREE.Color(0.88,  0.97,  1.00),
    planetPole:       new THREE.Color(0.62,  0.90,  0.95),
    planetStorm:      new THREE.Color(0.95,  0.97,  1.00),
    planetAtmosphere: new THREE.Color(0.38,  0.72,  1.00),
    ringBright:       new THREE.Color(0.86,  0.93,  1.00),
    ringDusty:        new THREE.Color(0.52,  0.60,  0.72)
}

// ─── Companion planet ─────────────────────────────────────────
// A ringed ice giant, high in the sky. Deliberately cold and bright: the
// rest of the scene is green and brown, so cyan-white is the one thing
// in frame that can read as clean and distant.
export const planet = {
    radius: 1080,
    distance: 8200,
    // The camera looks toward the sun at azimuth 158. Offsetting from that
    // bearing puts the terminator across the face; sitting it on the same
    // bearing would show only the night side.
    azimuth: 128,
    elevation: 14.5,          // degrees above the horizon — clear of the sea, clear of the frame edge
    tilt: 17,                 // pole tilt, so the bands are not level
    haze: 0.055,              // how far it is pushed back into the storm haze
    ambient: 0.30,            // night side, lit only by scattered light
    terminatorSoftness: 0.17, // a thick atmosphere blurs the day/night edge
    // ACES tone mapping compresses hard above 1.0, so pushing this much
    // further stops making a difference — the band albedo is the real lever.
    brightness: 3.4,

    ringInner: 1.42,          // multiples of the planet radius
    ringOuter: 2.55,
    // Tilted enough that the ellipse opens up AND the sun crosses the ring
    // plane at a real angle: near-coplanar sun means the ring shadow misses
    // the planet entirely, which is physically right but visually wasted.
    // Swept numerically: at this tilt the sun crosses the ring plane steeply
    // enough to lay a real shadow band across roughly a third of the lit
    // face, while the ellipse stays elegant rather than a wide open disc.
    ringTilt: 35,
    ringOpacity: 0.96,
    ringBrightness: 2.2,      // rings have to hold up against a bright planet

    // Offsets in multiples of the planet radius. Two is enough to give the
    // planet a sense of scale without turning into clutter.
    moons: [
        { x:  2.95, y:  0.62, z: -0.4, size: 0.052 },
        { x: -2.35, y: -0.30, z:  0.5, size: 0.034 }
    ]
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
