// ═══════════════════════════════════════════════════════════════
// Storm ceiling — a churning overcast deck
//
// Drawn on the inside of a large dome. Domain-warped FBM gives the
// billowing structure; a second, slower field drives the lightning so
// flashes light the cloud from within rather than flatly tinting it.
// ═══════════════════════════════════════════════════════════════

precision highp float;

uniform float uTime;
uniform vec3 uCloudDark;
uniform vec3 uCloudLight;
uniform vec3 uHorizonColor;
uniform vec3 uSunDirection;
uniform vec3 uSunColor;
uniform float uCoverage;
uniform float uFlash;
uniform vec3 uFlashPosition;

varying vec3 vWorldPosition;
varying vec2 vUv;

#include ../includes/simplexNoise3d.glsl

void main()
{
    vec3 dir = normalize(vWorldPosition);

    // Project onto the dome so the cloud detail compresses toward the
    // horizon the way a real overcast layer does
    float height = max(dir.y, 0.015);
    vec2 planar = dir.xz / height;

    // ── Cloud density ──
    // A light domain warp only: pushed harder it stops reading as vapour and
    // starts looking like marbled oil, which was the first thing this got wrong.
    vec2 drift = vec2(uTime * 0.008, uTime * 0.005);
    vec3 warpCoord = vec3(planar * 0.16 + drift, uTime * 0.010);
    vec2 warp = vec2(
        simplexFbm(warpCoord),
        simplexFbm(warpCoord + vec3(5.2, 1.3, 2.8))
    ) * 0.22;

    // Several octaves at rising frequency, each dragged at a slightly
    // different rate, so the deck shears against itself like real weather
    vec3 c1 = vec3(planar * 0.30 + warp + drift, uTime * 0.013);
    vec3 c2 = vec3(planar * 0.72 + warp * 1.3 + drift * 1.8, uTime * 0.021);
    vec3 c3 = vec3(planar * 1.65 + warp * 1.6 + drift * 2.9, uTime * 0.034);
    vec3 c4 = vec3(planar * 3.40 + warp * 2.0 + drift * 4.4, uTime * 0.050);

    float density =
        simplexFbm(c1) * 0.52 +
        simplexFbm(c2) * 0.26 +
        simplexFbm(c3) * 0.14 +
        simplexFbm(c4) * 0.08;

    density = smoothstep(0.34 - uCoverage * 0.30, 0.86 - uCoverage * 0.30, density + 0.5);

    // ── Shade the deck: bright where thin, near-black in the thick cores ──
    vec3 cloud = mix(uCloudDark, uCloudLight, density);

    // A weak, diffuse sun smear — never a disc, it is always behind cloud.
    // Kept tight and dim on purpose: a broad exponent here spreads a bright
    // wash across most of the sky, which drowns anything else in it.
    float sunAmount = pow(max(dot(dir, normalize(uSunDirection)), 0.0), 22.0);
    cloud += uSunColor * sunAmount * 0.16 * (0.35 + density * 0.65);

    // ── Lightning ──
    // Lights the cloud from inside: brightest near the strike, and only
    // where there is enough density to catch it.
    float toFlash = distance(dir, normalize(uFlashPosition));
    float flashFalloff = exp(-toFlash * 2.6);
    cloud += vec3(0.62, 0.70, 0.95) * uFlash * flashFalloff * (0.25 + density * 1.4);

    // ── Fade into the horizon haze, so the dome never shows its edge ──
    // A wide, eased blend: a narrow one leaves a visible grey band exactly
    // where the eye is most sensitive to it.
    float horizonBlend = smoothstep(-0.02, 0.44, dir.y);
    horizonBlend = horizonBlend * horizonBlend * (3.0 - 2.0 * horizonBlend);
    vec3 color = mix(uHorizonColor, cloud, horizonBlend);

    gl_FragColor = vec4(color, 1.0);
}
