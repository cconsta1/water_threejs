// Clear water over sand. The view ray is bent through the surface down to
// the bed, the bed is lit by sunlight that came down through the same water,
// and both trips are filtered by absorption. The colour of the sea is the
// result; nothing here is painted turquoise.
uniform sampler2D uDisplacement[3];
uniform sampler2D uDerivative[3];
uniform float uTiles[3];
uniform float uWaveTexels;
uniform float uSlopeVariance[3];
uniform sampler2D uCaustics;
uniform sampler2D uNoiseMap;

uniform vec3 uSunDirection;
uniform vec3 uSunRadiance;
uniform vec3 uSkyIrradiance;

uniform sampler2D uRockMap;
uniform vec4 uRockArea;
uniform sampler2D uRockMirror;
uniform mat4 uRockMirrorMatrix;

uniform float uTime;
uniform vec2 uHorizonFade;
uniform float uDepthMin;
uniform float uDepthSlope;
uniform float uSeagrass;
uniform vec3 uAbsorption;
uniform vec3 uDeepColor;
uniform vec3 uSandColor;
uniform vec3 uSeagrassColor;

varying vec3 vWorldPosition;
varying vec2 vSurface;
varying float vHeight;
varying float vSunClear;   // how much of the sun the clouds let through

#include ../includes/skyMap.glsl

#define PI 3.14159265359

float seabedDepth(vec2 xz)
{
    float undulation = texture2D(uNoiseMap, xz * 0.0021 + 0.13).r * 2.0 - 1.0;
    float reach = length(xz * vec2(0.8, 1.0));
    return max(uDepthMin + reach * uDepthSlope + undulation * (1.6 + reach * 0.06), 0.9);
}

// Height of the rock, distance to its waterline, softened height
vec3 rockAt(vec2 xz)
{
    vec2 uv = (xz - uRockArea.xy) / uRockArea.z + 0.5;
    vec2 edge = min(uv, 1.0 - uv);
    if(min(edge.x, edge.y) <= 0.0)
        return vec3(-50.0, 60.0, -3.0);
    return textureLod(uRockMap, uv, 0.0).rgb;
}

// Shadow of the stacks on the water, by walking the height map to the sun
float rockShadow(vec3 p)
{
    float light = 1.0;
    float t = 0.9;
    for(int i = 0; i < 18; i++)
    {
        vec3 q = p + uSunDirection * t;
        if(q.y > 14.0 || light < 0.02)
            break;
        vec3 rock = rockAt(q.xz);
        float blur = 0.7 + t * 0.03;
        light = min(light, 1.0 - smoothstep(-blur, blur, rock.z - q.y));
        t += max(rock.y * 0.9, 0.75 + t * 0.02);
    }
    return light;
}

// Smith masking for a rough sea, for one direction
float masking(float cosine, float alpha)
{
    float a2 = alpha * alpha;
    return 2.0 * cosine / (cosine + sqrt(a2 + (1.0 - a2) * cosine * cosine));
}

