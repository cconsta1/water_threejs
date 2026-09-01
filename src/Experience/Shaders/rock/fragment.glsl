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

// Cheap gradient of the fbm field, for bump mapping the rock surface
vec3 fbmGradient(vec3 p, float epsilon)
{
    float base = simplexFbm(p);
    return vec3(
        simplexFbm(p + vec3(epsilon, 0.0, 0.0)) - base,
        simplexFbm(p + vec3(0.0, epsilon, 0.0)) - base,
        simplexFbm(p + vec3(0.0, 0.0, epsilon)) - base
    ) / epsilon;
}

void main()
{
    vec3 N = normalize(vWorldNormal);

    // ── Surface relief ──
    // Marching cubes gives a smooth watertight hull, which reads as clay
    // without this. Perturbing the normal adds crag and pitting at no cost
    // to the silhouette or the triangle count.
    float viewDistance = length(vWorldPosition - cameraPosition);

    vec3 cragGradient = fbmGradient(vWorldPosition * 0.055, 0.6);
    N = normalize(N - (cragGradient - dot(cragGradient, N) * N) * 0.55);

    // The fine pitting is invisible past a few hundred units, and it is four
    // extra noise evaluations per pixel, so skip it once it stops mattering.
    if(viewDistance < 420.0)
    {
        vec3 pitGradient = fbmGradient(vWorldPosition * 0.24, 0.35);
        float pitFade = 1.0 - smoothstep(180.0, 420.0, viewDistance);
        N = normalize(N - (pitGradient - dot(pitGradient, N) * N) * 0.16 * pitFade);
    }

    // ── Strata ──
    // Banded on object-space height, not world height: banding in world space
    // makes the layers wrap around a bulging form like stripes rather than
    // reading as horizontal beds cut through it.
    float warp = simplexFbm(vObjectPosition * 0.045) * 3.0;

    float coarse = sin((vObjectPosition.y + warp) * 0.135);
    float fineBands = sin((vObjectPosition.y + warp * 1.5) * 0.46);
    float bands = coarse + fineBands * 0.30;

    // Vary bed thickness and let them fade in and out, so the rock does not
    // read as evenly ruled stripes
    float bedVariation = simplexFbm(vObjectPosition * 0.02 + 11.3);
    bands *= 0.55 + 0.75 * (bedVariation * 0.5 + 0.5);

    // Bedding planes only show where the surface cuts across them; on a
    // near-horizontal face you are looking along the bed, so they fade out.
    float bedding = 1.0 - abs(N.y);
    float strata = mix(0.5, smoothstep(-0.75, 0.75, bands), bedding * 0.7);

    // Coarse rock grain over the top
    float grain = simplexFbm(vWorldPosition * 0.16) * 0.5 + 0.5;
    float fine = simplexFbm(vWorldPosition * 0.75) * 0.5 + 0.5;

    vec3 albedo = uRockColor;
    albedo *= mix(0.78, 1.18, strata);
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
