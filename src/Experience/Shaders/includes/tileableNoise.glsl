// ─── Tileable noise ───
// Only used by the startup bakes. Every lattice coordinate is wrapped by
// an integer period before it is hashed, so a texture baked over [0,1]
// repeats seamlessly. Never run per frame.

// Sine-free hash (Dave Hoskins): sin() on large arguments is not stable
// across GPUs and shows visible structure.
float hash12(vec2 p)
{
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
}

float hash11(float p)
{
    p = fract(p * 0.1031);
    p *= p + 33.33;
    p *= p + p;
    return fract(p);
}

vec2 latticeGradient(vec2 cell, float seed)
{
    float angle = hash12(cell + seed * vec2(37.17, 17.31)) * 6.2831853;
    return vec2(cos(angle), sin(angle));
}

// Gradient noise, periodic in `period` lattice cells. Roughly [-1, 1].
float tileableNoise(vec2 p, float period, float seed)
{
    vec2 i = floor(p);
    vec2 f = p - i;
    vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);

    float a = dot(latticeGradient(mod(i,                   period), seed), f);
    float b = dot(latticeGradient(mod(i + vec2(1.0, 0.0), period), seed), f - vec2(1.0, 0.0));
    float c = dot(latticeGradient(mod(i + vec2(0.0, 1.0), period), seed), f - vec2(0.0, 1.0));
    float d = dot(latticeGradient(mod(i + vec2(1.0, 1.0), period), seed), f - vec2(1.0, 1.0));

    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y) * 1.414;
}

// uv in [0,1]; `period` is the lattice count of the first octave
float tileableFbm(vec2 uv, float period, int octaves, float seed)
{
    float sum = 0.0;
    float amplitude = 0.5;
    float norm = 0.0;

    for(int o = 0; o < 8; o++)
    {
        if(o >= octaves) break;
        sum += amplitude * tileableNoise(uv * period, period, seed + float(o) * 7.0);
        norm += amplitude;
        amplitude *= 0.5;
        period *= 2.0;
    }

    return sum / norm;
}

// Billowed FBM — |noise| folded over, which gives the rounded,
// cauliflower lobes of cumulus rather than smooth blobs
float tileableBillow(vec2 uv, float period, int octaves, float seed)
{
    float sum = 0.0;
    float amplitude = 0.5;
    float norm = 0.0;

    for(int o = 0; o < 8; o++)
    {
        if(o >= octaves) break;
        sum += amplitude * (1.0 - abs(tileableNoise(uv * period, period, seed + float(o) * 7.0)));
        norm += amplitude;
        amplitude *= 0.5;
        period *= 2.0;
    }

    return sum / norm;
}

// Cellular noise: distances to the nearest and second-nearest feature point
vec2 tileableWorley(vec2 p, float period, float seed)
{
    vec2 i = floor(p);
    vec2 f = p - i;
    float f1 = 8.0;
    float f2 = 8.0;

    for(int y = -1; y <= 1; y++)
    {
        for(int x = -1; x <= 1; x++)
        {
            vec2 offset = vec2(float(x), float(y));
            vec2 cell = mod(i + offset, period);
            vec2 jitter = vec2(hash12(cell + seed), hash12(cell + seed + 19.19));
            vec2 delta = offset + jitter - f;
            float distance2 = dot(delta, delta);

            if(distance2 < f1)
            {
                f2 = f1;
                f1 = distance2;
            }
            else if(distance2 < f2)
            {
                f2 = distance2;
            }
        }
    }

    return sqrt(vec2(f1, f2));
}
