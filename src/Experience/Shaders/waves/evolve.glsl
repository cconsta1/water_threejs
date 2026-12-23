// Advances every wave to the current time and lays out the eight fields the
// surface needs as four complex spectra. Tiles are stacked vertically.
uniform highp sampler2D uSpectrum;
uniform float uTiles[3];
uniform float uTime;
uniform int uSize;

layout(location = 0) out highp vec4 outA;
layout(location = 1) out highp vec4 outB;

vec2 multiply(vec2 a, vec2 b)
{
    return vec2(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x);
}

vec2 timesI(vec2 a)
{
    return vec2(-a.y, a.x);
}

void main()
{
    ivec2 texel = ivec2(gl_FragCoord.xy);
    int tile = texel.y / uSize;
    ivec2 n = ivec2(texel.x, texel.y - tile * uSize);
    n -= uSize * ivec2(greaterThanEqual(n, ivec2(uSize / 2)));

    vec2 k = vec2(n) * 6.28318530718 / uTiles[tile];
    float kl = max(length(k), 1e-5);
    float phase = sqrt(9.81 * kl + 7.4e-5 * kl * kl * kl) * uTime;
    vec2 turn = vec2(cos(phase), sin(phase));

    vec4 h0 = texelFetch(uSpectrum, texel, 0);
    vec2 h = multiply(h0.xy, vec2(turn.x, -turn.y)) + multiply(h0.zw, turn);
    vec2 ih = timesI(h);

    vec2 dx = ih * k.x / kl;
    vec2 dz = ih * k.y / kl;
    vec2 dxz = -h * k.x * k.y / kl;
    vec2 dxx = -h * k.x * k.x / kl;
    vec2 dzz = -h * k.y * k.y / kl;

    outA = vec4(dx + timesI(dz), h + timesI(dxz));
    outB = vec4(ih * k.x + timesI(ih * k.y), dxx + timesI(dzz));
}
