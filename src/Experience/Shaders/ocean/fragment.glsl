// ═══════════════════════════════════════════════════════════════
// Ocean — fragment shader
// Mediterranean water: turquoise scatter, hard Fresnel sky reflection,
// bright specular glitter and anisotropic wind-driven foam.
// ═══════════════════════════════════════════════════════════════

precision highp float;

uniform float uTime;
uniform vec3 uSunDirection;
uniform vec3 uSunColor;
uniform float uFresnelF0;
uniform vec3 uEmissionColor;
uniform float uEmissionStrength;
uniform float uFlash;
uniform vec3 uPlanetDirection;
uniform vec3 uPlanetLight;
uniform float uPlanetLightStrength;
uniform samplerCube uEnvMap;
uniform vec3 uDeepColor;
uniform vec3 uShallowColor;
uniform vec3 uScatterColor;
uniform vec3 uFoamColor;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uDepthFalloff;
uniform float uReflectionStrength;
uniform float uRippleStrength;
uniform float uFoamAmount;
uniform float uStarIntensity;

varying vec3 vWorldPosition;
varying vec3 vWorldNormal;
varying float vHeight;
varying float vFoamFactor;
varying vec2 vUv;

#include ../includes/simplexNoise3d.glsl
#include ../includes/fresnel.glsl

// ───────────────────────────────────────────────────────────────
// Multi-scale, domain-warped normal perturbation.
// Five octaves of ripple, from wind chop down to capillary waves,
// so the surface never reads as flat plastic.
// ───────────────────────────────────────────────────────────────
vec3 perturbNormal(vec3 baseNormal, float viewDistance)
{
    // The fine octaves cover well under a pixel once the surface is far
    // away, so they cost a full simplex evaluation each to produce noise
    // that averages out. Fading them by distance is free quality.
    float midDetail = 1.0 - smoothstep(260.0, 900.0, viewDistance);
    float fineDetail = 1.0 - smoothstep(90.0, 340.0, viewDistance);

    // Domain warp: noise distorting noise coordinates, for an organic feel
    float warpTime = uTime * 0.04;
    vec3 warp = vec3(
        simplexNoise3d(vWorldPosition * 0.02 + vec3(warpTime, 0.0, warpTime * 0.7)),
        0.0,
        simplexNoise3d(vWorldPosition * 0.02 + vec3(0.0, warpTime, -warpTime * 0.5))
    ) * 3.0;

    // Layer 1 — medium ripples, riding the wind direction
    float t1 = uTime * 0.22;
    vec3 p1 = vWorldPosition * 0.07 + warp * 0.3 + vec3(t1, 0.0, t1 * 0.65);
    float r1x = simplexFbm(p1);
    float r1z = simplexFbm(p1 + vec3(7.3, 1.1, 3.7));

    // Layer 2 — fine ripples, cross-wind
    float t2 = uTime * 0.16;
    vec3 p2 = vWorldPosition * 0.18 + warp * 0.2 + vec3(-t2 * 0.5, 0.0, t2);
    float r2x = simplexNoise3d(p2) * 0.55;
    float r2z = simplexNoise3d(p2 + vec3(5.2, 0.0, 2.8)) * 0.55;

    // Layer 3 — micro ripples
    float r3x = 0.0, r3z = 0.0;
    if(midDetail > 0.002)
    {
        float t3 = uTime * 0.35;
        vec3 p3 = vWorldPosition * 0.45 + vec3(t3 * 0.4, 0.0, -t3 * 0.25);
        r3x = simplexNoise3d(p3) * 0.35 * midDetail;
        r3z = simplexNoise3d(p3 + vec3(3.1, 2.7, 0.0)) * 0.35 * midDetail;
    }

    // Layers 4 and 5 — capillary waves and ultra-fine detail
    float r4x = 0.0, r4z = 0.0, r5x = 0.0, r5z = 0.0;
    if(fineDetail > 0.002)
    {
        float t4 = uTime * 0.5;
        vec3 p4 = vWorldPosition * 0.9 + vec3(-t4 * 0.2, 0.0, t4 * 0.15);
        r4x = simplexNoise3d(p4) * 0.22 * fineDetail;
        r4z = simplexNoise3d(p4 + vec3(1.9, 0.5, 4.3)) * 0.22 * fineDetail;

        float t5 = uTime * 0.7;
        vec3 p5 = vWorldPosition * 1.8 + vec3(t5 * 0.15, 0.0, -t5 * 0.1);
        r5x = simplexNoise3d(p5) * 0.15 * fineDetail;
        r5z = simplexNoise3d(p5 + vec3(6.4, 3.2, 1.1)) * 0.15 * fineDetail;
    }

    vec3 rippleNormal = normalize(vec3(
        (r1x + r2x + r3x + r4x + r5x) * uRippleStrength,
        1.0,
        (r1z + r2z + r3z + r4z + r5z) * uRippleStrength
    ));

    return normalize(mix(baseNormal, rippleNormal, 0.45));
}

