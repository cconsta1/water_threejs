uniform vec3 uSunDirection;
uniform vec3 uSunLight;
uniform vec3 uMoonDirection;
uniform vec3 uMoonLight;
uniform vec3 uPole;            // north on the sky, to hang the moon by
uniform float uMoonRadius;
uniform sampler2D uMoonMap;     // R brightness of the ground, G its height
uniform vec4 uMeteor;           // where it starts, and how far along it is
uniform vec3 uMeteorHeading;
uniform vec4 uFlash;            // lightning: strength, bearing, whether it comes down, seed
uniform vec2 uBolt;             // how far away in metres, another seed

varying vec3 vDirection;

#include ../includes/skyMap.glsl
#include ../includes/stars.glsl

// Stars too faint to list: dust that is thickest along the Milky Way
float starDust(vec3 direction, float scale)
{
    vec3 p = (uCelestial * direction) * scale;
    vec3 id = floor(p);
    vec3 seed = fract(sin(vec3(dot(id, vec3(127.1, 311.7, 74.7)), dot(id, vec3(269.5, 183.3, 246.1)), dot(id, vec3(113.5, 271.9, 124.6)))) * 43758.5453);
    vec3 offset = fract(p) - 0.2 - 0.6 * seed;
    float size = max(fwidth(p.x) + fwidth(p.y) + fwidth(p.z), 0.02) * 0.36;
    return exp(-dot(offset, offset) / (size * size)) * pow(fract(seed.x * 71.3 + seed.y * 37.7), 11.0) * 2.2;
}

// The disc, turned as it hangs over Cyprus and lit by the real sun, so its
// phase is tonight's
vec4 moon(vec3 direction)
{
    vec3 right = normalize(cross(uMoonDirection, uPole));
    vec3 up = cross(right, uMoonDirection);
    vec2 p = vec2(dot(direction, right), dot(direction, up)) / uMoonRadius;
    float r2 = dot(p, p);
    if(dot(direction, uMoonDirection) < 0.0 || r2 > 1.2)
        return vec4(0.0);

    float z = sqrt(max(1.0 - r2, 0.0));
    vec2 uv = vec2(atan(p.x, z) / 3.92699 + 0.5, asin(clamp(p.y, -1.0, 1.0)) / 3.14159265 + 0.5);
    float ground = textureLod(uMoonMap, uv, 1.0).r;

    // The Moon is rough, so it does not darken towards its edge as a ball would
    vec3 normal = normalize(right * p.x + up * p.y - uMoonDirection * z);
    float lit = smoothstep(-0.02, 0.24, dot(normal, uSunDirection));
    // Light the Earth sends back up fills in the rest
    vec3 color = uMoonLight * (0.25 + ground * 1.25) * (lit * 24.0 + 0.10);
    float edge = fwidth(r2) + 0.02;
    return vec4(color, 1.0 - smoothstep(1.0 - edge, 1.0 + edge, r2));
}

// Sideways wander of a bolt at some height, with ever smaller kinks in it
float kinks(float along, float seed)
{
    float total = 0.0;
    float width = 1.0;
    for(int i = 0; i < 6; i++)
    {
        float f = along * exp2(float(i)) + seed * 91.0 + float(i) * 13.7;
        float a = fract(sin(floor(f) * 127.1) * 43758.5453);
        float b = fract(sin((floor(f) + 1.0) * 127.1) * 43758.5453);
        total += (mix(a, b, fract(f)) - 0.5) * width;
        width *= 0.56;
    }
    return total;
}

