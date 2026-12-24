// The real sky, from NASA's Deep Star Maps, turned to the hour
uniform sampler2D uMilkyWay;
uniform mat3 uCelestial;
uniform float uStars;

// Starlight thins towards the horizon, and reddens a little
vec3 starExtinction(float height)
{
    return exp(-vec3(0.10, 0.13, 0.19) / (max(height, 0.0) + 0.055));
}

vec3 milkyWay(vec3 direction, float lod)
{
    vec3 c = uCelestial * direction;
    vec2 uv = vec2(0.5 - atan(c.y, c.x) / 6.28318530718, asin(clamp(c.z, -1.0, 1.0)) / 3.14159265359 + 0.5);
    vec3 light = textureLod(uMilkyWay, uv, lod).rgb;
    // Photographs gather light for minutes. To the eye it is a pale, almost
    // colourless band with dark lanes.
    float pale = pow(dot(light, vec3(0.35, 0.45, 0.20)), 1.75);
    light = pale * mix(vec3(0.86, 0.94, 1.08), light / max(dot(light, vec3(0.333)), 0.02), 0.22);
    return light * uStars * starExtinction(direction.y);
}
