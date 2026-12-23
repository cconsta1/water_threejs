// One butterfly pass of an inverse Stockham FFT, on two targets at once
uniform highp sampler2D uInputA;
uniform highp sampler2D uInputB;
uniform int uSize;
uniform int uSpan;
uniform bool uVertical;

layout(location = 0) out highp vec4 outA;
layout(location = 1) out highp vec4 outB;

vec4 twiddle(vec2 w, vec4 v)
{
    return vec4(
        w.x * v.x - w.y * v.y, w.x * v.y + w.y * v.x,
        w.x * v.z - w.y * v.w, w.x * v.w + w.y * v.z
    );
}

void main()
{
    ivec2 texel = ivec2(gl_FragCoord.xy);
    int base = uVertical ? (texel.y / uSize) * uSize : 0;
    int index = uVertical ? texel.y - base : texel.x;

    int half_ = uSpan / 2;
    int even = (index / uSpan) * half_ + index % half_;
    int odd = even + uSize / 2;

    ivec2 a = uVertical ? ivec2(texel.x, base + even) : ivec2(even, texel.y);
    ivec2 b = uVertical ? ivec2(texel.x, base + odd) : ivec2(odd, texel.y);

    float angle = 6.28318530718 * float(index % uSpan) / float(uSpan);
    vec2 w = vec2(cos(angle), sin(angle));

    outA = texelFetch(uInputA, a, 0) + twiddle(w, texelFetch(uInputA, b, 0));
    outB = texelFetch(uInputB, a, 0) + twiddle(w, texelFetch(uInputB, b, 0));
}