vec3 lightning(vec3 direction, vec4 sky)
{
    float bearing = atan(direction.x, -direction.z) - uFlash.y;
    bearing -= 6.28318530718 * floor(bearing / 6.28318530718 + 0.5);
    float up = max(direction.y, 0.0);
    // The cloud base is about a kilometre up, so a far bolt is a short one
    float top = clamp(1000.0 / uBolt.x, 0.16, 0.50);
    vec3 tint = vec3(0.78, 0.86, 1.12) * uFlash.x;
    float bright = max(sky.g, 0.02);

    // The cloud lit from inside, unevenly, around where it starts
    vec2 off = vec2(bearing, (up - top) * 1.3);
    float inside = exp(-dot(off, off) * mix(4.0, 9.0, uBolt.y)) + 0.22 * exp(-bearing * bearing * 1.2);
    float billows = clamp(sky.g / max(dot(uMoonLight + uSunLight, vec3(0.1)) + sky.g, 1e-4), 0.0, 1.0);
    vec3 light = (sky.rgb * 1.7 + 0.010) * inside * mix(0.6, 1.0, billows) * (1.0 - smoothstep(0.0, 0.9, sky.a));

    if(uFlash.z > 0.5 && abs(bearing) < 0.5 && up < top)
    {
        // Heights as a share of the whole bolt, so that far ones look alike
        float h = up / top;
        float scale = top * 0.30;
        float path = kinks(h * 3.0, uFlash.w) * scale;
        float pixel = max(fwidth(bearing), 0.0004);
        float core = max(0.0006 * top / 0.3, pixel * 0.50);
        float aside = abs(bearing - path);
        float line = exp(-pow(aside / core, 2.0)) * 3.2 + exp(-aside / (core * 7.0)) * 0.20;

        // Side branches that never reach the sea
        for(int i = 0; i < 4; i++)
        {
            float k = fract(uFlash.w * 17.0 + float(i) * 0.618);
            float from = 0.32 + 0.60 * fract(k * 7.3);
            float length_ = 0.14 + 0.26 * k;
            float gone = (from - h) / length_;
            if(gone < 0.0 || gone > 1.0)
                continue;
            float root = kinks(from * 3.0, uFlash.w) * scale;
            float lean = (k < 0.5 ? -1.0 : 1.0) * (0.45 + 0.5 * fract(k * 3.7));
            float branch = root + (from - h) * top * lean + (kinks(h * 5.0, k) - kinks(from * 5.0, k)) * scale * 0.5;
            float beside = abs(bearing - branch);
            line += exp(-pow(beside / (core * 0.75), 2.0)) * 1.1 * (1.0 - gone) * (1.0 - gone * 0.4);
        }
        light += line * smoothstep(1.0, 0.86, h) * bright * 8.0;
    }
    return light * tint;
}

void main()
{
    vec3 direction = normalize(vDirection);
    // Half a mip up, which averages out the grain of the cloud march
    vec4 sky = skyRadiance(direction, 0.6);
    float clear = smoothstep(0.0, 0.9, sky.a);
    vec3 color = sky.rgb;

    vec3 band = milkyWay(direction, 0.0);
    float crowd = 0.010 + min(band.g * 3.0, 0.24);
    band += vec3(0.80, 0.90, 1.0) * starExtinction(direction.y) * uStars * 30.0 * crowd
        * (starDust(direction, 95.0) + starDust(direction.zxy, 160.0) * 0.8);
    color += band * clear;

    // A shooting star now and then
    vec3 along = direction - uMeteor.xyz;
    float travelled = dot(along, uMeteorHeading);
    float aside = length(along - uMeteorHeading * travelled);
    float head = uMeteor.w * 0.34;
    float tail = smoothstep(head - 0.16, head, travelled) * step(travelled, head);
    color += vec3(0.75, 0.95, 1.0) * tail * exp(-aside * aside * 1.6e6) * 0.55 * sin(clamp(uMeteor.w, 0.0, 1.0) * 3.14159) * clear;

    // The moon hides the stars behind it, but the air in front still glows
    vec4 disc = moon(direction);
    color = mix(color, sky.rgb + disc.rgb * clear, disc.a);

    // Glare around the sun and moon, as a lens or an eye adds it
    float toSun = acos(clamp(dot(direction, uSunDirection), -1.0, 1.0));
    float toMoon = acos(clamp(dot(direction, uMoonDirection), -1.0, 1.0));
    float sunDisc = 1.0 - smoothstep(0.0076, 0.0090, toSun);
    color += uSunLight * (sunDisc * 40.0 + exp(-toSun * 95.0) * 0.5 + exp(-toSun * 20.0) * 0.07) * clear;
    color += uMoonLight * (exp(-toMoon * 60.0) * 0.50 + exp(-toMoon * 11.0) * 0.030) * clear;

    if(uFlash.x > 0.0)
        color += lightning(direction, sky);

    gl_FragColor = vec4(color, 1.0);
}
