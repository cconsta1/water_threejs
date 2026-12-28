// A falling drop, drawn out along the way it falls while a shutter is open
attribute vec4 seed;
uniform vec3 uTravel;
uniform vec3 uVelocity;
uniform float uRain;
uniform float uTime;
uniform float uPixelsPerMetre;
varying float vOpacity;
varying vec2 vStreak;

const vec3 BOX = vec3(36.0, 18.0, 36.0);

void main()
{
    // Even light rain is many drops. In heavy rain they are bigger too.
    if(seed.w > 0.25 + uRain * 0.75)
    {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        return;
    }
    float chance = fract(seed.w * 57.0);
    // Most drops are small, and small ones fall slower
    float big = chance * chance;
    float pace = 0.62 + 0.55 * big;
    vec3 at = mod(seed.xyz * BOX + uTravel * pace - cameraPosition, BOX) - BOX * 0.5 + cameraPosition;
    // No two fall quite alike in a gust
    vec3 fall = uVelocity * pace + vec3(fract(seed.w * 131.0) - 0.5, 0.0, fract(seed.w * 313.0) - 0.5) * 0.7;
    vec4 a = viewMatrix * vec4(at, 1.0);
    vec4 b = viewMatrix * vec4(at - fall * 0.026, 1.0);

    float away = length(at - cameraPosition);
    float pixel = max(-a.z, 0.1) / uPixelsPerMetre;
    float size = mix(0.0006, 0.0013, big) * (0.8 + 0.4 * uRain);
    // Right in front of the eye they are out of focus: wide, and hardly there
    float blur = 0.0060 * (1.0 - smoothstep(0.8, 4.5, away));
    float wide = max(size + blur, pixel * 0.75);

    vec2 across = b.xy / -b.z - a.xy / -a.z;
    across = normalize(vec2(across.y, -across.x) + 1e-6);
    vec4 view = mix(a, b, position.y);
    view.xy += across * position.x * wide;
    vStreak = position.xy;

    // It comes down in curtains that the wind drives along
    vec2 gust = at.xz * 0.16 - uVelocity.xz * uTime * 0.10;
    float curtain = 0.62 + 0.38 * sin(gust.x + 1.7 * sin(gust.y * 0.8)) * sin(gust.y + 0.6);

    vOpacity = min(size / wide * 4.2, 1.0) * curtain
        * smoothstep(0.5, 1.6, away) * (1.0 - smoothstep(12.0, 18.0, away)) * step(0.0, at.y);
    gl_Position = projectionMatrix * view;
}
