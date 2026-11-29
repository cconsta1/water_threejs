// ═══════════════════════════════════════════════════════════════
// Ocean — fragment shader
//
// Clear Mediterranean water over a sandy shelf. The view ray is refracted
// through the surface down to the seabed, the bed is lit by the sun
// (with caustics) through the water above it, and everything is filtered
// by per-channel absorption on the way back up. Red dies within a few
// metres, so white sand reads turquoise in the shallows and the colour
// deepens to navy as the shelf falls away — no hand-painted gradient.
//
// All detail comes from baked textures: about ten fetches per pixel,
// against roughly forty noise evaluations in the previous version.
// ═══════════════════════════════════════════════════════════════

uniform float uTime;
uniform vec3 uSunDirection;
uniform vec3 uSunColor;
uniform float uSunIntensity;

uniform samplerCube uEnvMap;
uniform sampler2D uNormalMap;
uniform sampler2D uCausticMap;
uniform sampler2D uNoiseMap;

uniform float uRippleStrength;
uniform float uFresnelF0;
uniform float uSunSpecular;
uniform float uScatterStrength;
uniform float uFogDensity;
uniform vec2 uHorizonFade;
uniform float uDepthMin;
uniform float uDepthSlope;
uniform float uCausticStrength;
uniform float uSeagrass;

uniform vec3 uAbsorption;
uniform vec3 uDeepColor;
uniform vec3 uScatterColor;
uniform vec3 uSandColor;
uniform vec3 uSeagrassColor;

varying vec3 vWorldPosition;
varying vec3 vWorldNormal;
varying float vHeight;

#include ../includes/atmosphere.glsl
#include ../includes/fresnel.glsl

// Matches SLOPE_RANGE in the normal-map bake
#define SLOPE_RANGE 48.0

// ───────────────────────────────────────────────────────────────
// Ripple slope from three scrolling layers of the baked normal map.
// Each layer's weight is (ripple height in metres) * SLOPE_RANGE / tile.
// Mipmapping fades the fine layers with distance on its own.
// ───────────────────────────────────────────────────────────────
vec2 rippleSlope(vec2 xz)
{
    const mat2 turn = mat2(0.62, 0.78, -0.78, 0.62);

    vec2 a = texture2D(uNormalMap, (xz + uTime * vec2(0.34, 0.14)) / 29.0).rg * 2.0 - 1.0;
    vec2 b = texture2D(uNormalMap, (turn * xz + uTime * vec2(-0.20, 0.31)) / 9.5).rg * 2.0 - 1.0;
    vec2 c = texture2D(uNormalMap, (xz + uTime * vec2(0.27, -0.36)) / 3.3).rg * 2.0 - 1.0;

    // Layer b was sampled in a rotated frame; rotate its gradient back
    b = b * turn;

    return (
        a * (0.16  * SLOPE_RANGE / 29.0) +
        b * (0.055 * SLOPE_RANGE / 9.5) +
        c * (0.016 * SLOPE_RANGE / 3.3)
    ) * uRippleStrength;
}

// Depth of the sand below mean sea level, in metres
float seabedDepth(vec2 xz)
{
    float undulation = texture2D(uNoiseMap, xz * 0.0009).r * 2.0 - 1.0;
    float distance = length(xz * vec2(1.0, 0.8));
    return uDepthMin + distance * uDepthSlope + undulation * (2.0 + distance * 0.05);
}

