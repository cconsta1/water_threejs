// One slice of a tileable 3D noise volume.
//   R  billowed gradient noise, the body of a cumulus
//   G  cellular noise, the cauliflower detail eaten out of its edges
varying vec2 vUv;
uniform float uSlice;

vec3 hash33(vec3 p)
{
    p = fract(p * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.xxy + p.yxx) * p.zyx);
}

float gradientNoise(vec3 p, float period)
{
    vec3 i = floor(p);
    vec3 f = p - i;
    vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);

    float total = 0.0;
    for(int n = 0; n < 8; n++)
    {
        vec3 corner = vec3(float(n & 1), float((n >> 1) & 1), float((n >> 2) & 1));
        vec3 gradient = normalize(hash33(mod(i + corner, period) + 7.0) * 2.0 - 1.0);
        vec3 weight = mix(1.0 - u, u, corner);
        total += dot(gradient, f - corner) * weight.x * weight.y * weight.z;
    }
    return total;
}

float cells(vec3 p, float period)
{
    vec3 i = floor(p);
    vec3 f = p - i;
    float nearest = 1.0;

    for(int z = -1; z <= 1; z++)
    for(int y = -1; y <= 1; y++)
    for(int x = -1; x <= 1; x++)
    {
        vec3 offset = vec3(float(x), float(y), float(z));
        vec3 delta = offset + hash33(mod(i + offset, period)) - f;
        nearest = min(nearest, dot(delta, delta));
    }
    return 1.0 - sqrt(nearest);
}

void main()
{
    vec3 p = vec3(vUv, uSlice);

    float gradient = 0.0;
    float amplitude = 0.5;
    float period = 4.0;
    for(int o = 0; o < 5; o++)
    {
        gradient += gradientNoise(p * period, period) * amplitude;
        amplitude *= 0.5;
        period *= 2.0;
    }
    gradient = clamp(gradient * 1.1 + 0.5, 0.0, 1.0);

    float broad = cells(p * 4.0, 4.0) * 0.625 + cells(p * 8.0, 8.0) * 0.25 + cells(p * 16.0, 16.0) * 0.125;
    float fine = cells(p * 8.0, 8.0) * 0.55 + cells(p * 16.0, 16.0) * 0.30 + cells(p * 32.0, 32.0) * 0.15;

    // Gradient noise puffed up by the cells
    float body = mix(broad, 1.0, gradient);
    body = clamp((body - 0.35) / 0.65, 0.0, 1.0);

    gl_FragColor = vec4(body, fine, 0.0, 1.0);
}
