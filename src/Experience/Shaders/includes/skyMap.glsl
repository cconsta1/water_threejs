// Lookup into the pre-rendered sky. The map covers the upper hemisphere,
// with rows packed towards the horizon where the detail is. Two captures
// are cross-faded so the clouds move smoothly between them.
uniform sampler2D uSkyFrom;
uniform sampler2D uSkyTo;
uniform float uSkyBlend;

vec2 skyMapUv(vec3 direction)
{
    float azimuth = atan(direction.x, direction.z) / 6.28318530718 + 0.5;
    float elevation = asin(clamp(direction.y, 0.0, 1.0)) / 1.57079632679;
    return vec2(azimuth, sqrt(elevation));
}

// RGB is radiance, A is how much of the sun gets through the clouds
vec4 skyRadiance(vec3 direction, float lod)
{
    vec2 uv = skyMapUv(direction);
    return mix(textureLod(uSkyFrom, uv, lod), textureLod(uSkyTo, uv, lod), uSkyBlend);
}