void main()
{
    vec3 toCamera = cameraPosition - vWorldPosition;
    float viewDistance = length(toCamera);
    vec3 V = toCamera / viewDistance;
    vec3 L = uSunDirection;
    vec2 xz = vWorldPosition.xz;

    // Surface slope, summed over the three tiles
    vec4 d0 = texture2D(uDerivative[0], vSurface / uTiles[0]);
    vec4 d1 = texture2D(uDerivative[1], vSurface / uTiles[1]);
    vec4 d2 = texture2D(uDerivative[2], vSurface / uTiles[2]);
    vec4 d = d0 + d1 + d2;
    vec2 slope = d.xy / max(1.0 + d.zw, 0.35);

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

    vec3 rock = rockAt(xz);
    // Nothing further out than the longest shadow can be in it
    float longest = 14.0 * length(L.xz) / max(L.y, 0.02);
    float sunlit = rock.y < min(longest, 50.0) ? rockShadow(vec3(xz.x, max(vWorldPosition.y, 0.0), xz.y)) : 1.0;

    // Average reflectance of a rough sea (Bruneton 2010)
    float fresnel = 0.02 + 0.98 * pow(1.0 - NdotV, 5.0 * exp(-2.69 * alpha)) / (1.0 + 22.7 * pow(alpha, 1.5));

    // Reflected sky. At a distance the facets in view lean towards the
    // viewer, so they mirror sky from higher up than a flat sea would.
    vec3 R = reflect(-V, N);
    // Rays that would dip below the horizon meet another wave; bend them up
    // smoothly to stand in for it.
    R.y = 0.5 * (R.y + sqrt(R.y * R.y + 0.012)) + sqrt(lost) * 1.0 * (1.0 - NdotV);
    R = normalize(R);
    vec3 reflection = skyRadiance(R, clamp(log2(alpha * 160.0), 0.0, 6.0)).rgb;

    // The stacks, where the reflected ray really does run into one
    float reach = 0.0;
    float nearest = rock.y;
    vec2 heading = normalize(R.xz + vec2(1e-5));
    for(int i = 0; i < 6 && nearest > 0.2 && reach < 45.0; i++)
    {
        reach += max(nearest, 0.4);
        nearest = min(nearest, rockAt(xz + heading * reach).y);
    }
    float meets = 1.0 - smoothstep(0.6, 3.0, nearest);
    if(meets > 0.0)
    {
        float climb = max(reach, 1.5) / max(length(R.xz), 0.2);
        vec4 mirrored = uRockMirrorMatrix * vec4(vWorldPosition.x + R.x * climb, R.y * climb, vWorldPosition.z + R.z * climb, 1.0);
        vec2 uv = mirrored.xy / max(mirrored.w, 0.01);
        vec4 stack = textureLod(uRockMirror, uv, clamp(log2(alpha * 90.0), 0.0, 5.0));
        vec2 edge = smoothstep(vec2(0.0), vec2(0.03), min(uv, 1.0 - uv));
        reflection = mix(reflection, stack.rgb / max(stack.a, 0.01), clamp(stack.a, 0.0, 1.0) * edge.x * edge.y * meets);
    }

    // Down to the bed
    float bedDepth = seabedDepth(xz);
    float column = max(min(bedDepth, -rock.x) + vWorldPosition.y, 0.06);
    // The finest ripples bend light too fast to resolve; calm them slightly
    vec3 T = refract(-V, normalize(mix(vec3(0.0, 1.0, 0.0), N, 0.8)), 0.75);
    float path = column / max(-T.y, 0.2);
    vec3 through = exp(-uAbsorption * path);

    float sunDown = sqrt(1.0 - (1.0 - L.y * L.y) * 0.5625);
    vec3 sunEntering = uSunRadiance * max(L.y, 0.0) * 0.96 * sunlit;
    vec3 daylight = sunEntering + uSkyIrradiance;
    vec3 body = uDeepColor * daylight;
    vec3 water = body;

    if(path < 90.0)
    {
        vec2 bed = xz + T.xz * path;
        vec3 bedRock = rockAt(bed);
        float depth = max(min(seabedDepth(bed), -bedRock.x), 0.06);

        vec2 sunShift = L.xz / max(L.y, 0.12) * 0.7;
        vec2 entry = bed + sunShift * min(depth, 12.0);
        float blur = abs(log2(clamp(depth, 0.8, 40.0) / 4.0));
        float caustic = textureLod(uCaustics, entry / uTiles[1], blur * 0.9 + log2(max(footprint * 14.0, 1.0))).r;
        // The pattern is strongest where the light is focused
        caustic = mix(1.0, caustic, exp(-depth * 0.045) * smoothstep(0.1, 1.6, depth));

        vec3 sandNoise = texture2D(uNoiseMap, bed * 0.055).rgb;
        float patches = texture2D(uNoiseMap, bed * 0.0125 + 0.4).r;
        vec3 albedo = uSandColor * (0.70 + 0.62 * sandNoise.b) * (0.72 + 0.56 * patches);

        float meadow = texture2D(uNoiseMap, bed * 0.0065 + 0.5).g + (sandNoise.g - 0.5) * 0.28;
        meadow = smoothstep(0.55, 0.62, meadow) * smoothstep(3.2, 5.5, depth) * uSeagrass;
        albedo = mix(albedo, uSeagrassColor * (0.6 + sandNoise.g), meadow);

        // Boulders and rubble around the feet of the stacks
        float stone = smoothstep(3.6, 0.6, bedRock.y + (sandNoise.g - 0.5) * 7.0);
        albedo = mix(albedo, vec3(0.115, 0.105, 0.075) * (0.5 + sandNoise.b), stone);

        vec3 downSun = exp(-uAbsorption * depth / sunDown);
        vec3 downSky = exp(-uAbsorption * depth * 1.2);
        vec3 bedLight = sunEntering * caustic * downSun + uSkyIrradiance * downSky;

        water = albedo / PI * bedLight * through + body * (1.0 - through);
    }

    // Sun shining through the thin tops of waves between it and the viewer
    vec3 flatSun = normalize(vec3(L.x, 0.0001, L.z));
    float behind = pow(max(dot(-V, flatSun), 0.0), 4.0) * sqrt(max(1.0 - L.y, 0.0));
    float thin = clamp(vHeight * 1.1 + 0.12, 0.0, 1.2) * clamp(length(slope) * 3.0, 0.0, 1.0);
    water += uSunRadiance * sunlit * vec3(0.006, 0.060, 0.052) * thin * (0.15 + behind) * exp(-viewDistance * 0.006);

    // Sun glitter
    vec3 H = normalize(L + V);
    float NdotH = max(dot(N, H), 0.0);
    float NdotL = max(dot(N, L), 0.0);
    float a2 = alpha * alpha;
    float spread = NdotH * NdotH * (a2 - 1.0) + 1.0;
    float distribution = a2 / (PI * spread * spread);
    float glint = 0.02 + 0.98 * pow(1.0 - max(dot(V, H), 0.0), 5.0);
    float geometry = masking(NdotV, alpha) * masking(max(NdotL, 0.02), alpha);
    vec3 glitter = uSunRadiance * sunlit * glint * distribution * geometry / (4.0 * NdotV) * step(0.001, NdotL);
    glitter *= vSunClear;

    vec3 color = mix(water, reflection, clamp(fresnel, 0.0, 1.0)) + glitter;

    // Foam: whitecaps left behind by folding crests, and the wash that rises
    // and drains around the stacks
    float whitecap = texture2D(uDisplacement[0], vSurface / uTiles[0]).a * 0.9
        + texture2D(uDisplacement[1], vSurface / uTiles[1]).a * 0.55;
    whitecap *= smoothstep(0.42, 0.66, texture2D(uNoiseMap, xz * 0.0035).r + vHeight * 0.18);

    float wash = 0.0;
    if(rock.y < 14.0)
    {
        float surge = clamp(vHeight * 0.9 + 0.5, 0.0, 1.5);
        float lace = texture2D(uNoiseMap, xz * 0.028 + uTime * 0.004).r;
        wash = exp(-max(rock.y, 0.0) / (0.55 + surge * 1.5)) * (0.55 + 0.65 * surge);
        wash += smoothstep(0.50, 0.74, lace + 0.10 * surge) * exp(-max(rock.y, 0.0) / 4.6) * 0.62;
    }

    float cover = clamp(whitecap + wash, 0.0, 1.0);
    if(cover > 0.01)
    {
        vec2 drift = vSurface + slope * 0.3;
        float net = texture2D(uNoiseMap, drift * 0.19 + uTime * vec2(0.004, -0.003)).a;
        net = mix(net, texture2D(uNoiseMap, drift * 0.067 - uTime * 0.002).a, 0.42);
        float foam = smoothstep(1.06 - cover, 1.50 - cover, net + 0.16) * smoothstep(0.0, 0.10, cover);
        // Froth is lumpy: older patches are thinner and hold small shadows
        float froth = texture2D(uNoiseMap, drift * 0.53).a * 0.6 + texture2D(uNoiseMap, drift * 1.9).a * 0.4;
        foam *= mix(0.55, 1.0, smoothstep(0.22, 0.62, froth + cover * 0.12));
        // Bubbles just under the surface, seen as a pale milky green
        vec3 milk = daylight / PI * vec3(0.20, 0.42, 0.40);
        color = mix(color, milk, cover * 0.30);
        vec3 lit = (uSunRadiance * sunlit * max(dot(normalize(vec3(-slope.x, 1.6, -slope.y)), L), 0.0) + uSkyIrradiance) / PI;
        color = mix(color, lit * (0.50 + 0.42 * froth), foam * 0.94);
    }

    // Air between here and there takes on the colour of the sky behind it
    vec3 haze = skyRadiance(normalize(vec3(-V.x, 0.012, -V.z)), 4.0).rgb;
    float fog = 1.0 - exp(-viewDistance / 16000.0);
    fog = max(fog, smoothstep(uHorizonFade.x, uHorizonFade.y, viewDistance));
    color = mix(color, haze, fog);

    gl_FragColor = vec4(color, 1.0);

    #include <tonemapping_fragment>
    #include <colorspace_fragment>
}
