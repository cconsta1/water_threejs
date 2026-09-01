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
uniform vec3 uPlanetCentre;
uniform vec3 uRingPlaneNormal;
uniform float uRingInner;
uniform float uRingOuter;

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

    // Everything below is driven from the direction vector rather than a
    // latitude/longitude pair: atan() is discontinuous at +/-PI, and any
    // noise sampled through it tears along that meridian.
    float latitude = objectN.y;

    // ── Banding ──
    // Zonal flow: each band is dragged along longitude at its own rate, so
    // the belts shear past one another instead of sitting as static rings.
    float drift = uTime * 0.010;
    float zonalShear = sin(latitude * 9.0) * drift * 2.4;
    float shearNoise = simplexFbm(vec3(
        objectN.x * 1.4 + zonalShear * 0.3,
        latitude * 3.2,
        objectN.z * 1.4 + drift * 0.4
    )) * 0.14;

    float bandCoord = latitude + shearNoise;

    float bands =
        sin(bandCoord * 13.0) * 0.50 +
        sin(bandCoord * 27.0 + 1.7) * 0.26 +
        sin(bandCoord * 47.0 + 3.1) * 0.13;

    // Turbulence along the belt edges, curled by the zonal flow. Sampled
    // from the direction vector so it is continuous across the +/-PI seam
    // that a raw longitude would tear along.
    vec3 turbulenceCoord = vec3(
        objectN.x * 3.0 + zonalShear * 0.5,
        latitude * 11.0,
        objectN.z * 3.0 + drift * 0.7
    );
    bands += simplexFbm(turbulenceCoord) * 0.62;

    float bandMix = smoothstep(-0.55, 0.55, bands);
    vec3 albedo = mix(uBandDark, uBandLight, bandMix);

    // Fine cirrus streaks pulled out along the flow
    float cirrus = simplexFbm(vec3(
        objectN.x * 7.0 + zonalShear * 0.9,
        latitude * 26.0,
        objectN.z * 7.0 + drift
    ));
    albedo = mix(albedo, uBandLight, smoothstep(0.25, 0.75, cirrus) * 0.30);

    // ── Great storm ──
    // Positioned by direction vector rather than by lat/long. Wrapping a
    // longitude difference with mod() makes the noise coordinate jump at the
    // seam, which tears the storm into rectangular blocks.
    vec3 stormAxis = normalize(vec3(-0.55, -0.28, 0.79));
    float towardStorm = dot(objectN, stormAxis);

    // Squash along the polar axis so the oval is stretched zonally
    vec3 offsetFromStorm = objectN - stormAxis * towardStorm;
    float stormDistance = length(vec3(offsetFromStorm.x, offsetFromStorm.y * 2.4, offsetFromStorm.z));
    stormDistance = stormDistance / 0.40 + max(0.0, -towardStorm) * 4.0;

    float storm = 1.0 - smoothstep(0.55, 1.05, stormDistance);

    if(storm > 0.001)
    {
        // Swirl the interior around the storm's own axis
        vec3 swirlBasis = normalize(cross(stormAxis, vec3(0.0, 1.0, 0.0)));
        float swirlAngle = atan(
            dot(offsetFromStorm, cross(stormAxis, swirlBasis)),
            dot(offsetFromStorm, swirlBasis)
        ) + uTime * 0.06 / max(stormDistance, 0.30);

        float stormSwirl = simplexFbm(vec3(
            cos(swirlAngle) * 2.2,
            sin(swirlAngle) * 2.2,
            stormDistance * 3.2
        ));

        albedo = mix(albedo, uStormColor, clamp(storm * (0.55 + 0.45 * stormSwirl), 0.0, 1.0) * 0.9);
    }

    // ── Polar vortex ──
    // Cold, bright, and slightly greener than the belts
    float polar = smoothstep(0.58, 0.95, abs(latitude));
    float polarTexture = simplexFbm(vec3(
        objectN.x * 3.6, latitude * 14.0, objectN.z * 3.6 + drift * 1.3
    )) * 0.5 + 0.5;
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

    // ── Ring shadow on the planet ──
    // Trace from this point toward the sun and see where it crosses the ring
    // plane; if that crossing lands between the ring radii, it is shaded.
    // This is the detail that makes the rings feel physically present.
    {
        vec3 toSun = normalize(uSunDirection);
        float denominator = dot(uRingPlaneNormal, toSun);

        if(abs(denominator) > 1e-4)
        {
            // vWorldPosition relative to the planet centre
            vec3 local = vWorldPosition - uPlanetCentre;
            float t = -dot(uRingPlaneNormal, local) / denominator;

            if(t > 0.0)
            {
                vec3 hit = local + toSun * t;
                float hitRadius = length(hit);

                if(hitRadius > uRingInner && hitRadius < uRingOuter)
                {
                    float band = (hitRadius - uRingInner) / (uRingOuter - uRingInner);

                    // Match the density profile the ring shader draws
                    float occlusion = 0.62;
                    occlusion *= smoothstep(0.02, 0.07, band);
                    occlusion *= 1.0 - smoothstep(0.93, 1.0, band);
                    occlusion *= 1.0 - 0.92 * exp(-pow((band - 0.42) / 0.035, 2.0));
                    occlusion *= 1.0 - 0.72 * exp(-pow((band - 0.63) / 0.022, 2.0));

                    color *= 1.0 - clamp(occlusion, 0.0, 1.0) * dayNight;
                }
            }
        }
    }

    // ── Aerial perspective ──
    // Additive rather than a mix toward the fog colour: mixing pulls the
    // planet down toward the storm's value, which is precisely what stopped
    // it reading as the brightest thing in the sky.
    color += uFogColor * uHazeAmount;

    gl_FragColor = vec4(color, 1.0);
}
