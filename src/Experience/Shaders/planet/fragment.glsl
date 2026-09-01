// ═══════════════════════════════════════════════════════════════
// Companion planet — a banded ice giant
//
// The scene it hangs in is almost entirely green and brown, so the planet
// is deliberately cold and bright: cyan-white against acid green is a
// complementary pair, and it is the only thing in frame that reads as
// clean. Warm ochre bands, the obvious "gas giant" choice, disappear
// into the storm instead.
// ═══════════════════════════════════════════════════════════════

precision highp float;

uniform float uTime;
uniform vec3 uBandDark;
uniform vec3 uBandLight;
uniform vec3 uPoleColor;
uniform vec3 uStormColor;
uniform vec3 uSunDirection;
uniform vec3 uSunColor;
uniform vec3 uAtmosphereColor;
uniform vec3 uFogColor;
uniform float uHazeAmount;
uniform float uTerminatorSoftness;
uniform float uAmbient;
uniform float uBrightness;

varying vec3 vObjectNormal;
varying vec3 vWorldPosition;
varying vec3 vWorldNormal;

#include ../includes/simplexNoise3d.glsl

void main()
{
    // Bands are defined in object space so they stay fixed to the body,
    // while lighting uses the world normal.
    vec3 objectN = normalize(vObjectNormal);
    vec3 N = normalize(vWorldNormal);

    float latitude = objectN.y;
    float longitude = atan(objectN.z, objectN.x);

    // ── Banding ──
    // Zonal flow: each band is dragged along longitude at its own rate, so
    // the belts shear past one another instead of sitting as static rings.
    float drift = uTime * 0.010;
    float zonalShear = sin(latitude * 9.0) * drift * 2.4;
    float shearNoise = simplexFbm(vec3(
        longitude * 0.85 + zonalShear,
        latitude * 3.2,
        drift * 0.4
    )) * 0.14;

    float bandCoord = latitude + shearNoise;

    float bands =
        sin(bandCoord * 13.0) * 0.50 +
        sin(bandCoord * 27.0 + 1.7) * 0.26 +
        sin(bandCoord * 47.0 + 3.1) * 0.13;

    // Turbulence along the belt edges, curled by the zonal flow
    bands += simplexFbm(vec3(
        longitude * 1.9 + zonalShear * 1.6,
        latitude * 11.0,
        drift * 0.7
    )) * 0.62;

    float bandMix = smoothstep(-0.55, 0.55, bands);
    vec3 albedo = mix(uBandDark, uBandLight, bandMix);

    // Fine cirrus streaks pulled out along the flow
    float cirrus = simplexFbm(vec3(
        longitude * 4.5 + zonalShear * 3.0,
        latitude * 26.0,
        drift
    ));
    albedo = mix(albedo, uBandLight, smoothstep(0.25, 0.75, cirrus) * 0.30);

    // ── Great storm ──
    // An oval vortex in the southern hemisphere, stretched along longitude
    // the way a real anticyclone is
    vec2 stormCentre = vec2(-1.15, -0.30);
    vec2 stormDelta = vec2(longitude - stormCentre.x, (latitude - stormCentre.y) * 2.6);

    // Wrap longitude so the storm does not tear at the +/-PI seam
    stormDelta.x = mod(stormDelta.x + 3.14159265, 6.2831853) - 3.14159265;

    float stormDistance = length(stormDelta / vec2(0.62, 0.62));

    // Swirl the storm's interior
    float stormAngle = atan(stormDelta.y, stormDelta.x) + uTime * 0.05 / max(stormDistance, 0.25);
    float stormSwirl = simplexFbm(vec3(cos(stormAngle) * 2.0, sin(stormAngle) * 2.0, stormDistance * 3.0));

    float storm = (1.0 - smoothstep(0.55, 1.0, stormDistance)) * (0.6 + 0.4 * stormSwirl);
    albedo = mix(albedo, uStormColor, clamp(storm, 0.0, 1.0) * 0.85);

    // ── Polar vortex ──
    // Cold, bright, and slightly greener than the belts
    float polar = smoothstep(0.58, 0.95, abs(latitude));
    float polarTexture = simplexFbm(vec3(longitude * 2.2, latitude * 14.0, drift * 1.3)) * 0.5 + 0.5;
    albedo = mix(albedo, uPoleColor * (0.75 + 0.45 * polarTexture), polar * 0.80);

    // Slightly brighter equatorial zone, which reads as rotation
    float equator = 1.0 - smoothstep(0.0, 0.75, abs(latitude));
    albedo *= mix(0.92, 1.10, equator);

    // ── Lighting ──
    // The terminator is deliberately soft: a thick atmosphere scatters light
    // well around the limb, and a hard edge would read as a billiard ball.
    float lambert = dot(N, normalize(uSunDirection));
    float dayNight = smoothstep(-uTerminatorSoftness, uTerminatorSoftness, lambert);

    vec3 lit = albedo * uSunColor * uBrightness;
    vec3 shadowed = albedo * uAmbient;
    vec3 color = mix(shadowed, lit, dayNight);

    // ── Limb darkening ──
    // Measured against the actual view direction — an object-space axis
    // darkens a fixed hemisphere regardless of where the camera is.
    vec3 viewDir = normalize(cameraPosition - vWorldPosition);
    float facing = max(dot(N, viewDir), 0.0);
    color *= mix(0.62, 1.0, pow(facing, 0.45));

    // ── Atmospheric limb ──
    // A bright halo of forward-scattered light around the sunward edge, and
    // a fainter one all the way round. This is what makes a sphere read as a
    // world with air rather than a painted ball.
    float rim = pow(1.0 - facing, 2.6);
    color += uAtmosphereColor * rim * (0.35 + 0.85 * smoothstep(-0.5, 0.6, lambert));

    // ── Aerial perspective ──
    // Additive rather than a mix toward the fog colour: mixing pulls the
    // planet down toward the storm's value, which is precisely what stopped
    // it reading as the brightest thing in the sky.
    color += uFogColor * uHazeAmount;

    gl_FragColor = vec4(color, 1.0);
}
