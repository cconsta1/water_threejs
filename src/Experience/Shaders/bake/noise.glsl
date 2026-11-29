// ═══════════════════════════════════════════════════════════════
// Bake — general-purpose tileable noise
//   R  broad FBM        cloud placement, seabed depth
//   G  medium FBM       cirrus, seagrass patches
//   B  billowed FBM     cumulus lobes
//   A  fine FBM         sand texture
// ═══════════════════════════════════════════════════════════════

varying vec2 vUv;

#include ../includes/tileableNoise.glsl

void main()
{
    float broad  = tileableFbm(vUv, 4.0, 6, 1.0);
    float medium = tileableFbm(vUv, 8.0, 5, 11.0);
    float billow = tileableBillow(vUv, 8.0, 5, 23.0);
    float fine   = tileableFbm(vUv, 32.0, 3, 41.0);

    gl_FragColor = vec4(
        broad * 0.5 + 0.5,
        medium * 0.5 + 0.5,
        billow,
        fine * 0.5 + 0.5
    );
}
