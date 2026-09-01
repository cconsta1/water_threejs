// ═══════════════════════════════════════════════════════════════
// Colour grade — final pass
// The Preetham sky model renders a physically pale, desaturated dome.
// That is accurate for hazy latitudes but it is not what Cyprus looks
// like, so we push a saturated blue into the sky specifically.
//
// The sky is isolated by depth, not by brightness: a luminance mask
// also catches foam and sun glints and turns them blue.
// ═══════════════════════════════════════════════════════════════

precision highp float;

uniform sampler2D tDiffuse;
uniform sampler2D tDepth;
uniform float uSaturation;
uniform float uContrast;
uniform vec3 uSkyTint;
uniform float uSkyTintStrength;
uniform float uVignette;

varying vec2 vUv;

void main()
{
    vec4 texel = texture2D(tDiffuse, vUv);
    vec3 color = texel.rgb;

    // Depth of exactly 1.0 means nothing was drawn there but the sky dome.
    // Sampling a small neighbourhood softens the aliased horizon edge, where
    // the wave silhouette otherwise cuts a hard jagged line into the sky.
    vec2 texel3 = vec2(1.0) / vec2(textureSize(tDiffuse, 0));
    float depth = 0.0;
    depth += texture2D(tDepth, vUv).x * 0.5;
    depth += texture2D(tDepth, vUv + vec2( texel3.x, 0.0)).x * 0.125;
    depth += texture2D(tDepth, vUv + vec2(-texel3.x, 0.0)).x * 0.125;
    depth += texture2D(tDepth, vUv + vec2(0.0,  texel3.y)).x * 0.125;
    depth += texture2D(tDepth, vUv + vec2(0.0, -texel3.y)).x * 0.125;

    float skyMask = smoothstep(0.99980, 0.99999, depth);

    // ── Recolour the sky toward a saturated Mediterranean blue ──
    if(skyMask > 0.001)
    {
        float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));

        // Rebuild the dome from its own brightness: bright near the horizon,
        // deepening overhead, which is the gradient the pale model loses.
        vec3 tinted = uSkyTint * luma;
        tinted = mix(tinted, tinted * tinted * 1.6, 0.35);

        color = mix(color, tinted, uSkyTintStrength * skyMask);
    }

    // ── Saturation (water only — the sky is already graded above) ──
    float outLuma = dot(color, vec3(0.2126, 0.7152, 0.0722));
    float sat = mix(uSaturation, 1.05, skyMask);
    color = mix(vec3(outLuma), color, sat);

    // ── Contrast around mid-grey ──
    color = (color - 0.5) * uContrast + 0.5;

    // ── Gentle vignette to settle the frame edges ──
    vec2 centered = vUv - 0.5;
    float vignette = 1.0 - dot(centered, centered) * uVignette;
    color *= vignette;

    gl_FragColor = vec4(clamp(color, 0.0, 1.0), texel.a);
}
