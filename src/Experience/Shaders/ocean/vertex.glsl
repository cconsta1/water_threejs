// ═══════════════════════════════════════════════════════════════
// Ocean — vertex shader
// Sums the Gerstner spectrum on a graded grid. Each wave fades out where
// the local cells are too coarse to resolve it: unresolved waves alias
// into crawling sparkle at distance, and the normal maps in the
// fragment shader carry that detail better anyway.
// ═══════════════════════════════════════════════════════════════

#define WAVE_COUNT 10

uniform float uTime;
uniform vec4 uWaves[WAVE_COUNT];
uniform float uCellSize;
uniform float uCellGrowth;

varying vec3 vWorldPosition;
varying vec3 vWorldNormal;
varying float vHeight;

#include ../includes/gerstnerWave.glsl

void main()
{
    // The grid grows geometrically from the centre, so a vertex's cell
    // size is a linear function of its distance along each axis
    float span = max(abs(position.x), abs(position.z));
    float cell = uCellSize + (uCellGrowth - 1.0) * span;

    vec3 tangent = vec3(1.0, 0.0, 0.0);
    vec3 binormal = vec3(0.0, 0.0, 1.0);
    vec3 displacement = vec3(0.0);

    for(int i = 0; i < WAVE_COUNT; i++)
    {
        vec4 wave = uWaves[i];

        // Needs roughly four cells per wavelength to hold its shape
        float resolve = 1.0 - smoothstep(wave.w * 0.16, wave.w * 0.30, cell);
        wave.z *= resolve;

        displacement += gerstnerWave(wave, position, tangent, binormal);
    }

    vec3 displacedPosition = position + displacement;
    vec3 objectNormal = normalize(cross(binormal, tangent));

    vWorldPosition = (modelMatrix * vec4(displacedPosition, 1.0)).xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * objectNormal);
    vHeight = displacement.y;

    gl_Position = projectionMatrix * viewMatrix * vec4(vWorldPosition, 1.0);
}
