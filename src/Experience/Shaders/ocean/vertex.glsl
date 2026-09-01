// ═══════════════════════════════════════════════════════════════
// Ocean — vertex shader
// Sums Gerstner waves, then adds FBM turbulence to break periodicity.
// ═══════════════════════════════════════════════════════════════

precision highp float;

#define WAVE_COUNT 12

uniform float uTime;
uniform vec4 uWaves[WAVE_COUNT];
uniform float uNoiseHeight;
uniform float uNoiseScale;
uniform float uCrestSoftness;
uniform float uFoamThreshold;

varying vec3 vWorldPosition;
varying vec3 vWorldNormal;
varying float vHeight;
varying float vFoamFactor;
varying vec2 vUv;

#include ../includes/gerstnerWave.glsl
#include ../includes/valueNoise3d.glsl

void main()
{
    vUv = uv;

    vec3 tangent = vec3(1.0, 0.0, 0.0);
    vec3 binormal = vec3(0.0, 0.0, 1.0);
    vec3 displacement = vec3(0.0);

    // ── Sum the Gerstner spectrum ──
    for(int i = 0; i < WAVE_COUNT; i++)
    {
        displacement += gerstnerWave(uWaves[i], position, tangent, binormal);
    }

    // ── Vertical turbulence: keeps the swell from looking tiled ──
    vec3 heightCoord = position * uNoiseScale + vec3(uTime * 0.35, 0.0, uTime * 0.22);
    displacement.y += (valueFbm(heightCoord) - 0.5) * 2.0 * uNoiseHeight;

    // ── Horizontal drift: organic undulation across the surface ──
    vec3 driftCoord = position * (uNoiseScale * 0.65) + vec3(-uTime * 0.12, 0.0, uTime * 0.08);
    displacement.x += (valueFbm(driftCoord) - 0.5) * 0.9;
    displacement.z += (valueFbm(driftCoord + vec3(4.7, 1.3, 6.1)) - 0.5) * 0.9;

    // ── Crest softening: tanh compression rounds off the sharp peaks ──
    displacement.y = tanh(displacement.y / uCrestSoftness) * uCrestSoftness;

    vec3 displacedPosition = position + displacement;
    vec3 objectNormal = normalize(cross(binormal, tangent));

    vWorldPosition = (modelMatrix * vec4(displacedPosition, 1.0)).xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * objectNormal);
    vHeight = displacement.y;

    // Whitecaps live on the upper part of the wave height range
    vFoamFactor = smoothstep(uFoamThreshold * uNoiseHeight, uNoiseHeight, displacement.y);

    gl_Position = projectionMatrix * modelViewMatrix * vec4(displacedPosition, 1.0);
}
