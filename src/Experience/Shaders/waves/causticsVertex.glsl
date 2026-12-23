// A sheet of sunlight, bent by the slope of the surface it passes through.
// Drawn a little larger than the tile so light crossing the edge wraps.
uniform sampler2D uDerivative;
uniform float uTile;
uniform float uDepth;

varying vec2 vBefore;
varying vec2 vAfter;

void main()
{
    vec2 uv = position.xy * 1.3 - 0.15;
    vec2 slope = texture2D(uDerivative, uv).xy;

    vBefore = uv;
    vAfter = uv - slope * 0.25 * uDepth / uTile;

    gl_Position = vec4(vAfter * 2.0 - 1.0, 0.0, 1.0);
}
