// Where a drop lands. Each quad shows one crown after another, on the sea
// somewhere else every time, on the rocks at one of many fixed spots.
attribute vec4 place;       // on the sea, two random numbers; else the spot, and 1
uniform sampler2D uDisplacement[3];
uniform float uTiles[3];
uniform float uRain;
uniform float uTime;
uniform float uPixelsPerMetre;
varying vec2 vSprite;
varying float vAge;
varying float vOpacity;
varying float vSeed;

#include ../includes/rocks.glsl

float hash(vec2 p)
{
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
}

void main()
{
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    vec2 id = place.w > 0.5 ? place.xz * 7.13 + place.y : place.xz * 977.0;
    float clock = uTime * mix(2.6, 3.8, hash(id)) + hash(id + 5.0) * 40.0;
    float turn = floor(clock);
    float age = fract(clock);
    if(hash(id + turn * 0.731) > 0.20 + uRain * 0.80)
        return;

    vec3 at = place.xyz;
    if(place.w < 0.5)
    {
        // Half of them close by, where they can be seen for what they are
        float box = hash(id + 3.0) < 0.5 ? 13.0 : 38.0;
        vec2 random = vec2(hash(id + turn * 1.37), hash(id.yx + turn * 2.11));
        vec2 flat_ = mod(random * box - cameraPosition.xz, box) - box * 0.5 + cameraPosition.xz;
        vec3 offset = textureLod(uDisplacement[0], flat_ / uTiles[0], 0.0).xyz
            + textureLod(uDisplacement[1], flat_ / uTiles[1], 0.0).xyz;
        at = vec3(flat_.x, 0.0, flat_.y) + offset;
        if(rockDistance(at) < 0.1)
            return;
    }

    vSeed = hash(id + turn * 3.17);
    vAge = age;
    vSprite = position.xy;
    vec4 view = viewMatrix * vec4(at, 1.0);
    float pixel = max(-view.z, 0.1) / uPixelsPerMetre;
    float real = mix(0.040, 0.095, vSeed * vSeed) * (0.75 + 0.4 * uRain);
    float size = max(real, pixel * 1.8);
    vOpacity = min(real / size, 1.0) * mix(1.0, 0.30, smoothstep(5.0, 18.0, -view.z)) * smoothstep(0.8, 2.0, -view.z) * (1.0 - smoothstep(26.0, 42.0, -view.z));

    // Upright, whichever way it is looked at
    vec3 up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
    vec3 side = normalize(cross(up, vec3(0.0, 0.0, 1.0)) + vec3(1e-5, 0.0, 0.0));
    view.xyz += side * position.x * size + up * (position.y * 1.7 - 0.12) * size;
    // Clear of the wave it stands on
    view.z += 0.03;
    gl_Position = projectionMatrix * view;
}
