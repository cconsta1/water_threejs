// ═══════════════════════════════════════════════════════════════
// Bake — caustic nets
//
// Two independent networks of bright filaments: the borders between
// cells of a domain-warped cellular noise. At runtime the ocean scrolls
// one against the other and takes their minimum, so the filaments
// cross, merge and dance like real caustics for two texture fetches.
//
//   R  net A     G  net B
// ═══════════════════════════════════════════════════════════════

varying vec2 vUv;

#include ../includes/tileableNoise.glsl

float causticNet(vec2 uv, float period, float seed)
{
    // Warping the cells is what curves the filaments; straight Voronoi
    // edges read as crazy paving, not light
    vec2 warp = vec2(
        tileableFbm(uv, 3.0, 3, seed),
        tileableFbm(uv, 3.0, 3, seed + 5.0)
    ) * 0.10;

    // A finer second warp bends each edge along its length
    warp += vec2(
        tileableFbm(uv, 11.0, 2, seed + 9.0),
        tileableFbm(uv, 11.0, 2, seed + 14.0)
    ) * 0.035;

    vec2 cells = tileableWorley((uv + warp) * period, period, seed);
    float edge = cells.y - cells.x;

    float filament = 1.0 - smoothstep(0.0, 0.24, edge);
    return filament * filament * filament;
}

void main()
{
    gl_FragColor = vec4(
        causticNet(vUv, 7.0, 3.0),
        causticNet(vUv, 9.0, 13.0),
        0.0,
        1.0
    );
}
