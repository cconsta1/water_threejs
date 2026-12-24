// General-purpose tileable noise
//   R  broad     cloud cover, depth of the sea bed
//   G  medium    cirrus, cloud heights, seagrass patches
//   B  sand      wind-blown ripples and grain, grit on the rocks
//   A  foam      a net of cells, for the pits in the rocks
varying vec2 vUv;

#include ../includes/tileableNoise.glsl

float bubbles(vec2 uv, float period, float seed)
{
    vec2 warp = vec2(tileableFbm(uv, 6.0, 4, seed), tileableFbm(uv, 6.0, 4, seed + 5.0)) * 0.055;
    vec2 nearest = tileableWorley((uv + warp) * period, period, seed);
    return 1.0 - smoothstep(0.0, 0.42, nearest.y - nearest.x);
}

void main()
{
    float broad = tileableFbm(vUv, 4.0, 6, 1.0);
    float medium = tileableFbm(vUv, 8.0, 5, 11.0);

    float bend = tileableFbm(vUv, 5.0, 4, 31.0);
    float ripples = sin((vUv.y * 38.0 + bend * 5.0) * 6.2831853);
    float sand = ripples * 0.28 * (0.6 + 0.8 * tileableFbm(vUv, 4.0, 2, 35.0)) + tileableFbm(vUv, 32.0, 4, 41.0) * 0.8;

    float foam = bubbles(vUv, 9.0, 3.0) * 0.55 + bubbles(vUv, 23.0, 17.0) * 0.30 + bubbles(vUv, 51.0, 29.0) * 0.15;
    foam = foam * 0.75 + (tileableFbm(vUv, 12.0, 5, 53.0) * 0.5 + 0.5) * 0.35;

    gl_FragColor = vec4(broad * 0.5 + 0.5, medium * 0.5 + 0.5, sand * 0.5 + 0.5, foam);
}
