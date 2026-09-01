// ─── Cheap hash-based value noise ───
// Used in the vertex shader, where a full simplex evaluation per vertex
// would be wasteful. Good enough to break the periodicity of the Gerstner sum.

float hash31(vec3 p)
{
    p = fract(p * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.x + p.y) * p.z);
}

float valueNoise3d(vec3 p)
{
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);

    return mix(
        mix(mix(hash31(i),                  hash31(i + vec3(1.0, 0.0, 0.0)), f.x),
            mix(hash31(i + vec3(0.0, 1.0, 0.0)), hash31(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
        mix(mix(hash31(i + vec3(0.0, 0.0, 1.0)), hash31(i + vec3(1.0, 0.0, 1.0)), f.x),
            mix(hash31(i + vec3(0.0, 1.0, 1.0)), hash31(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
}

float valueFbm(vec3 p)
{
    float f = 0.0;
    f += 0.5000 * valueNoise3d(p); p *= 2.03;
    f += 0.2500 * valueNoise3d(p); p *= 2.01;
    f += 0.1250 * valueNoise3d(p); p *= 2.04;
    f += 0.0625 * valueNoise3d(p);
    return f;
}