// ───────────────────────────────────────────────────────────────
// Anisotropic foam: streaks stretched along the wind, punched
// through by a cellular mask so it reads as wisps, not paint.
// ───────────────────────────────────────────────────────────────
float computeFoam(float viewDistance)
{
    vec2 worldXZ = vWorldPosition.xz;

    // Foam detail is sub-pixel in the distance; the streaks alone carry it
    float foamDetail = 1.0 - smoothstep(400.0, 1200.0, viewDistance);

    vec2 windDir = normalize(vec2(0.85, 0.35));
    vec2 windPerp = vec2(-windDir.y, windDir.x);

    // Coordinates stretched along the wind, giving elongated streaks
    vec2 stretchA = vec2(dot(worldXZ, windDir) * 0.06, dot(worldXZ, windPerp) * 0.22);
    vec2 stretchB = vec2(dot(worldXZ, windDir) * 0.12, dot(worldXZ, windPerp) * 0.35);

    // Layer 1 — primary crest streaks
    float streak = simplexNoise3d(vec3(stretchA + uTime * vec2(0.035, 0.015), uTime * 0.04));
    streak = smoothstep(0.30, 0.75, streak);

    // Layer 2 — secondary streaks at a cross angle
    vec2 crossDir = normalize(vec2(0.5, 0.85));
    vec2 stretchC = vec2(
        dot(worldXZ, crossDir) * 0.09,
        dot(worldXZ, vec2(-crossDir.y, crossDir.x)) * 0.28
    );
    float streak2 = simplexNoise3d(vec3(stretchC + uTime * vec2(-0.02, 0.03), uTime * 0.06));
    streak2 = smoothstep(0.35, 0.8, streak2) * 0.45;

    // Layer 3 — cellular texture, a soft gradient rather than a hard mask
    float cellular = 1.0;
    float spray = 0.0;

    if(foamDetail > 0.002)
    {
        float cell1 = abs(simplexNoise3d(vec3(worldXZ * 0.5, uTime * 0.08)));
        float cell2 = abs(simplexNoise3d(vec3(worldXZ * 1.0 + 5.3, uTime * 0.12)));
        cellular = mix(1.0, smoothstep(0.03, 0.20, cell1 * cell2), foamDetail);

        // Layer 4 — fine spray wisps
        spray = simplexNoise3d(vec3(stretchB + uTime * vec2(0.05, 0.02), uTime * 0.12));
        spray = smoothstep(0.60, 0.92, spray) * 0.3 * foamDetail;
    }

    float crest = vFoamFactor;
    float foam = crest * streak * cellular * 0.8;
    foam += crest * streak2 * cellular * 0.4;
    foam += crest * spray * 0.3;

    // Scattered thin whitecaps away from the crests
    float scatter = smoothstep(0.65, 0.92, simplexNoise3d(vec3(worldXZ * 0.06 + uTime * 0.02, 0.5)));
    foam += scatter * streak * cellular * 0.1;

    return clamp(foam * uFoamAmount, 0.0, 1.0);
}

