// ═══════════════════════════════════════════════════════════════
// Eroded stone — stratified, wind-carved rock
//
// The strata come from banding the object-space height and warping the
// bands with noise, so they undulate the way real sedimentary layers do
// rather than reading as clean rings.
// ═══════════════════════════════════════════════════════════════

precision highp float;

uniform float uTime;
uniform vec3 uRockColor;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform vec3 uSunDirection;
uniform vec3 uSunColor;
uniform vec3 uCloudLight;
uniform float uFlash;
uniform vec3 uFlashPosition;
uniform vec3 uAcidColor;
uniform float uWaterLine;

varying vec3 vWorldPosition;
varying vec3 vWorldNormal;
varying vec3 vObjectPosition;

#include ../includes/simplexNoise3d.glsl

void main()
{
    vec3 N = normalize(vWorldNormal);

    // ── Strata ──
    // Band on height, then warp the bands so they are not perfect rings
    float warp = simplexFbm(vWorldPosition * 0.030) * 6.5;

    // Two band frequencies: broad beds with finer laminations inside them,
    // which is what makes sedimentary rock read as layered at any distance.
    float coarse = sin((vWorldPosition.y + warp) * 0.30);
    float fineBands = sin((vWorldPosition.y + warp * 1.4) * 1.15);
    float bands = coarse + fineBands * 0.45;
    float strata = smoothstep(-0.55, 0.55, bands);

    // Coarse rock grain over the top
    float grain = simplexFbm(vWorldPosition * 0.16) * 0.5 + 0.5;
    float fine = simplexFbm(vWorldPosition * 0.75) * 0.5 + 0.5;

    vec3 albedo = uRockColor;
    albedo *= mix(0.55, 1.42, strata);
    albedo *= mix(0.74, 1.24, grain);
    albedo *= mix(0.88, 1.12, fine);

    // Warmer in the exposed beds, cooler in the shadowed recesses
    albedo *= mix(vec3(0.88, 0.92, 1.0), vec3(1.12, 1.03, 0.88), strata);

    // ── Chemical staining at the waterline ──
    // The acid eats into the stone where it is repeatedly wetted, leaving a
    // bright corroded band just above the surface.
    float aboveWater = vWorldPosition.y - uWaterLine;
    float stain = 1.0 - smoothstep(0.0, 26.0, abs(aboveWater - 5.0));
    stain *= 0.55 + 0.45 * simplexFbm(vWorldPosition * 0.09);
    albedo = mix(albedo, uAcidColor * 0.75, clamp(stain, 0.0, 1.0) * 0.55);

    // ── Lighting ──
    // Overcast: the dominant term is a broad sky ambient from above, not
    // a directional key. That flat shadowless light is what sells overcast.
    float skyAmount = N.y * 0.5 + 0.5;
    vec3 ambient = uCloudLight * skyAmount * 1.45;

    // Weak diffuse from the buried sun
    float diffuse = max(dot(N, normalize(uSunDirection)), 0.0);
    vec3 direct = uSunColor * diffuse * 0.20;

    // Bounce from the glowing acid below
    float bounce = max(-N.y, 0.0);
    vec3 upLight = uAcidColor * bounce * 0.28;

    // Lightning rim
    float flashDot = max(dot(N, normalize(uFlashPosition)), 0.0);
    vec3 flashLight = vec3(0.62, 0.70, 0.95) * uFlash * flashDot * 0.55;

    vec3 color = albedo * (ambient + direct + upLight) + flashLight * albedo;

    // ── Distance haze ──
    float dist = length(vWorldPosition - cameraPosition);
    float fogFactor = 1.0 - exp(-dist * uFogDensity);
    color = mix(color, uFogColor, fogFactor);

    gl_FragColor = vec4(color, 1.0);
}
