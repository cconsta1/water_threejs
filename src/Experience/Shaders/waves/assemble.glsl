// Unpacks one tile of the transform into the two textures the sea samples,
// and keeps a running foam mask: foam is born where the surface folds over
// itself and then fades.
uniform highp sampler2D uInputA;
uniform highp sampler2D uInputB;
uniform highp sampler2D uPrevious;
uniform int uSize;
uniform int uTile;
uniform float uChoppiness;
uniform float uFoamThreshold;
uniform float uFoamGain;
uniform float uFoamDecay;

layout(location = 0) out highp vec4 outDisplacement;  // x, y, z, foam
layout(location = 1) out highp vec4 outDerivative;    // dy/dx, dy/dz, dx/dx, dz/dz

void main()
{
    ivec2 texel = ivec2(gl_FragCoord.xy);
    ivec2 source = texel + ivec2(0, uTile * uSize);
    vec4 a = texelFetch(uInputA, source, 0);
    vec4 b = texelFetch(uInputB, source, 0);

    vec2 stretch = b.zw * uChoppiness;
    float shear = a.w * uChoppiness;
    float jacobian = (1.0 + stretch.x) * (1.0 + stretch.y) - shear * shear;

    float foam = texelFetch(uPrevious, texel, 0).a * uFoamDecay;
    foam = max(foam, clamp((uFoamThreshold - jacobian) * uFoamGain, 0.0, 1.0));

    outDisplacement = vec4(a.x * uChoppiness, a.z, a.y * uChoppiness, foam);
    outDerivative = vec4(b.xy, stretch);
}