void main()
{
    vec3 toCamera = cameraPosition - vWorldPosition;
    float viewDistance = length(toCamera);
    vec3 viewDir = toCamera / max(viewDistance, 1e-4);

    vec3 N = perturbNormal(normalize(vWorldNormal), viewDistance);
    float NdotV = max(dot(N, viewDir), 0.001);

    // ── Fresnel: glancing angles mirror the sky, steep angles show the water ──
    float fresnel = fresnelSchlick(NdotV, uFresnelF0);

    // ── Sky reflection ──
    vec3 reflectDir = reflect(-viewDir, N);
    vec3 envColor = textureCube(uEnvMap, reflectDir).rgb * uReflectionStrength;

    // ── Body colour: deep sapphire below, turquoise where we look straight down ──
    // The exponent biases toward the deep tone; only near-vertical views
    // reach the shallow turquoise, which is what keeps the sea reading blue.
    float depthFactor = pow(NdotV, uDepthFalloff);
    vec3 waterColor = mix(uDeepColor, uShallowColor, depthFactor);

    // Large-scale concentration drift: an industrial-looking liquid is never
    // uniform, and without this the surface reads as flat green paint.
    float concentration = simplexFbm(vec3(vWorldPosition.xz * 0.0045, uTime * 0.02));
    waterColor *= mix(0.55, 1.30, concentration * 0.5 + 0.5);

    // Slicks of a denser, browner phase pooling on the surface
    float slick = smoothstep(0.18, 0.62,
        simplexFbm(vec3(vWorldPosition.xz * 0.011 + uTime * 0.012, uTime * 0.03)));
    waterColor = mix(waterColor, waterColor * vec3(0.72, 0.62, 0.34), slick * 0.55);

    // ── Scatter ──
    // A dense absorbing liquid scatters strongly right at the surface rather
    // than glowing through from depth, so this is driven by the surface
    // curvature far more than by any path length through the medium.
    vec3 sssDir = normalize(uSunDirection + N * 0.6);
    float sssDot = pow(max(dot(viewDir, -sssDir), 0.0), 3.0);
    float sssHeight = clamp(vHeight / 3.0, 0.0, 1.0);
    vec3 scatter = uScatterColor * sssDot * sssHeight * 0.9;

    // Broad upward scatter — the acid glow reads across the whole surface
    scatter += uScatterColor * pow(max(dot(N, vec3(0.0, 1.0, 0.0)), 0.0), 2.0) * 0.30;

    // ── Chemiluminescence ──
    // Faint self-emission pooling in the troughs, where the liquid is deepest.
    // This is what keeps the sea readable under a sunless overcast.
    float troughs = 1.0 - smoothstep(-1.6, 2.2, vHeight);
    float glowNoise = simplexFbm(vec3(vWorldPosition.xz * 0.028, uTime * 0.10)) * 0.5 + 0.5;
    scatter += uEmissionColor * uEmissionStrength * troughs * glowNoise;

    // ── Specular sun glints: three lobes for scattered micro-sparkle ──
    vec3 halfVec = normalize(uSunDirection + viewDir);
    float NdotH = max(dot(N, halfVec), 0.0);
    // Overcast: no sun disc to speak of, so the sharp lobe is dropped almost
    // entirely and the broad sheen from the cloud deck does the work.
    float specSharp  = pow(NdotH, 400.0) * 0.9;
    float specMedium = pow(NdotH, 90.0)  * 0.45;
    float specBroad  = pow(NdotH, 18.0)  * 0.30;
    vec3 specular = uSunColor * (specSharp + specMedium + specBroad) * uStarIntensity;

    // Lightning glints hard off a wet choppy surface
    specular += vec3(0.62, 0.70, 0.95) * uFlash * pow(NdotH, 60.0) * 0.85;

    // ── Planetlight ──
    // The companion is large and bright enough to cast its own cold sheen
    // across the sea. Without this it reads as a matte painting behind the
    // scene rather than a body in the same sky.
    vec3 planetHalf = normalize(uPlanetDirection + viewDir);
    float planetNdotH = max(dot(N, planetHalf), 0.0);
    float planetDiffuse = max(dot(N, uPlanetDirection), 0.0);

    specular += uPlanetLight * uPlanetLightStrength *
        (pow(planetNdotH, 200.0) * 1.6 + pow(planetNdotH, 26.0) * 0.22 + planetDiffuse * 0.05);

    // ── Foam ──
    float foam = computeFoam(viewDistance);
    float colorVariation = simplexNoise3d(vec3(vWorldPosition.xz * 0.6, uTime * 0.04)) * 0.05;
    vec3 foamColor = uFoamColor + colorVariation;
    float foamEdge = smoothstep(0.0, 0.20, foam);

    // ── Composite ──
    vec3 color = mix(waterColor + scatter, envColor, fresnel);
    color += specular;
    color = mix(color, foamColor, foamEdge * 0.55);

    // ── Distance haze, tying the water into the horizon ──
    float fogFactor = 1.0 - exp(-viewDistance * uFogDensity);
    color = mix(color, uFogColor, fogFactor);

    gl_FragColor = vec4(color, 1.0);
}
