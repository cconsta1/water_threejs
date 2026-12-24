// Every star down to magnitude 6 is a point of its own, so it stays sharp
attribute vec3 look;            // brightness, colour index, seed

uniform mat3 uCelestial;
uniform float uStars;
uniform float uTime;
uniform float uPixelRatio;

varying vec3 vColor;

#include ../includes/skyMap.glsl

// Black body colour for a B-V index, from blue giants to red ones
vec3 starColor(float index)
{
    vec3 cool = mix(vec3(1.0, 0.94, 0.86), vec3(1.0, 0.68, 0.42), clamp((index - 0.55) / 1.1, 0.0, 1.0));
    return mix(vec3(0.62, 0.76, 1.0), cool, clamp((index + 0.2) / 0.75, 0.0, 1.0));
}

void main()
{
    vec3 direction = position * uCelestial;     // the transpose turns it back
    float height = direction.y;

    // Air near the horizon makes them dance, and dims them
    float restless = mix(0.42, 0.10, smoothstep(0.05, 0.6, height));
    float twinkle = 1.0 + restless * (sin(uTime * (5.0 + look.z * 6.0) + look.z * 80.0) + sin(uTime * (9.0 - look.z * 4.0) + look.z * 31.0)) * 0.7;
    float air = exp(-0.13 / (max(height, 0.0) + 0.055)) * step(0.004, height);
    float light = look.x * twinkle * air * uStars * smoothstep(0.2, 0.95, skyRadiance(direction, 1.0).a);

    // Bright ones spill over more pixels; faint ones only get dimmer
    float size = clamp(1.5 + sqrt(look.x) * 1.15, 1.5, 3.6) * uPixelRatio;
    vColor = mix(vec3(1.0), starColor(look.y), 0.6) * light;

    vec4 clip = projectionMatrix * viewMatrix * vec4(cameraPosition + direction * 100.0, 1.0);
    clip.z = clip.w * 0.99998;
    gl_Position = light > 0.0005 ? clip : vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = size;
}
