// Clear coastal water. The surface mirrors the sky and the rocks, light goes
// down to the pebbles and comes back green, and foam lies on top of it all.
uniform sampler2D uDisplacement[3];
uniform sampler2D uDerivative[3];
uniform float uTiles[3];
uniform float uWaveTexels;
uniform float uSlopeVariance[3];
uniform sampler2D uCaustics;
uniform sampler2D uNoiseMap;
uniform sampler2D uPebbles;
uniform sampler2D uFoamMap;
uniform float uFoamTile;

uniform vec3 uKeyDirection;
uniform vec3 uKeyRadiance;
uniform vec3 uSkyIrradiance;

uniform sampler2D uRockMirror;
uniform mat4 uRockMirrorMatrix;

uniform float uWashTexel;
uniform float uSparkle;
uniform float uTime;
uniform vec2 uHorizonFade;
uniform float uDepthMin;
uniform float uDepthSlope;
uniform vec3 uAbsorption;
uniform vec3 uDeepColor;
uniform vec3 uSeagrassColor;
uniform float uVisibility;
uniform float uRain;
uniform vec4 uFlash;            // lightning: strength, bearing

varying vec3 vWorldPosition;
varying vec2 vSurface;
varying float vHeight;
varying float vKeyClear;

#include ../includes/skyMap.glsl
#include ../includes/rocks.glsl
#include ../includes/rockShadow.glsl
#include ../includes/wash.glsl

#define PI 3.14159265359

float seabedDepth(vec2 xz)
{
    float undulation = texture2D(uNoiseMap, xz * 0.0031 + 0.13).r * 2.0 - 1.0;
    float reach = length(xz * vec2(0.8, 1.0));
    return max(uDepthMin + reach * uDepthSlope + undulation * (0.9 + reach * 0.05), 0.8);
}

// Rings spreading from raindrops, one to a cell at a time
vec2 rainRings(vec2 p, float time)
{
    vec2 total = vec2(0.0);
    for(int j = 0; j <= 1; j++)
        for(int i = 0; i <= 1; i++)
        {
            vec2 id = floor(p - 0.5) + vec2(float(i), float(j));
            vec3 h = fract(sin(vec3(dot(id, vec2(127.1, 311.7)), dot(id, vec2(269.5, 183.3)), dot(id, vec2(419.2, 371.9)))) * 43758.5453);
            float clock = time * 1.5 + h.z;
            float age = fract(clock);
            // Somewhere else every time, and only as many as it rains
            vec2 spot = fract(h.xy + floor(clock) * vec2(0.754, 0.569));
            if(fract(h.z * 7.0 + floor(clock) * 0.618) > uRain * 1.2)
                continue;
            vec2 d = p - id - 0.25 - spot * 0.5;
            float r = length(d);
            float ring = (r - age * 0.55) * 24.0;
            total += d / max(r, 0.01) * sin(ring) * exp(-ring * ring * 0.09) * (1.0 - age) * (1.0 - age);
        }
    return total;
}

// Smith masking for a rough sea, for one direction
float masking(float cosine, float alpha)
{
    float a2 = alpha * alpha;
    return 2.0 * cosine / (cosine + sqrt(a2 + (1.0 - a2) * cosine * cosine));
}

// Pebbles with patches of sand between them, and meadows of Posidonia where
// it is deep enough for them
vec3 bedColor(vec2 p, float depth, float rock, float lod)
{
    vec4 broad = texture2D(uNoiseMap, p * 0.0125 + 0.4);
    vec3 grain = texture2D(uNoiseMap, p * 0.055).rgb;

    // The same stones laid twice, turned, so that the tile does not show
    vec3 one = textureLod(uPebbles, p / 2.6, lod).rgb;
    vec3 two = textureLod(uPebbles, mat2(0.80, 0.60, -0.60, 0.80) * p / 4.1 + 0.37, lod - 0.65).rgb;
    vec3 pebbles = mix(one, two, smoothstep(0.46, 0.54, broad.g + (grain.g - 0.5) * 0.3));
    pebbles = pow(pebbles, vec3(1.9)) * vec3(1.75, 1.66, 1.50);

    vec3 sand = vec3(0.60, 0.53, 0.41) * (0.74 + 0.52 * grain.b);
    vec3 color = mix(pebbles, sand, smoothstep(0.46, 0.62, broad.r + (grain.g - 0.5) * 0.25) * 0.85);

    float meadow = texture2D(uNoiseMap, p * 0.0065 + 0.5).g + (grain.g - 0.5) * 0.28;
    meadow = smoothstep(0.54, 0.62, meadow) * smoothstep(3.0, 5.0, depth);
    color = mix(color, uSeagrassColor * (0.5 + grain.g), meadow * 0.85);

    // Boulders and weed around the feet of the rocks
    float stone = smoothstep(2.8, 0.2, rock + (grain.g - 0.5) * 5.0);
    return mix(color, vec3(0.105, 0.095, 0.062) * (0.4 + 1.2 * grain.b), stone * 0.85);
}

