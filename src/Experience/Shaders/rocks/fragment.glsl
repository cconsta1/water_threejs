// Limestone from a scan of a real sea cliff, lit by the sun or moon, by the
// sky, and by what the water throws back up. Up close, where the scan runs
// out, a second scan of weathered limestone is laid over it from three sides.
uniform sampler2D uStone;
uniform sampler2D uStoneRelief;   // RG slope, B height: pits and flakes
uniform sampler2D uStoneCracks;   // the same for joints and broken faces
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
uniform float uRain;

varying vec3 vWorldPosition;
varying vec3 vNormal;
varying vec2 vAtlas;
varying float vOcclusion;
varying float vKeyClear;
varying float vTrust;

#include ../includes/rockShadow.glsl
#include ../includes/skyMap.glsl

#define PI 3.14159265359

// One picture laid on from a side, read only where that side counts for
// something. Nearly everywhere that is one side of the three.
vec3 laid(sampler2D map, vec2 uv, vec2 dx, vec2 dy, float weight)
{
    return weight > 0.0 ? textureGrad(map, uv, dx, dy).rgb : vec3(0.5);
}

// Slope in the world and height, from three sides. `dx` and `dy` are how far
// p moves from one pixel to the next.
vec4 relief(sampler2D map, vec3 p, vec3 dx, vec3 dy, vec3 w)
{
    vec3 x = laid(map, p.zy, dx.zy, dy.zy, w.x);
    vec3 y = laid(map, p.xz, dx.xz, dy.xz, w.y);
    vec3 z = laid(map, p.xy, dx.xy, dy.xy, w.z);
    x.xy = x.xy * 2.0 - 1.0;
    y.xy = y.xy * 2.0 - 1.0;
    z.xy = z.xy * 2.0 - 1.0;
    return vec4(
        vec3(0.0, x.y, x.x) * w.x + vec3(y.x, 0.0, -y.y) * w.y + vec3(z.xy, 0.0) * w.z,
        x.b * w.x + y.b * w.y + z.b * w.z
    );
}

