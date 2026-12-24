#include <packing>

// How far the sun or moon sees before it meets the rocks. Compared by hand:
// Safari does not reliably do it for us. Outside the square there is no rock.
uniform sampler2D uRockShadow;
uniform mat4 uRockShadowMatrix;
uniform float uRockShadowTexel;

float rockLit(vec2 uv, float depth)
{
    return step(depth, unpackRGBAToDepth(textureLod(uRockShadow, uv, 0.0)));
}

float rockShadow(vec3 p, float softness)
{
    vec4 q = uRockShadowMatrix * vec4(p, 1.0);
    vec3 uv = q.xyz * 0.5 + 0.5;
    if(any(lessThan(uv, vec3(0.0))) || any(greaterThan(uv, vec3(1.0))))
        return 1.0;

    // Three by three samples, weighted so that the edge moves smoothly
    // between them
    float texel = uRockShadowTexel * softness;
    vec2 at = uv.xy / texel - 0.5;
    vec2 f = fract(at);
    vec2 corner = (floor(at) + 0.5) * texel;
    float depth = uv.z - 0.0012;

    vec3 wx = vec3(1.0 - f.x, 1.0, f.x);
    vec3 wy = vec3(1.0 - f.y, 1.0, f.y);
    float light = 0.0;
    for(int j = 0; j < 3; j++)
        for(int i = 0; i < 3; i++)
            light += rockLit(corner + vec2(float(i) - 0.5, float(j) - 0.5) * texel, depth) * wx[i] * wy[j];
    return light / 4.0;
}
