import * as THREE from 'three'

// ═══════════════════════════════════════════════════════════════
// Simulation configuration
// Every tunable lives here so the classes stay about behaviour.
// Tuned for Cyprus: a high white sun, a clean Aegean-blue sky and
// that turquoise-over-sapphire water you get off Cape Greco.
// ═══════════════════════════════════════════════════════════════

// ─── Gerstner spectrum ────────────────────────────────────────
// [directionX, directionZ, steepness (0-1), wavelength]
// Wavelengths stay >= 16 so the mesh can actually resolve them.
export const waves = [
    // Primary swells — dominant energy, long period
    [ 1.00,  0.15, 0.10, 140.0 ],
    [ 0.80, -0.30, 0.09,  95.0 ],
    [ 0.55,  0.60, 0.07,  70.0 ],

    // Cross swells — directional chaos
    [ -0.20,  1.00, 0.11, 48.0 ],
    [  0.70, -0.55, 0.13, 36.0 ],
    [ -0.85,  0.25, 0.12, 28.0 ],

    // Medium chop — steeper, for dramatic peaks
    [  0.92,  0.40, 0.16, 24.0 ],
    [  0.35, -0.88, 0.14, 20.0 ],
    [ -0.45,  0.80, 0.12, 18.0 ],

    // Short chop — aggressive but mesh-safe
    [  0.78,  0.20, 0.14, 17.0 ],
    [  0.20,  0.95, 0.11, 16.5 ],
    [ -0.55, -0.70, 0.10, 16.0 ]
]

// ─── Ocean surface ────────────────────────────────────────────
export const ocean = {
    size: 4000,
    segments: 512,
    noiseHeight: 2.2,      // amplitude of the FBM turbulence
    noiseScale: 0.015,     // frequency of that turbulence
    crestSoftness: 3.5,    // tanh compression: higher = pointier crests
    foamThreshold: 0.25,   // fraction of max height where whitecaps begin
    rippleStrength: 0.18,  // normal perturbation from the micro-ripples
    foamAmount: 0.75,
    sunIntensity: 0.85,
    fogDensity: 0.00075,      // far water dissolves into haze so it meets the sky cleanly
    depthFalloff: 2.6,        // higher = the deep blue dominates, turquoise only underfoot
    reflectionStrength: 0.62  // holds the sky back so it tints rather than bleaches
}

// ─── Sun & sky ────────────────────────────────────────────────
// High elevation and low turbidity give the hard, clear Cypriot midday light.
export const sky = {
    elevation: 28,         // degrees above the horizon — high, bright, still casts a sun track
    azimuth: 172,          // degrees of rotation
    turbidity: 1.8,        // low haze — dry Mediterranean air
    rayleigh: 3.0,         // deepens the zenith toward that saturated Aegean blue
    mieCoefficient: 0.004,
    mieDirectionalG: 0.86,
    tintStrength: 0.85,    // how far the pale physical sky is pushed toward skyTint
    scale: 10000
}

// ─── Palette ──────────────────────────────────────────────────
export const colors = {
    deep:    new THREE.Color(0.002, 0.045, 0.16),  // sapphire depths
    shallow: new THREE.Color(0.03,  0.40,  0.58),  // Cyprus turquoise
    scatter: new THREE.Color(0.04,  0.42,  0.52),  // subsurface glow
    foam:    new THREE.Color(0.94,  0.98,  1.00),
    fog:     new THREE.Color(0.52,  0.72,  0.90),  // matches the graded sky at the horizon
    sun:     new THREE.Color(1.00,  0.97,  0.88),
    skyTint: new THREE.Color(0.18,  0.52,  1.00)   // the Cyprus blue, applied at the sky source
}

// ─── Renderer ─────────────────────────────────────────────────
export const renderer = {
    toneMappingExposure: 0.34,
    clearColor: '#3d9fd6'
}

// ─── Bloom ────────────────────────────────────────────────────
export const bloom = {
    strength: 0.32,
    radius: 0.55,
    threshold: 0.88
}

// ─── Colour grade ─────────────────────────────────────────────
// The physical sky model renders pale; this is what actually delivers
// the saturated Cypriot blue.
export const grade = {
    saturation: 1.40,
    contrast: 1.08,
    // The sky itself is already tinted at its source (see Sky.setTint), which
    // also colours its reflection in the water. This only nudges the dome further.
    skyTint: new THREE.Color(0.55, 0.78, 1.00),
    skyTintStrength: 0.20,
    vignette: 0.30
}

// ─── Camera ───────────────────────────────────────────────────
export const camera = {
    fov: 55,
    near: 1,
    far: 20000,
    // Sat low and aimed slightly up, so the frame catches the deep sky
    // overhead rather than only the pale band right above the horizon.
    position: new THREE.Vector3(-70, 18, 105),
    target: new THREE.Vector3(0, 34, 0),
    minDistance: 20,
    maxDistance: 500,
    maxPolarAngle: Math.PI * 0.495
}
