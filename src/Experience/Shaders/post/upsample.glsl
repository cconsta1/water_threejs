// Lays a wider blur over a narrower one
uniform sampler2D uSource;
uniform sampler2D uWider;
uniform vec2 uTexel;
uniform float uSpread;
varying vec2 vUv;

vec3 tap(float x, float y)
{
    return texture2D(uWider, vUv + vec2(x, y) * uTexel).rgb;
}

void main()
{
    vec3 wider = tap(0.0, 0.0) * 4.0
        + (tap(-1.0, 0.0) + tap(1.0, 0.0) + tap(0.0, -1.0) + tap(0.0, 1.0)) * 2.0
        + tap(-1.0, -1.0) + tap(1.0, -1.0) + tap(-1.0, 1.0) + tap(1.0, 1.0);
    gl_FragColor = vec4(mix(texture2D(uSource, vUv).rgb, wider / 16.0, uSpread), 1.0);
}
