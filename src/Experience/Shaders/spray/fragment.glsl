uniform sampler2D uSplash;      // 4 by 4 clumps of thrown water
uniform vec3 uKeyRadiance;
uniform vec3 uSkyIrradiance;

varying vec2 vSprite;
varying vec2 vCell;
varying float vOpacity;
varying float vMist;
varying float vLit;

void main()
{
    vec2 uv = (vCell + clamp(vSprite, 0.01, 0.99)) / 4.0;
    float thick = texture2D(uSplash, uv).r;
    float soft = texture2D(uSplash, uv, 3.5).r;
    vec2 p = vSprite - 0.5;
    float round = smoothstep(0.5, 0.12, length(p));

    // As it flies apart, what is thin goes first
    float torn = smoothstep(0.55 - 0.5 * vOpacity, 1.0 - 0.45 * vOpacity, thick) * min(vOpacity * 1.6, 1.0);
    float alpha = mix(torn, smoothstep(0.05, 0.75, soft) * round * round * vOpacity, vMist);

    // White water scatters light through itself and is never dark inside
    vec3 light = uKeyRadiance * vLit * (0.26 + 0.40 * thick * (0.55 + 0.45 * vSprite.y)) + uSkyIrradiance * 0.85;
    vec3 color = light / 3.14159265 * mix(0.80, 0.92, thick);
    gl_FragColor = vec4(color * alpha, alpha);
}
