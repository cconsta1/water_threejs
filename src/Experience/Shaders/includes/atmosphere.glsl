// ─── Clear-sky gradient ───
// Shared by the sky dome and the ocean's distance haze, so the sea
// dissolves into exactly the colour of the sky behind it and the horizon
// never shows a seam. Analytic and cheap: no scattering integral.

uniform vec3 uZenithColor;
uniform vec3 uSkyColor;
uniform vec3 uHorizonColor;
uniform vec3 uSunGlowColor;

vec3 atmosphere(vec3 direction, vec3 sunDirection)
{
    float y = max(direction.y, 0.0);

    // Mid-blue low down, deepening overhead, washed pale at the rim
    vec3 color = mix(uSkyColor, uZenithColor, smoothstep(0.08, 0.95, y));
    color = mix(color, uHorizonColor, pow(1.0 - y, 9.0));

    // Rayleigh scattering is weakest at right angles to the sun, which is
    // why a Mediterranean sky is darkest and most saturated over there
    float cosSun = dot(direction, sunDirection);
    color *= 0.86 + 0.20 * cosSun * cosSun;

    // Forward (Mie) scattering: a bright aureole hugging the sun
    float forward = max(cosSun, 0.0);
    color += uSunGlowColor * (
        pow(forward, 5.0) * 0.10 +
        pow(forward, 64.0) * 0.38
    );

    return color;
}
