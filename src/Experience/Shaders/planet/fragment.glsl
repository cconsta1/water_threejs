// ═══════════════════════════════════════════════════════════════
// Companion planet — a banded gas giant low on the horizon
//
// Lit by the same buried sun as the sea, so the terminator falls on the
// same side as the specular track. The bands are latitude noise sheared
// by longitude, which is what gives them their drawn-out turbulent look.
// ═══════════════════════════════════════════════════════════════

precision highp float;

uniform float uTime;
uniform vec3 uBandDark;
uniform vec3 uBandLight;
uniform vec3 uSunDirection;
uniform vec3 uSunColor;
uniform vec3 uFogColor;
uniform float uHazeAmount;
uniform float uTerminatorSoftness;
uniform float uAmbient;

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

    // Shear the bands along longitude so they stretch and curl rather than
    // sitting as clean horizontal rings
    float shear = simplexFbm(vec3(longitude * 0.9, latitude * 3.4, uTime * 0.006)) * 0.16;

    float bandCoord = latitude + shear;

    // Several band frequencies stacked, the way a real gas giant has broad
    // belts with finer zones inside them
    float bands =
        sin(bandCoord * 11.0) * 0.50 +
        sin(bandCoord * 23.0 + 1.7) * 0.28 +
        sin(bandCoord * 41.0 + 3.1) * 0.14;

    // Turbulence, so the belt edges are ragged
    bands += simplexFbm(vec3(longitude * 1.6, latitude * 9.0, uTime * 0.010)) * 0.55;

    float bandMix = smoothstep(-0.5, 0.5, bands);
    vec3 albedo = mix(uBandDark, uBandLight, bandMix);

    // A brighter equatorial zone and darker poles, which reads as rotation
    float equator = 1.0 - smoothstep(0.0, 0.85, abs(latitude));
    albedo = mix(albedo * 0.82, albedo * 1.12, equator);

    // ── Lighting ──
    // The terminator is deliberately soft: a thick atmosphere scatters light
    // well around the limb, and a hard edge would read as a billiard ball.
    float lambert = dot(N, normalize(uSunDirection));
    float dayNight = smoothstep(-uTerminatorSoftness, uTerminatorSoftness, lambert);

    vec3 lit = albedo * uSunColor * dayNight;
    vec3 shadowed = albedo * uAmbient;
    vec3 color = mix(shadowed, lit, dayNight);

    // ── Limb darkening ──
    // The disc dims toward its edge, where the line of sight passes through
    // more atmosphere. This has to be measured against the actual view
    // direction — an object-space axis darkens a fixed hemisphere instead,
    // regardless of where the camera is.
    vec3 viewDir = normalize(cameraPosition - vWorldPosition);
    float facing = max(dot(N, viewDir), 0.0);
    float limb = pow(facing, 0.40);
    color *= mix(0.42, 1.0, limb);

    // A thin bright rim where the atmosphere catches the light edge-on
    float rim = pow(1.0 - facing, 3.0) * smoothstep(-0.25, 0.5, lambert);
    color += uSunColor * rim * 0.30;

    // ── Atmospheric haze into the storm ──
    // The planet sits behind the same filthy air as everything else, so it
    // has to be pushed back toward the horizon colour or it floats in front.
    color = mix(color, uFogColor, uHazeAmount);

    gl_FragColor = vec4(color, 1.0);
}