vec3 stoneColor(vec3 p, vec3 dx, vec3 dy, vec3 w)
{
    return laid(uStone, p.zy, dx.zy, dy.zy, w.x) * w.x
        + laid(uStone, p.xz, dx.xz, dy.xz, w.y) * w.y
        + laid(uStone, p.xy, dx.xy, dy.xy, w.z) * w.z;
}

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

    vec3 w = pow(abs(n), vec3(9.0));
    w = max(w / (w.x + w.y + w.z) - 0.04, 0.0);
    w /= w.x + w.y + w.z;
    // Two thirds of the true step keeps the grain crisp
    vec3 dx = dFdx(p) * 0.66;
    vec3 dy = dFdy(p) * 0.66;
    vec3 L = uKeyDirection;

    // The reflection is too small and too broken up to need any of it
    bool mirrored = uClipHeight > -50.0;
    float near = mirrored ? 0.0 : 1.0 - smoothstep(14.0, 60.0, away);

    // Bent a little, so that no line of the pattern runs straight on
    vec3 q = p + (texture2D(uNoiseMap, vec2(p.x + p.z, p.y) * 0.013).rgb - 0.5) * 3.0;
    vec4 cracks = vec4(0.0, 0.0, 0.0, 0.5);
    vec4 pits = cracks;
    vec3 fine = vec3(0.42, 0.35, 0.28);
    if(!mirrored)
    {
        cracks = relief(uStoneCracks, q / 3.9, dx / 3.9, dy / 3.9, w);
        vec4 joints = relief(uStoneCracks, q.zxy / 11.0 + 0.2, dx.zxy / 11.0, dy.zxy / 11.0, w.zxy);
        cracks.xyz += joints.yzx * 0.8;
        cracks.w = mix(cracks.w, joints.w, 0.4);
        if(near > 0.0)
            pits = relief(uStoneRelief, p / 1.7 + 0.31, dx / 1.7, dy / 1.7, w);
        // The same stone at two sizes, one or the other and never a blur of
        // both, so that its marks do not come round again
        float which = texture2D(uNoiseMap, vec2(p.x - p.z, p.y) * 0.045).g + (cracks.w - 0.5) * 0.5;
        which = smoothstep(0.44, 0.56, which);
        vec3 small = which < 1.0 ? stoneColor(p / 2.1, dx / 2.1, dy / 2.1, w) : vec3(0.0);
        vec3 large = which > 0.0 ? stoneColor(p / 4.7 + 0.4, dx / 4.7, dy / 4.7, w) : vec3(0.0);
        fine = mix(small, large, which);
    }

    // Where the scan was stretched over the shape, only the detail is true
    float trust = smoothstep(0.1, 0.8, vTrust);
    N = normalize(mix(n, N, trust));
    N = normalize(N + cracks.xyz * mix(1.9, 1.35, trust) + pits.xyz * 2.6 * near);

    // The scan is of a greyer, mossier coast. Here it is pale limestone,
    // cream where it has broken and grey where it has weathered.
    vec3 scan = mix(vec3(0.105, 0.098, 0.082), texture2D(uRockColor, vAtlas).rgb, trust);
    float luminance = dot(scan, vec3(0.25, 0.60, 0.15));
    float green = smoothstep(0.004, 0.035, scan.g - max(scan.r, scan.b) * 0.98);
    float warmth = texture2D(uNoiseMap, vec2(p.x + p.z, p.y * 1.6) * 0.021).g;
    vec3 stone = mix(vec3(luminance), scan, 0.55) * mix(vec3(1.06, 1.02, 0.95), vec3(1.22, 1.01, 0.76), smoothstep(0.38, 0.68, warmth));
    stone = 1.30 * pow(stone, vec3(0.62));
    stone *= mix(vec3(1.0), fine / vec3(0.42, 0.35, 0.28), mirrored ? 0.0 : 0.62);

    // Dust and shade settle in what is hollow, and edges are rubbed pale
    float hollow = (cracks.w - 0.5) * 0.9 + (pits.w - 0.5) * 0.45 * near;
    stone *= clamp(1.0 + hollow * 0.95, 0.40, 1.40);
    vec3 scrub = luminance * vec3(1.05, 1.0, 0.52) * 0.9;
    vec3 albedo = mix(stone, scrub, green * 0.70);

    // Wet as far up as the swell reaches, with a black band of weed below
    float water = texture2D(uDisplacement[0], p.xz / uTiles[0]).y;
    float ragged = p.y - hollow * 0.7 + (texture2D(uNoiseMap, vec2(p.x + p.z, p.y) * 0.06).r - 0.5) * 2.0 + (N.y - 0.3) * 0.25;
    float wet = 1.0 - smoothstep(0.55, 1.35, min(ragged, p.y - water + 0.45));
    // Rain darkens what it can fall on, and runs down the rest in streaks
    if(uRain > 0.0)
    {
        float runs = texture2D(uNoiseMap, vec2((p.x + p.z) * 0.16, p.y * 0.018)).r;
        wet = max(wet, min(uRain * 1.6, 1.0) * clamp(0.35 + n.y * 0.7 + (runs - 0.5) * 1.8, 0.0, 0.85));
    }
    float weed = 1.0 - smoothstep(0.10, 0.85, ragged);
    albedo *= mix(1.0, 0.45, wet);
    albedo = mix(albedo, vec3(0.040, 0.036, 0.022) * (0.5 + luminance * 5.0), weed * 0.72);

    float occlusion = pow(clamp(vOcclusion, 0.0, 1.0), 1.25) * clamp(1.0 + hollow * 0.9, 0.35, 1.0);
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
    // Films of water lie in the hollows and break up over the grain
    float film = wet * clamp(0.62 - hollow * 1.1, 0.12, 1.0);
    float gloss = mix(10.0, 90.0, film);
    float fresnel = 0.03 + 0.97 * pow(1.0 - max(dot(normalize(N + n), V), 0.22), 5.0);
    color += uKeyRadiance * lit * pow(max(dot(N, H), 0.0), gloss) * (gloss + 8.0) / 25.0 * mix(0.004, 0.030, film);
    color += uSkyIrradiance / PI * occlusion * fresnel * mix(0.05, 0.62, film);

    // Rain in between draws a grey veil over them
    if(uRain > 0.0)
    {
        vec3 veil = skyRadiance(normalize(vec3(-V.x, 0.03, -V.z)), 4.0).rgb;
        color = mix(color, veil, 1.0 - exp(-away * uRain * 0.0055));
    }

    gl_FragColor = vec4(color, 1.0);
}
