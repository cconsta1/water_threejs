// ═══════════════════════════════════════════════════════════════
// Bake — tileable ripple normal map
//
// A height field built from a few dozen sharpened directional waves,
// each sampling a position dragged along by the waves before it. The
// drag bunches crests together and stretches troughs, which is what
// separates water from generic noise. Every wave vector is an integer
// number of cycles per tile, so the result repeats seamlessly.
//
//   RG  slope dh/du, dh/dv  (encoded, ±SLOPE_RANGE)
//   B   height
// ═══════════════════════════════════════════════════════════════

varying vec2 vUv;

#include ../includes/tileableNoise.glsl

#define WAVE_COUNT 36
#define SLOPE_RANGE 48.0

float waterHeight(vec2 uv)
{
    float frequency = 2.0;   // cycles per tile
    float weight = 1.0;
    float height = 0.0;
    float totalWeight = 0.0;
    vec2 p = uv;

    for(int i = 0; i < WAVE_COUNT; i++)
    {
        float fi = float(i);

        // Directions spread about the wind, never quite aligned
        float angle = 0.35 + (hash11(fi * 7.31 + 0.5) - 0.5) * 2.6;
        vec2 k = floor(vec2(cos(angle), sin(angle)) * frequency + 0.5);
        if(dot(k, k) < 0.5)
            k = vec2(1.0, 0.0);

        float phase = 6.2831853 * dot(k, p) + hash11(fi * 3.17 + 0.25) * 6.2831853;

        // exp(sin) gives sharp crests and wide flat troughs
        float wave = exp(sin(phase) - 1.0);
        float derivative = wave * cos(phase);

        height += wave * weight;
        totalWeight += weight;

        p -= normalize(k) * derivative * weight * 0.011;

        frequency *= 1.09;
        weight *= 0.885;
    }

    return height / totalWeight;
}

void main()
{
    float e = 1.0 / 1024.0;

    float h  = waterHeight(vUv);
    float hx = waterHeight(vUv + vec2(e, 0.0)) - waterHeight(vUv - vec2(e, 0.0));
    float hy = waterHeight(vUv + vec2(0.0, e)) - waterHeight(vUv - vec2(0.0, e));

    vec2 slope = vec2(hx, hy) / (2.0 * e);

    gl_FragColor = vec4(
        clamp(slope / SLOPE_RANGE, -1.0, 1.0) * 0.5 + 0.5,
        h,
        1.0
    );
}
