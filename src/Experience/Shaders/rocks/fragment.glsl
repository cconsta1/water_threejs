// Limestone from a scan of a real sea cliff, lit by the sun or moon, by the
// sky, and by what the water throws back up
uniform sampler2D uRockColor;
uniform sampler2D uRockNormal;
uniform sampler2D uNoiseMap;
uniform sampler2D uCaustics;
uniform sampler2D uDisplacement[3];
uniform float uTiles[3];
uniform vec3 uKeyDirection;
uniform vec3 uKeyRadiance;
uniform vec3 uSkyIrradiance;
uniform float uClipHeight;

varying vec3 vWorldPosition;
varying vec3 vNormal;
varying vec2 vAtlas;
varying float vOcclusion;
varying float vKeyClear;

#include ../includes/rockShadow.glsl

#define PI 3.14159265359

void main()
{
    if(vWorldPosition.y < uClipHeight)
        discard;

    vec3 p = vWorldPosition;
    vec3 n = normalize(vNormal);
    vec3 N = normalize(texture2D(uRockNormal, vAtlas).xyz * 2.0 - 1.0);
    vec3 toCamera = cameraPosition - p;
    float away = length(toCamera);
    vec3 V = toCamera / away;

    // Up close the scan runs out of detail, so pits and grit take over
    vec2 face = abs(n.y) > 0.65 ? p.xz : vec2(p.x * sign(n.z) - p.z * sign(n.x), p.y);
    float close = 1.0 - smoothstep(9.0, 34.0, away);
    vec3 grit = texture2D(uNoiseMap, face * 0.43).rgb;
    float pits = texture2D(uNoiseMap, face * 0.19 + 0.3).a;
    N = normalize(N + (vec3(grit.r, grit.g, grit.b) - 0.5) * 0.55 * close);
    vec3 L = uKeyDirection;

    // The scan is of a greyer, mossier coast. Cyprus bakes it to cream and
    // ochre, and leaves dry scrub where there was grass.
    vec3 albedo = texture2D(uRockColor, vAtlas).rgb;
    float luminance = dot(albedo, vec3(0.25, 0.60, 0.15));
    float green = smoothstep(0.004, 0.035, albedo.g - max(albedo.r, albedo.b) * 0.98);
    float warmth = texture2D(uNoiseMap, vec2(p.x + p.z, p.y * 1.6) * 0.021).g;
    vec3 stone = mix(vec3(luminance), albedo, 0.75) * mix(vec3(1.10, 1.02, 0.90), vec3(1.30, 0.99, 0.66), smoothstep(0.35, 0.66, warmth));
    stone = 1.12 * pow(stone, vec3(0.66));
    stone *= 1.0 + ((grit.b - 0.5) * 0.7 + (pits - 0.5) * 0.7) * mix(0.35, 1.0, close);
    vec3 scrub = luminance * vec3(1.05, 1.0, 0.52) * 0.9;
    albedo = mix(stone, scrub, green * 0.85);

    // Wet as far up as the swell reaches, with a black band of weed below
    float water = texture2D(uDisplacement[0], p.xz / uTiles[0]).y;
    float ragged = p.y + (texture2D(uNoiseMap, vec2(p.x + p.z, p.y) * 0.06).r - 0.5) * 2.0 + (N.y - 0.3) * 0.25;
    float wet = 1.0 - smoothstep(0.55, 1.35, min(ragged, p.y - water + 0.45));
    float weed = 1.0 - smoothstep(0.10, 0.85, ragged);
    albedo *= mix(1.0, 0.45, wet);
    albedo = mix(albedo, vec3(0.040, 0.036, 0.022) * (0.5 + luminance * 5.0), weed * 0.72);

    float occlusion = pow(clamp(vOcclusion, 0.0, 1.0), 1.25);
    float lit = max(dot(N, L), 0.0) * smoothstep(-0.10, 0.06, dot(n, L));
    if(lit > 0.0)
        lit *= rockShadow(p + n * 0.05, 1.3) * vKeyClear;

    // From above blue, from the side paler, from below the colour of the sea
    float up = N.y * 0.5 + 0.5;
    vec3 light = uKeyRadiance * lit;
    light += uSkyIrradiance * up * (0.35 + 0.65 * up) * occlusion;
    vec3 fallen = uKeyRadiance * vKeyClear * max(L.y, 0.0) + uSkyIrradiance;
    light += fallen * vec3(0.080, 0.105, 0.095) * (1.0 - up) * (0.4 + 0.6 * occlusion);
    // Sunlit stone next to stone is lit by it, and it is warm
    light += uKeyRadiance * vKeyClear * vec3(0.060, 0.047, 0.033) * (0.3 + 0.7 * occlusion) * (1.0 - 0.6 * up);

    // Light off the waves plays over whatever hangs above them
    float low = exp(-max(p.y, 0.0) / 2.8) * clamp(0.62 - N.y, 0.0, 1.0);
    if(low > 0.02 && uKeyRadiance.g > 0.0)
    {
        float play = texture2D(uCaustics, (p.xz + vec2(p.y, -p.y) * 0.8) / uTiles[1]).r;
        light += uKeyRadiance * vKeyClear * max(L.y, 0.0) * max(play - 0.8, 0.0) * low * 0.07;
    }

    vec3 color = albedo / PI * light;

    // Wet stone shines
    vec3 H = normalize(L + V);
    float gloss = mix(10.0, 110.0, wet);
    float fresnel = 0.03 + 0.97 * pow(1.0 - max(dot(normalize(N + n), V), 0.22), 5.0);
    color += uKeyRadiance * lit * pow(max(dot(N, H), 0.0), gloss) * (gloss + 8.0) / 25.0 * mix(0.004, 0.035, wet);
    color += uSkyIrradiance / PI * occlusion * fresnel * mix(0.05, 0.8, wet);

    gl_FragColor = vec4(color, 1.0);
}