void main()
{
    vec3 toCamera = cameraPosition - vWorldPosition;
    float viewDistance = length(toCamera);
    vec3 V = toCamera / viewDistance;
    vec3 L = uSunDirection;
    vec2 xz = vWorldPosition.xz;

    vec2 slope = rippleSlope(xz);
    vec3 N = normalize(normalize(vWorldNormal) + vec3(-slope.x, 0.0, -slope.y));

    // Far away, mipmapping averages the ripples flat and the sea turns into
    // a mirror of the pale horizon. Real distant water still has its facets
    // tilted toward the viewer, reflecting higher, bluer sky — this puts
    // that back, and is why the sea line reads darker than the sky above it.
    float far = smoothstep(40.0, 1100.0, viewDistance);

    float NdotV = max(dot(N, V), 0.0);
    float fresnel = fresnelSchlick(NdotV, uFresnelF0) * mix(1.0, 0.55, far);

    // ── Reflection ──
    vec3 R = reflect(-V, N);
    R.y = abs(R.y) + far * 0.24;
    // Explicit LOD: near the horizon R changes so fast from row to row that
    // automatic selection jumps to the 1-4 texel mips, which show as grey
    // blocks along the sea line. A distance-driven blur is steadier.
    vec3 reflection = textureLod(uEnvMap, normalize(R), far * 3.0).rgb;

    // ── Refraction to the seabed ──
    float column = max(seabedDepth(xz) + vWorldPosition.y, 0.05);
    vec3 T = refract(-V, N, 0.75);
    float pathView = column / max(-T.y, 0.06);
    vec3 transView = exp(-uAbsorption * pathView);

    vec3 refracted = uDeepColor;

    // Past this the bed contributes nothing visible: skip the fetches
    if(pathView < 140.0)
    {
        vec2 bed = xz + T.xz * pathView;

        // Sunlight refracted into the water and down to the sand
        float sunDown = sqrt(1.0 - (1.0 - L.y * L.y) * 0.5625);
        vec3 transSun = exp(-uAbsorption * column / sunDown);

        // Caustics: two scrolling nets, their crossings are the filaments.
        // They are sharp a couple of metres down and blur out with depth.
        vec2 causticUv = bed / 6.5;
        float netA = texture2D(uCausticMap, causticUv + uTime * vec2(0.021, 0.012)).r;
        float netB = texture2D(uCausticMap, causticUv * 0.83 + uTime * vec2(-0.016, 0.019) + 0.37).g;
        float focus = 1.0 - smoothstep(2.5, 16.0, column);
        float caustic = 0.68 + (min(netA, netB) * 1.6 * focus - 0.08 * focus) * uCausticStrength;

        // Sand, with Posidonia meadows in the deeper patches
        vec3 albedo = uSandColor * (0.80 + 0.40 * texture2D(uNoiseMap, bed * 0.09).a);
        float meadow = smoothstep(0.57, 0.63, texture2D(uNoiseMap, bed * 0.0042 + 0.5).g);
        meadow *= smoothstep(3.0, 6.5, column) * uSeagrass;
        albedo = mix(albedo, uSeagrassColor, meadow);
        caustic = mix(caustic, 0.7, meadow);

        vec3 light = uSunColor * uSunIntensity * sunDown * caustic + uSkyColor * 0.35;
        vec3 bedRadiance = albedo * light * transSun;

        refracted = bedRadiance * transView + uDeepColor * (1.0 - transView);
    }

    // ── Light through the crests ──
    // Looking toward the sun, thin wave tops glow as light passes through
    vec3 sunFlat = normalize(vec3(L.x, 0.0, L.z));
    float through = pow(max(dot(-V, sunFlat), 0.0), 3.0);
    float crest = clamp(vHeight * 1.2 + 0.35, 0.0, 1.0);
    refracted += uScatterColor * uScatterStrength * crest * (0.12 + through) * uSunIntensity * 0.35;

    // ── Sun glints ──
    // Glints get their own, rougher normal: one more fetch of the ripple
    // map at a fine scale. With only the shading normal, calm water near
    // the camera mirrors the sun as one soft blob; real water breaks it
    // into hundreds of sparkles off capillary waves too small to shade.
    vec2 sparkle = texture2D(uNormalMap, (xz * mat2(0.8, -0.6, 0.6, 0.8) + uTime * vec2(-0.45, 0.3)) / 1.6).rg * 2.0 - 1.0;
    vec3 Ns = normalize(N + vec3(-sparkle.x, 0.0, -sparkle.y) * 0.32 * (1.0 - far));

    vec3 H = normalize(L + V);
    float NdotH = max(dot(Ns, H), 0.0);
    // A tight lobe for the individual sparkles, a faint wide one for the
    // sheen they sit in. Too much of the wide lobe smears into a blob.
    float glint = pow(NdotH, 3000.0) * 14.0 + pow(NdotH, 700.0) * 0.45 + pow(NdotH, 90.0) * 0.03;
    vec3 specular = uSunColor * uSunIntensity * uSunSpecular * glint * step(0.0, dot(Ns, L));

    // ── Composite ──
    vec3 color = mix(refracted, reflection, fresnel) + specular;

    // ── Aerial perspective: fade into exactly the sky at the horizon ──
    vec3 horizonDirection = normalize(vec3(-V.x, 0.0, -V.z));
    vec3 haze = atmosphere(horizonDirection, L);
    float fog = 1.0 - exp(-viewDistance * uFogDensity);
    fog = max(fog, smoothstep(uHorizonFade.x, uHorizonFade.y, viewDistance));
    color = mix(color, haze, fog);

    gl_FragColor = vec4(color, 1.0);

    #include <tonemapping_fragment>
    #include <colorspace_fragment>
}
