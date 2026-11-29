// ═══════════════════════════════════════════════════════════════
// Sky — clear Mediterranean blue with fair-weather cumulus
//
// Clouds are a 2D layer projected onto a plane overhead, read from the
// baked noise texture: six fetches per pixel instead of the dozens of
// noise evaluations a procedural sky costs. Lighting comes from two
// offset samples — one toward the sun (self-shadowing) and one toward
// the camera (dark flat bases, bright tops).
// ═══════════════════════════════════════════════════════════════

uniform float uTime;
uniform vec3 uSunDirection;
uniform vec3 uSunColor;
uniform sampler2D uNoiseMap;

uniform float uCloudCoverage;
uniform float uCloudSoftness;
uniform float uCloudScale;
uniform float uCloudSpeed;
uniform float uCirrus;
uniform float uCapture;
uniform vec3 uCloudLitColor;
uniform vec3 uCloudShadowColor;

varying vec3 vDirection;

#include ../includes/atmosphere.glsl

// The raw cloud field, before any threshold. Smooth everywhere, which
// matters: lighting is derived from differences between offset samples,
// and offset copies of a hard-edged mask print their edges into the
// cloud as terraced bands.
float cloudField(vec2 p)
{
    // Three scales: a broad field that groups clouds into fields and gaps,
    // the individual cloud bodies, and billowed lobes that roughen the
    // outline. Billows as the main shape read as stringy fractal smoke —
    // cumulus are compact heaps with lumpy edges, not filaments.
    float broad = texture2D(uNoiseMap, p * 0.085).r * 2.0 - 1.0;
    float body  = texture2D(uNoiseMap, p * 0.34 + vec2(0.31, 0.17)).g * 2.0 - 1.0;
    float lobes = texture2D(uNoiseMap, p * 1.25 + vec2(0.73, 0.41)).b;

    return broad * 0.9 + body * 1.25 + (lobes - 0.62) * 0.45;
}

void main()
{
    vec3 direction = normalize(vDirection);
    vec3 color = atmosphere(direction, uSunDirection);
    float cosSun = dot(direction, uSunDirection);

    float cloudAlpha = 0.0;

    if(direction.y > 0.0)
    {
        float height = direction.y;

        // ── Cumulus ──
        // Projection onto a plane, softened near the rim so the field
        // compresses into a band rather than shearing to infinity
        vec2 wind = vec2(1.0, 0.35) * uTime * uCloudSpeed;
        vec2 p = direction.xz / (height + 0.07) * uCloudScale + wind;

        float threshold = mix(0.70, -0.45, uCloudCoverage);
        float field = cloudField(p);

        // Outline: a tight threshold. Thickness: a wide one, so it keeps
        // growing toward the core instead of saturating at the edge.
        float density = smoothstep(threshold, threshold + uCloudSoftness, field);
        float thickness = smoothstep(threshold, threshold + 0.65, field);

        vec2 toSun = normalize(uSunDirection.xz + vec2(1e-4));
        vec2 toCamera = -normalize(direction.xz + vec2(1e-4));

        float fieldSun = cloudField(p + toSun * 0.12);
        float fieldNear = cloudField(p + toCamera * 0.10);

        // Field falling toward the sun: this side faces it and is lit.
        // Rising toward the sun: cloud stands between here and the light.
        float sunFacing = clamp(0.50 + (field - fieldSun) * 2.2, 0.0, 1.0);

        // Field falling toward the camera: a bottom edge, the flat grey base
        float base = clamp((field - fieldNear) * 2.4, 0.0, 1.0);

        // Thick cores scatter less light out toward us and go soft grey;
        // the thin rims stay bright white
        float light = sunFacing * (1.0 - base * 0.6) * (1.0 - thickness * 0.5) + (1.0 - thickness) * 0.28;
        vec3 cloud = mix(uCloudShadowColor, uCloudLitColor, clamp(light, 0.0, 1.0));

        // Thin edges near the sun light up (silver lining)
        cloud += uSunGlowColor * pow(max(cosSun, 0.0), 10.0) * (1.0 - density) * 1.2;

        // Distant clouds sink into the horizon haze
        float haze = 1.0 - smoothstep(0.0, 0.30, height);
        cloud = mix(cloud, color * 1.08, haze * 0.65);

        cloudAlpha = density * smoothstep(0.0, 0.05, height);

        // ── Cirrus ── high, thin, wind-stretched streaks
        vec2 pc = direction.xz / (height + 0.20) * 0.10 + wind * 1.6;
        pc = vec2(pc.x * 0.35 + pc.y * 0.20, pc.y * 1.10 - pc.x * 0.25);
        float streak = texture2D(uNoiseMap, pc).g;
        float cirrus = smoothstep(0.54, 0.80, streak) * uCirrus * smoothstep(0.02, 0.25, height);

        color = mix(color, uCloudLitColor * 0.95, cirrus * 0.55);
        color = mix(color, cloud, cloudAlpha);
    }

    // ── Sun disc ──
    // Left out of the reflection capture: the sea draws its own analytic
    // glints, and a sun baked into the cubemap reflects as a blurry blob.
    if(uCapture < 0.5)
    {
        float disc = smoothstep(0.99996, 0.99999, cosSun);
        float corona = pow(max(cosSun, 0.0), 1200.0) * 2.5;
        color += uSunColor * (disc * 40.0 + corona) * (1.0 - cloudAlpha);
    }

    gl_FragColor = vec4(color, 1.0);

    #include <tonemapping_fragment>
    #include <colorspace_fragment>
}
