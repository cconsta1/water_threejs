// ═══════════════════════════════════════════════════════════════
// Planetary rings
//
// Drawn as a flat annulus. Density is banded by radius with a few wide
// division gaps, and the planet casts a real shadow across them, which is
// most of what makes rings read as three-dimensional rather than painted.
// ═══════════════════════════════════════════════════════════════

precision highp float;

uniform float uTime;
uniform float uInnerRadius;
uniform float uOuterRadius;
uniform float uPlanetRadius;
uniform vec3 uRingColor;
uniform vec3 uRingColorAlt;
uniform vec3 uSunDirection;
uniform vec3 uSunColor;
uniform vec3 uFogColor;
uniform float uHazeAmount;
uniform float uOpacity;
uniform vec3 uPlanetCentre;

varying vec3 vWorldPosition;
varying vec3 vObjectPosition;

#include ../includes/simplexNoise3d.glsl

void main()
{
    float radius = length(vObjectPosition.xy);

    // Normalised position across the ring plane
    float t = (radius - uInnerRadius) / (uOuterRadius - uInnerRadius);

    if(t < 0.0 || t > 1.0)
        discard;

    // ── Density banding ──
    // Fine ringlets over a few broad divisions.
    //
    // The ringlet frequencies are far above the pixel rate near the ansae,
    // which aliases into moire. fwidth gives the footprint of this pixel in
    // t, and each band is faded out once its period drops below it — the
    // standard analytic-antialiasing trick, and much cheaper than
    // supersampling the annulus.
    float footprint = fwidth(t);

    float fade210 = 1.0 - smoothstep(0.0, 0.5, footprint * 210.0);
    float fade97  = 1.0 - smoothstep(0.0, 0.5, footprint * 97.0);
    float fade41  = 1.0 - smoothstep(0.0, 0.5, footprint * 41.0);

    float ringlets =
        sin(t * 210.0) * 0.24 * fade210 +
        sin(t * 97.0 + 1.3) * 0.30 * fade97 +
        sin(t * 41.0 + 2.9) * 0.28 * fade41;

    float grain = simplexFbm(vec3(t * 46.0, atan(vObjectPosition.y, vObjectPosition.x) * 0.6, 0.0));
    grain *= 1.0 - smoothstep(0.0, 0.5, footprint * 46.0);

    float density = 0.55 + ringlets * 0.5 + grain * 0.28;

    // Wide division gaps, the Cassini kind
    density *= smoothstep(0.02, 0.07, t);            // inner edge
    density *= 1.0 - smoothstep(0.93, 1.0, t);        // outer edge
    density *= 1.0 - 0.92 * exp(-pow((t - 0.42) / 0.035, 2.0));
    density *= 1.0 - 0.72 * exp(-pow((t - 0.63) / 0.022, 2.0));
    density *= 1.0 - 0.55 * exp(-pow((t - 0.20) / 0.018, 2.0));

    density = clamp(density, 0.0, 1.0);

    if(density < 0.01)
        discard;

    // Icy ringlets are slightly bluer than the dusty ones
    vec3 color = mix(uRingColorAlt, uRingColor, smoothstep(0.3, 0.75, grain * 0.5 + 0.5));

    // ── Planet shadow ──
    // Project this point onto the plane through the planet centre that is
    // perpendicular to the sunlight. Inside the planet's radius there, the
    // point lies in its shadow cylinder.
    //
    // The rings share a parent with the planet, so the planet centre is the
    // ring mesh's own origin rather than anything the model matrix carries.
    vec3 toSun = normalize(uSunDirection);
    vec3 fromPlanet = vWorldPosition - uPlanetCentre;

    float along = dot(fromPlanet, toSun);
    vec3 perpendicular = fromPlanet - toSun * along;
    float perpendicularDistance = length(perpendicular);

    // Only the anti-sunward side is shadowed
    float shadow = 1.0;
    if(along < 0.0)
        shadow = smoothstep(uPlanetRadius * 0.90, uPlanetRadius * 1.16, perpendicularDistance);

    color *= mix(0.14, 1.0, shadow);

    // Light the ring particles; they scatter brightly when near edge-on
    color *= uSunColor * 1.15;

    color = mix(color, uFogColor, uHazeAmount);

    gl_FragColor = vec4(color, density * uOpacity);
}
