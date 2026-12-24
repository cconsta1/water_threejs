// From light to a picture: glare, exposure, tone curve, grain
uniform sampler2D uScene;
uniform sampler2D uGlare;
uniform float uGlareAmount;
uniform float uSeed;
uniform float uNight;          // 1 when only the moon and stars are up
varying vec2 vUv;

float hash(vec2 p)
{
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
}

void main()
{
    vec3 color = mix(max(texture2D(uScene, vUv).rgb, 0.0), texture2D(uGlare, vUv).rgb, uGlareAmount);

    // In the dark the eye loses its colours, red ones first, and what is left
    // looks blue. Bright things keep theirs.
    float dim = dot(color, vec3(0.10, 0.55, 0.35));
    float blind = uNight * 0.62 * (1.0 - smoothstep(0.02, 0.35, dim * toneMappingExposure));
    color = mix(color, dim * vec3(0.66, 0.98, 1.44), blind);

    vec2 fromCentre = vUv - 0.5;
    color *= 1.0 - dot(fromCentre, fromCentre) * 0.42;
    gl_FragColor = vec4(color, 1.0);

    #include <tonemapping_fragment>
    #include <colorspace_fragment>

    // Grain is how eyes and film see in the dark, and it keeps the smooth
    // night sky from breaking into bands
    float grain = hash(gl_FragCoord.xy + uSeed) + hash(gl_FragCoord.xy + uSeed + 71.0) - 1.0;
    float level = dot(gl_FragColor.rgb, vec3(0.333));
    gl_FragColor.rgb += grain * mix(0.016, 0.006, smoothstep(0.0, 0.5, level));
}
