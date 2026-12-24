// Thirteen taps around the pixel, weighted so that a small bright spot does
// not flicker as it moves
uniform sampler2D uSource;
uniform vec2 uTexel;
varying vec2 vUv;

vec3 tap(float x, float y)
{
    return min(max(texture2D(uSource, vUv + vec2(x, y) * uTexel).rgb, 0.0), 60.0);
}

void main()
{
    vec3 inner = tap(-1.0, -1.0) + tap(1.0, -1.0) + tap(-1.0, 1.0) + tap(1.0, 1.0);
    vec3 edges = tap(-2.0, 0.0) + tap(2.0, 0.0) + tap(0.0, -2.0) + tap(0.0, 2.0);
    vec3 corners = tap(-2.0, -2.0) + tap(2.0, -2.0) + tap(-2.0, 2.0) + tap(2.0, 2.0);
    gl_FragColor = vec4(inner * 0.125 + edges * 0.0625 + corners * 0.03125 + tap(0.0, 0.0) * 0.125, 1.0);
}