void main()
{
    vec3 toCamera = cameraPosition - vWorldPosition;
    float viewDistance = length(toCamera);
    vec3 V = toCamera / viewDistance;
    vec3 L = uKeyDirection;
    vec2 xz = vWorldPosition.xz;

    // Surface slope, summed over the three tiles
    vec4 d = texture2D(uDerivative[0], vSurface / uTiles[0])
        + texture2D(uDerivative[1], vSurface / uTiles[1])
        + texture2D(uDerivative[2], vSurface / uTiles[2]);
    vec2 slope = d.xy / max(1.0 + d.zw, 0.35);

    // Ripples from whatever has touched the water
    vec2 washAt = washUv(xz);
    float within = washWithin(washAt);
    vec4 wash = vec4(0.0);
    if(within > 0.0)
    {
        wash = textureLod(uWashMap, washAt, 0.0) * within;
        float cell = uWashTexel * uWashArea.z * 2.0;
        slope += within * vec2(
            textureLod(uWashMap, washAt + vec2(uWashTexel, 0.0), 0.0).r - textureLod(uWashMap, washAt - vec2(uWashTexel, 0.0), 0.0).r,
            textureLod(uWashMap, washAt + vec2(0.0, uWashTexel), 0.0).r - textureLod(uWashMap, washAt - vec2(0.0, uWashTexel), 0.0).r
        ) / cell;
    }

    float hit = uRain > 0.0 ? uRain * (1.0 - smoothstep(10.0, 38.0, viewDistance)) : 0.0;
    vec2 rings = vec2(0.0);
    if(hit > 0.0)
        rings = (rainRings(xz * 3.1, uTime) + rainRings(xz.yx * 4.7 + 9.3, uTime * 1.13).yx) * 0.42 * smoothstep(0.0, 0.3, hit);
    slope += rings;

    // Waves smaller than a pixel vanish from the slope but still scatter
    // light, so what the filtering removed comes back as roughness
    vec2 across = dFdx(vSurface);
    vec2 along = dFdy(vSurface);
    float major = max(length(across), length(along));
    float minor = min(length(across), length(along));
    float footprint = max(minor, major / 8.0);
    float lost = 0.0;
    for(int i = 0; i < 3; i++)
        lost += uSlopeVariance[i] * clamp(log2(max(footprint * uWaveTexels / uTiles[i], 1.0)) / 5.0, 0.0, 1.0);

    // Rain roughens all of it
    lost += uRain * 0.004;

    vec3 N = normalize(vec3(-slope.x, 1.0, -slope.y));

    // Where the normal still swings between neighbouring pixels, blur what
    // it reflects instead of letting it sparkle
    vec3 swingX = dFdx(N);
    vec3 swingY = dFdy(N);
    float swing = min(0.30 * (dot(swingX, swingX) + dot(swingY, swingY)), 0.09);
    float alpha = sqrt(0.0009 + 2.0 * lost + swing);

    // Facets turned away from the viewer cannot be seen
    float facing = dot(N, V);
    N = normalize(N + V * max(0.02 - facing, 0.0));
    float NdotV = max(dot(N, V), 0.02);

    vec3 surface = vec3(xz.x, max(vWorldPosition.y, 0.0), xz.y);
    float keyed = uKeyRadiance.g > 1e-5 ? vKeyClear : 0.0;
    if(keyed > 0.0)
        keyed *= rockShadow(vWorldPosition, 2.5);
    vec3 key = uKeyRadiance * keyed;

    // Average reflectance of a rough sea (Bruneton 2010)
    float fresnel = clamp(0.02 + 0.98 * pow(1.0 - NdotV, 5.0 * exp(-2.69 * alpha)) / (1.0 + 22.7 * pow(alpha, 1.5)), 0.0, 1.0);

    // Reflected sky. At a distance the facets in view lean towards the
    // viewer, so they mirror sky from higher up than a flat sea would.
    vec3 R = reflect(-V, N);
    // Rays that would dip below the horizon meet another wave; bend them up
    // smoothly to stand in for it.
    R.y = 0.5 * (R.y + sqrt(R.y * R.y + 0.012)) + sqrt(lost) * (1.0 - NdotV);
    R = normalize(R);
    vec3 reflection = skyRadiance(R, clamp(log2(alpha * 160.0), 0.0, 6.0)).rgb;

    // The rocks, where the reflected ray really does run into them
    if(rockAhead(surface, R))
    {
        float t = 0.3;
        float nearest = 1.0;
        for(int i = 0; i < 9; i++)
        {
            float gap = rockDistance(surface + R * t);
            nearest = min(nearest, gap / (0.25 + t * (0.04 + alpha * 0.5)));
            if(gap < 0.15 || t > 60.0)
                break;
            t += gap * 0.95;
        }
        float meets = 1.0 - smoothstep(0.0, 1.0, nearest);
        if(meets > 0.0)
        {
            vec4 mirrored = uRockMirrorMatrix * vec4(xz.x + R.x * t, R.y * t, xz.y + R.z * t, 1.0);
            vec2 uv = mirrored.xy / max(mirrored.w, 0.01);
            vec4 stone = textureLod(uRockMirror, uv, clamp(log2(alpha * 90.0), 0.0, 5.0));
            vec2 edge = smoothstep(vec2(0.0), vec2(0.03), min(uv, 1.0 - uv));
            reflection = mix(reflection, stone.rgb / max(stone.a, 0.01), clamp(stone.a, 0.0, 1.0) * edge.x * edge.y * meets);
        }
    }

    // Lightning leaves a broken streak on the water below it
    if(uFlash.x > 0.0)
    {
        float aside = atan(R.x, -R.z) - uFlash.y;
        aside -= 6.28318530718 * floor(aside / 6.28318530718 + 0.5);
        reflection += uSkyIrradiance / PI * uFlash.x * exp(-aside * aside * 45.0) * exp(-R.y * 3.0) * (0.35 + 0.9 * uFlash.z);
    }

    // Foam. Whitecaps left behind by crests that fold over, and the wash
    // around the rocks. `cover` is the share of the water it should hide.
    float whitecap = texture2D(uDisplacement[0], vSurface / uTiles[0]).a * 0.95
        + texture2D(uDisplacement[1], vSurface / uTiles[1]).a * 0.55;
    whitecap *= smoothstep(0.40, 0.64, texture2D(uNoiseMap, xz * 0.0035).r + vHeight * 0.18);
    float around = 0.0;
    float aerated = 0.0;
    if(within > 0.0)
    {
        around = mix(wash.b, texture2D(uWashMap, washAt).b * within, 0.6);
        aerated = textureLod(uWashMap, washAt, 3.5).b * within;
    }
    float cover = clamp(whitecap * 1.0 + around, 0.0, 1.0);

    // Down to the bed. The finest ripples bend light too fast to follow.
    vec3 T = refract(-V, normalize(mix(vec3(0.0, 1.0, 0.0), N, 0.8)), 0.75);
    float path = max(seabedDepth(xz) + vWorldPosition.y, 0.06) / max(-T.y, 0.2);
    vec3 through = exp(-uAbsorption * path);

    float keyDown = sqrt(1.0 - (1.0 - L.y * L.y) * 0.5625);
    vec3 keyEntering = key * max(L.y, 0.0) * 0.96;
    vec3 body = uDeepColor * (keyEntering + uSkyIrradiance);
    vec3 water = body;

    if(path < 70.0)
    {
        vec2 below = xz + T.xz * path;
        float depth = max(seabedDepth(below), 0.06);

        vec2 entry = below + L.xz / max(L.y, 0.12) * 0.7 * min(depth, 12.0);
        float blur = abs(log2(clamp(depth, 0.8, 40.0) / 4.0));
        float caustic = textureLod(uCaustics, entry / uTiles[1], blur * 0.9 + log2(max(footprint * 14.0, 1.0))).r;
        caustic = mix(1.0, caustic, exp(-depth * 0.045) * smoothstep(0.1, 1.6, depth));

        float lod = log2(max(max(major, minor) * 0.45 * 1024.0 / 2.6, 1.0));
        vec3 albedo = bedColor(below, depth, rockDistance(vec3(below.x, -depth, below.y)), lod);
        vec3 bedLight = keyEntering * caustic * exp(-uAbsorption * depth / keyDown) + uSkyIrradiance * exp(-uAbsorption * depth * 1.2);
        water = albedo / PI * bedLight * through + body * (1.0 - through);
    }

    // Light shining through the thin tops of waves
    vec3 flatKey = normalize(vec3(L.x, 0.0001, L.z));
    float behind = pow(max(dot(-V, flatKey), 0.0), 4.0) * sqrt(max(1.0 - L.y, 0.0));
    float thin = clamp(vHeight * 1.1 + 0.12, 0.0, 1.2) * clamp(length(slope) * 3.0, 0.0, 1.0);
    water += key * vec3(0.005, 0.052, 0.046) * thin * (0.15 + behind) * exp(-viewDistance * 0.006);

    // Bubbles still under the surface turn the water milky
    vec3 daylight = keyEntering + uSkyIrradiance;
    float milky = clamp(aerated * 1.1 + cover * 0.35, 0.0, 1.0);
    water = mix(water, daylight / PI * vec3(0.17, 0.42, 0.40), milky * 0.55);

    // Glitter
    vec3 H = normalize(L + V);
    float NdotH = max(dot(N, H), 0.0);
    float NdotL = max(dot(N, L), 0.0);
    float a2 = alpha * alpha;
    float spread = NdotH * NdotH * (a2 - 1.0) + 1.0;
    float distribution = a2 / (PI * spread * spread);
    float glint = 0.02 + 0.98 * pow(1.0 - max(dot(V, H), 0.0), 5.0);
    float geometry = masking(NdotV, alpha) * masking(max(NdotL, 0.02), alpha);
    vec3 glitter = key * glint * distribution * geometry / (4.0 * NdotV) * step(0.001, NdotL);

    vec3 color = mix(water, reflection, fresnel) + glitter;

    if(cover > 0.004)
    {
        // The texture is ranked: a share `cover` of it lies above 1 - cover.
        // Two layers slide over each other, so no patch keeps its shape.
        vec2 lying = (vSurface + (slope - rings * 0.85) * 0.35) / uFoamTile;
        float lace = texture2D(uFoamMap, lying + uTime * vec2(0.0011, -0.0007)).r;
        float torn = texture2D(uFoamMap, mat2(0.6, 0.8, -0.8, 0.6) * lying * 0.43 - uTime * 0.0009).r;
        float height = lace * 0.68 + torn * 0.32;
        height = smoothstep(0.06, 0.94, height);
        // Its edges are eaten into by smaller lace, and that by bubbles
        float small = texture2D(uFoamMap, mat2(0.28, 0.96, -0.96, 0.28) * lying * 2.9 + 0.2).r;
        float bubbles = texture2D(uFoamMap, lying * 9.7).r;
        height += (small - 0.5) * 0.42 + (bubbles - 0.5) * 0.20;

        float excess = height - (1.0 - cover);
        float soft = 0.16 + 0.24 * smoothstep(0.02, 0.25, footprint);
        float foam = smoothstep(-soft * 0.4, soft, excess);
        // Far away the lace is finer than a pixel, and only its share counts
        foam = mix(foam, cover * cover, smoothstep(0.10, 0.60, footprint));
        float thick = smoothstep(0.0, 0.55, excess);

        vec2 tilt = vec2(dFdx(height), dFdy(height));
        vec3 F = normalize(vec3(-slope.x, 1.3, -slope.y));
        float shade = clamp(dot(F, L) * 0.85 + 0.15 - (tilt.x + tilt.y) * 0.4, 0.0, 1.0);
        vec3 white = (key * shade + uSkyIrradiance * 0.92) / PI * mix(0.62, 0.93, thick) * (0.80 + 0.20 * bubbles);
        color = mix(color, white, foam * mix(0.45, 0.96, thick));
    }

    // On dark nights the plankton in torn water give off a little light
    if(uSparkle > 0.0 && wash.a > 0.01)
    {
        float cells = texture2D(uFoamMap, vSurface * 0.9 + 0.3).r;
        color += vec3(0.010, 0.16, 0.30) * wash.a * wash.a * smoothstep(0.55, 1.0, cells) * uSparkle * (1.0 - fresnel);
    }

    // Air between here and there takes on the colour of the sky behind it
    vec3 haze = skyRadiance(normalize(vec3(-V.x, 0.012, -V.z)), 4.0).rgb;
    float fog = 1.0 - exp(-viewDistance * (1.0 / uVisibility + uRain * 0.0055));
    fog = max(fog, smoothstep(uHorizonFade.x, uHorizonFade.y, viewDistance));
    color = mix(color, haze, fog);

    gl_FragColor = vec4(color, 1.0);
}
