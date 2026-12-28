uniform vec3 uSkyIrradiance;
uniform vec3 uKeyRadiance;
varying vec2 vSprite;
varying float vAge;
varying float vOpacity;
varying float vSeed;

void main()
{
    // A burst of fine droplets, every one its own way, each smeared along its
    // flight. No two bursts have the same number or lean the same way.
    vec2 p = vec2(vSprite.x, vSprite.y * 1.7 - 0.08);
    float t = vAge;
    float soft = max(fwidth(p.x) * 1.2, 0.02);
    float alpha = 0.0;
    float lean = (fract(vSeed * 23.1) - 0.5) * 0.5;
    for(int i = 0; i < 9; i++)
    {
        float h = fract(sin((vSeed * 57.0 + float(i)) * 12.9898) * 43758.5453);
        float k = fract(h * 91.3);
        float m = fract(h * 517.7);
        if(m < 0.25)
            continue;
        vec2 throw_ = vec2((h - 0.5) * 1.9 + lean, 1.5 + 3.2 * k * (1.0 - abs(h - 0.5)));
        vec2 at = vec2(throw_.x * t, throw_.y * t - 5.6 * t * t);
        if(at.y < 0.0)
            continue;
        vec2 way = normalize(vec2(throw_.x, throw_.y - 11.2 * t) + 1e-4);
        vec2 d = p - at;
        d = vec2(dot(d, vec2(way.y, -way.x)), dot(d, way) * 0.45);
        float r = mix(0.018, 0.050, m * m);
        float wide = max(r, soft);
        alpha += exp(-dot(d, d) / (wide * wide)) * min(r / wide * 1.5, 1.0);
    }
    // The puff of finest spray it all comes out of
    vec2 puff = p / vec2(0.20 + t * 0.45, 0.10 + t * 0.35);
    alpha += exp(-dot(puff, puff) * 2.0) * 0.42 * (1.0 - smoothstep(0.05, 0.60, t));

    alpha = min(alpha, 1.0) * vOpacity * (1.0 - smoothstep(0.65, 1.0, t)) * 0.62;
    if(alpha < 0.004)
        discard;
    vec3 color = (uSkyIrradiance * 1.25 + uKeyRadiance * 0.3) / 3.14159;
    gl_FragColor = vec4(color * alpha, alpha);
}
