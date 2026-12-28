uniform sampler2D uFoamMap;
uniform vec3 uKeyDirection;
uniform vec3 uKeyRadiance;
uniform vec3 uSkyIrradiance;

varying vec2 vSprite;
varying vec3 vWorld;
varying float vOpacity;
varying float vAge;
varying float vSeed;
varying float vLit;
flat varying float vKind;

#include ../includes/rocks.glsl

void main()
{
    float r = length(vSprite);
    float alpha;
    float thick = 1.0;

    if(vKind < 0.5)
        alpha = 1.0 - smoothstep(0.35, 1.0, r);
    else if(vKind < 1.5)
    {
        // Lace, as torn as the foam on the water, holes opening as it flies.
        // Its outline wanders in and out so that no two are alike.
        vec2 at = vSprite * vec2(0.13, 0.10) + vec2(fract(vSeed * 17.3), fract(vSeed * 71.9));
        float broad = texture2D(uFoamMap, at * 0.7).r;
        float lace = texture2D(uFoamMap, at * 1.6 + 0.3).r * 0.6 + texture2D(uFoamMap, at * 5.3).r * 0.4;
        float body = 1.0 - smoothstep(0.10, 0.95, r + (broad - 0.5) * 0.8);
        float hole = mix(0.12, 0.80, pow(vAge, 0.7));
        float left = lace * 0.95 + body * 0.62 - hole - 0.46;
        alpha = smoothstep(0.0, 0.22, left) * smoothstep(0.0, 0.25, body);
        thick = smoothstep(0.0, 0.6, left);
        alpha *= mix(0.30, 0.80, thick);
    }
    else
    {
        float broad = texture2D(uFoamMap, vSprite * 0.05 + vec2(fract(vSeed * 17.3), fract(vSeed * 71.9)), 5.0).r;
        float body = max(1.0 - r - (broad - 0.5) * 0.3, 0.0);
        alpha = body * body * (3.0 - 2.0 * body);
        thick = 0.3;
    }
    alpha *= vOpacity;

    // Melt into the rock instead of being cut off by it
    if(vKind > 0.5)
        alpha *= smoothstep(-0.10, vKind > 1.5 ? 0.90 : 0.30, rockDistance(vWorld));
    if(alpha < 0.003)
        discard;

    // White water scatters light through itself and is never dark inside.
    // Against the sun it lights up, thin parts most.
    vec3 V = normalize(cameraPosition - vWorld);
    float against = pow(max(dot(-V, uKeyDirection), 0.0), 5.0);
    float shade = 0.5 + 0.5 * dot(vec3(vSprite.x, 0.6, 0.4), vec3(0.3, 0.7, 0.4)) * thick;
    vec3 light = uKeyRadiance * vLit * (mix(0.20, 0.50, shade) + against * mix(0.75, 0.15, thick)) + uSkyIrradiance * 0.85;
    vec3 color = light / 3.14159265 * mix(0.82, 0.94, thick);
    gl_FragColor = vec4(color * alpha, alpha);
}
