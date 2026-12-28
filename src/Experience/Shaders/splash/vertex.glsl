// One piece of thrown water, on its way since the moment it was thrown
attribute vec4 start;       // where, and when in seconds
attribute vec4 launch;      // velocity, and how long it lasts
attribute vec4 look;        // size in metres, seed, kind, opacity

uniform vec3 uKeyDirection;
uniform vec3 uBreeze;
uniform float uTime;
uniform float uPixelsPerMetre;

varying vec2 vSprite;
varying vec3 vWorld;
varying float vOpacity;
varying float vAge;
varying float vSeed;
varying float vLit;
flat varying float vKind;

#include ../includes/skyMap.glsl
#include ../includes/rockShadow.glsl

void main()
{
    float t = uTime - start.w;
    float age = t / launch.w;
    if(t < 0.0 || age >= 1.0)
    {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        return;
    }

    float seed = look.y;
    float kind = look.z;
    bool sheet = kind > 0.5 && kind < 1.5;
    bool mist = kind > 1.5;

    // Falling through air that slows it down: small drops more than sheets,
    // and mist until it only drifts
    float drag = mist ? 1.9 : sheet ? 0.35 : mix(0.85, 0.30, smoothstep(0.008, 0.035, look.x));
    float fall = mist ? 0.5 : 9.81;
    float slowed = exp(-drag * t);
    float gone = (1.0 - slowed) / drag;
    vec3 air = uBreeze - vec3(0.0, fall / drag, 0.0);
    vec3 centre = start.xyz + air * t + (launch.xyz - air) * gone;
    vec3 velocity = air + (launch.xyz - air) * slowed;

    vec3 view = (viewMatrix * vec4(centre, 1.0)).xyz;
    vec3 flight = mat3(viewMatrix) * velocity;
    float speed = length(flight.xy);
    vec2 along = speed > 0.05 ? flight.xy / speed : vec2(0.0, 1.0);
    float turn = seed * 6.2832;
    if(mist)
        along = vec2(sin(turn), cos(turn));
    vec2 across = vec2(along.y, -along.x);

    float pixel = max(-view.z, 0.1) / uPixelsPerMetre;
    float wide = look.x;
    float high = look.x;
    float opacity = look.w;
    if(mist)
        wide = high = look.x * (1.0 + age * 2.2);
    else if(sheet)
    {
        wide = look.x * (0.55 + age * 1.1);
        high = wide * (1.25 + min(speed * 0.10, 0.9));
    }
    else
    {
        // As long as the way it flies while a shutter is open. Never thinner
        // than a pixel can show, only fainter.
        wide = max(look.x, pixel * 0.65);
        opacity *= min(look.x / wide, 1.0) * 0.75 + 0.25 * min(look.x / wide * 2.0, 1.0);
        high = wide + speed * 0.011;
    }
    view.xy += across * position.x * wide + along * position.y * high;

    vSprite = position.xy;
    vWorld = (inverse(viewMatrix) * vec4(view, 1.0)).xyz;
    vKind = kind;
    vAge = age;
    vSeed = seed;
    float ends = mist ? smoothstep(0.0, 0.18, age) * (1.0 - age) * (1.0 - age) : smoothstep(0.0, 0.04, age) * (1.0 - smoothstep(0.80, 1.0, age));
    // Not across the face of whoever stands right behind it
    vOpacity = opacity * ends * smoothstep(0.6, 2.5, -view.z);
    // One look at the shadow is enough for something this small
    vec4 shaded = uRockShadowMatrix * vec4(centre, 1.0);
    vec3 from = shaded.xyz * 0.5 + 0.5;
    bool outside = any(lessThan(from, vec3(0.0))) || any(greaterThan(from, vec3(1.0)));
    vLit = (outside ? 1.0 : rockLit(from.xy, from.z - 0.0012)) * smoothstep(0.0, 0.7, skyRadiance(uKeyDirection, 3.0).a);

    gl_Position = projectionMatrix * vec4(view, 1.0);
}
