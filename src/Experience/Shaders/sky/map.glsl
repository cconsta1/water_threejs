// Renders the sky into a map of the upper hemisphere: sunlight and moonlight
// scattered through a Rayleigh, Mie and ozone atmosphere, then a ray march
// through a slab of cumulus. The sun keeps lighting the high air after it
// has set, which is all that twilight is.
precision highp sampler3D;

uniform sampler2D uNoiseMap;
uniform sampler3D uCloudNoise;
uniform vec3 uSunDirection;
uniform vec3 uMoonDirection;
uniform vec3 uKeyDirection;    // whichever of the two is lighting the sea
uniform vec3 uKeyRadiance;     // at sea level, after the atmosphere
uniform vec3 uSkyIrradiance;
uniform float uSunIrradiance;  // above the atmosphere
uniform float uMoonIrradiance;
uniform float uCoverage;
uniform vec2 uWind;
uniform float uJitter;
uniform float uOvercast;       // how much of the sky a closed sheet covers
uniform float uDark;           // how heavy it is with rain

varying vec2 vUv;

#define PI 3.14159265359
#define EARTH 6360000.0
#define ATMOSPHERE 6420000.0

const vec3 RAYLEIGH = vec3(5.8, 13.5, 33.1) * 1e-6;
const vec3 OZONE = vec3(0.65, 1.88, 0.085) * 1e-6;
const float MIE = 5.0e-6;

const float CLOUD_BASE = 950.0;
const float CLOUD_TOP = 2500.0;

float henyeyGreenstein(float cosine, float g)
{
    float g2 = g * g;
    return (1.0 - g2) / (4.0 * PI * pow(1.0 + g2 - 2.0 * g * cosine, 1.5));
}

// Rayleigh, Mie and ozone density at an altitude
vec3 airDensity(float altitude)
{
    return vec3(
        exp(-altitude / 8000.0),
        exp(-altitude / 1200.0),
        max(0.0, 1.0 - abs(altitude - 25000.0) / 15000.0)
    );
}

vec3 extinction(vec3 depth)
{
    return RAYLEIGH * depth.x + vec3(MIE * 1.1) * depth.y + OZONE * depth.z;
}

float sphereExit(vec3 origin, vec3 direction, float radius)
{
    float b = dot(origin, direction);
    return -b + sqrt(max(b * b - dot(origin, origin) + radius * radius, 0.0));
}

vec3 atmosphere(vec3 direction, vec3 toLight)
{
    vec3 origin = vec3(0.0, EARTH + 60.0, 0.0);
    float reach = sphereExit(origin, direction, ATMOSPHERE);

    vec3 depth = vec3(0.0);
    vec3 rayleigh = vec3(0.0);
    vec3 mie = vec3(0.0);
    vec3 multiple = vec3(0.0);

    const int STEPS = 24;
    float previous = 0.0;
    for(int i = 0; i < STEPS; i++)
    {
        // Steps lengthen with distance, as the air thins
        float next = reach * pow(float(i + 1) / float(STEPS), 2.0);
        float span = next - previous;
        vec3 p = origin + direction * (previous + span * 0.5);
        previous = next;

        vec3 density = airDensity(length(p) - EARTH) * span;
        depth += density * 0.5;

        vec3 sunDepth = vec3(0.0);
        float sunSpan = sphereExit(p, toLight, ATMOSPHERE) / 6.0;
        for(int j = 0; j < 6; j++)
            sunDepth += airDensity(max(length(p + toLight * sunSpan * (float(j) + 0.5)) - EARTH, 0.0)) * sunSpan;

        vec3 view = exp(-extinction(depth));
        vec3 light = view * exp(-extinction(sunDepth));
        rayleigh += light * density.x;
        mie += light * density.y;

        // Light that has bounced more than once arrives from everywhere and
        // is far less filtered on its way
        multiple += view * exp(-extinction(sunDepth) * 0.30) * (RAYLEIGH * density.x + MIE * density.y);

        depth += density * 0.5;
    }

    float cosine = dot(direction, toLight);
    float phaseR = 3.0 / (16.0 * PI) * (1.0 + cosine * cosine);
    float phaseM = henyeyGreenstein(cosine, 0.76);

    return (
        rayleigh * RAYLEIGH * phaseR +
        mie * MIE * phaseM +
        multiple * 0.55 / (4.0 * PI)
    );
}

float remap(float value, float low, float high)
{
    return clamp((value - low) / (high - low), 0.0, 1.0);
}

float cloudDensity(vec3 p, bool detailed)
{
    float altitude = p.y + dot(p.xz, p.xz) / (2.0 * EARTH);
    float height = (altitude - CLOUD_BASE) / (CLOUD_TOP - CLOUD_BASE);
    if(height <= 0.0 || height >= 1.0)
        return 0.0;

    vec2 xz = p.xz + uWind;

    // Where the clouds are, and how tall each one gets to grow
    float cover = textureLod(uNoiseMap, xz / 23000.0, 0.0).r * 0.62 + textureLod(uNoiseMap, xz / 7300.0 + 0.37, 0.0).g * 0.38;
    // They gather in banks, with clear sky between
    cover += (textureLod(uNoiseMap, xz / 61000.0 + 0.11, 0.0).g - 0.5) * 0.30;
    cover = remap(cover, 0.73 - uCoverage * 0.5, 0.83 - uCoverage * 0.5);
    // They thin out in front of the sun or moon, or one small cloud could
    // leave the whole scene in the shade for minutes
    float high = smoothstep(0.05, 0.30, uKeyDirection.y);
    cover *= 1.0 - (1.0 - uOvercast) * smoothstep(mix(0.985, 0.945, high), mix(0.997, 0.985, high), dot(normalize(p), uKeyDirection));
    if(cover <= 0.0)
        return 0.0;

    float tall = mix(0.20, 0.95, smoothstep(0.38, 0.66, textureLod(uNoiseMap, xz / 34000.0 + 0.71, 1.0).g)) * (0.62 + 0.38 * cover);
    float profile = smoothstep(0.0, 0.06, height) * (1.0 - smoothstep(tall * 0.40, tall, height));

    float body = textureLod(uCloudNoise, vec3(xz.x, altitude, xz.y) / 3400.0, 0.0).r;
    float density = remap(body * profile, 1.0 - cover * 0.80, 1.0);
    if(density <= 0.0 || !detailed)
        return density;

    // Eat into the edges: wispy underneath, billowy on top
    float fine = textureLod(uCloudNoise, vec3(xz.x, altitude * 1.1, xz.y) / 540.0, 0.0).g;
    // The finest curls, only where the march is dense enough to catch them
    float close = 1.0 - smoothstep(2500.0, 9000.0, length(p.xz));
    fine = mix(fine, textureLod(uCloudNoise, vec3(xz.y, altitude, xz.x) / 270.0, 0.0).g, 0.30 * close);
    float erosion = mix(fine, 1.0 - fine, clamp(height * 7.0, 0.0, 1.0));
    return remap(density, erosion * mix(0.78, 0.50, cover), 1.0);
}

float shellDistance(float sine, float altitude)
{
    float b = EARTH * sine;
    return (2.0 * EARTH * altitude) / (b + sqrt(b * b + 2.0 * EARTH * altitude));
}

vec4 clouds(vec3 direction, vec3 sky)
{
    float start = shellDistance(direction.y, CLOUD_BASE);
    float end = min(shellDistance(direction.y, CLOUD_TOP), start + 14000.0);

    float stride = (end - start) / float(CLOUD_STEPS);
    float t = start + stride * fract(52.9829189 * fract(dot(gl_FragCoord.xy + uJitter * 97.0, vec2(0.06711056, 0.00583715))));

    float cosine = dot(direction, uKeyDirection);
    // Two lobes: a strong forward one for the silver lining, a weak return
    float phase0 = mix(henyeyGreenstein(cosine, 0.80), henyeyGreenstein(cosine, -0.20), 0.45);
    float phase1 = mix(henyeyGreenstein(cosine, 0.40), henyeyGreenstein(cosine, -0.10), 0.45);
    float phase2 = 1.0 / (4.0 * PI);

    const float EXTINCTION = 0.055;
    float transmittance = 1.0;
    vec3 light = vec3(0.0);
    float distanceSum = 0.0;
    float weightSum = 0.0;

    for(int i = 0; i < CLOUD_STEPS; i++)
    {
        vec3 p = direction * t;
        t += stride;

        float density = cloudDensity(p, true);
        if(density <= 0.001)
            continue;

        // How much cloud stands between here and the sun
        float shade = 0.0;
        float reach = 45.0;
        float travelled = 0.0;
        for(int j = 0; j < 6; j++)
        {
            travelled += reach;
            shade += cloudDensity(p + uKeyDirection * travelled, j < 2) * reach;
            reach *= 1.65;
        }
        shade *= EXTINCTION;

        // Each further bounce is dimmer, less directional and less absorbed
        float scattered =
            phase0 * exp(-shade) +
            phase1 * exp(-shade * 0.35) * 0.62 +
            phase2 * exp(-shade * 0.10) * 0.55;

        float altitude = p.y + dot(p.xz, p.xz) / (2.0 * EARTH);
        float height = clamp((altitude - CLOUD_BASE) / (CLOUD_TOP - CLOUD_BASE), 0.0, 1.0);
        vec3 ambient = uSkyIrradiance / (4.0 * PI) * mix(0.75, 1.9, sqrt(height));

        vec3 source = uKeyRadiance * scattered * 1.55 + ambient;

        float step_ = exp(-density * EXTINCTION * stride);
        float absorbed = transmittance * (1.0 - step_);
        light += source * absorbed;
        distanceSum += t * absorbed;
        weightSum += absorbed;
        transmittance *= step_;

        if(transmittance < 0.01)
            break;
    }

    if(weightSum <= 0.0)
        return vec4(0.0, 0.0, 0.0, 1.0);

    // Air between here and the cloud
    float haze = 1.0 - exp(-distanceSum / weightSum / 38000.0);
    float opacity = 1.0 - transmittance;
    light = mix(light, sky * opacity, haze);

    // The march is cut short near the horizon, so let clouds sink into it
    float sink = smoothstep(0.004, 0.05, direction.y);
    return vec4(light * sink, mix(1.0, transmittance, sink));
}

void main()
{
    float azimuth = (vUv.x - 0.5) * 2.0 * PI;
    float elevation = vUv.y * vUv.y * 0.5 * PI;
    vec3 direction = vec3(sin(azimuth) * cos(elevation), sin(elevation), cos(azimuth) * cos(elevation));

    vec3 sky = atmosphere(direction, uSunDirection) * uSunIrradiance;

    // Once the sun is down the air overhead is lit by the rest of the sky,
    // through ozone that takes the orange out. That blue is many bounces
    // deep, so it is put in here, and the direct colours keep to the horizon.
    float twilight = smoothstep(0.07, -0.05, uSunDirection.y);
    if(twilight > 0.0)
    {
        float towards = dot(normalize(direction.xz + 1e-5), normalize(uSunDirection.xz + 1e-5)) * 0.5 + 0.5;
        float up = max(direction.y, 0.0);
        vec3 overhead = uSkyIrradiance / PI * vec3(0.62, 0.95, 1.30) * (0.62 + 0.55 * exp(-up * 3.5));
        float afterglow = exp(-up * mix(9.0, 3.6, towards)) * (0.10 + 0.90 * towards * towards);
        // The shadow of the Earth, with a band of pink above it
        float belt = exp(-pow((up - 0.17) / 0.10, 2.0)) * (1.0 - towards) * (1.0 - towards);
        vec3 pink = uSkyIrradiance / PI * vec3(1.05, 0.55, 0.42) * belt * 0.8;
        sky = mix(sky, sky * afterglow * 1.7 + overhead * (1.0 - 0.75 * afterglow) + pink, twilight);
    }

    // Eyes hardly see colour by moonlight: what is left is a slate blue
    vec3 moonlit = atmosphere(direction, uMoonDirection) * uMoonIrradiance;
    sky += mix(moonlit, dot(moonlit, vec3(0.25, 0.55, 0.20)) * vec3(0.66, 0.96, 1.50), 0.72);
    // Airglow: the upper air gives off a little light of its own, seen
    // through more of it towards the horizon
    sky += vec3(0.00050, 0.00092, 0.00155) / (direction.y + 0.36);

    // Thin ice cloud far above, combed out by the wind
    vec2 high = direction.xz / (direction.y + 0.12) * 0.11 + uWind * 2.0e-6;
    vec2 combed = vec2(high.x * 0.30 + high.y * 0.18, high.y * 1.25 - high.x * 0.40);
    float cirrus = textureLod(uNoiseMap, combed, 0.0).g * 0.65 + textureLod(uNoiseMap, combed * vec2(2.2, 4.7) + 0.2, 0.0).g * 0.35;
    cirrus = smoothstep(0.50, 0.78, cirrus) * smoothstep(0.03, 0.30, direction.y) * 0.20;
    vec3 ice = (uKeyRadiance * (0.05 + henyeyGreenstein(dot(direction, uKeyDirection), 0.6) * 0.5) + uSkyIrradiance / PI * 0.6);
    sky = mix(sky, ice, cirrus);

    // A closed sheet of low cloud: rolls and rags of it, bright where it is
    // thin, darkest underneath where the rain is, paler towards the horizon
    float sheet = 0.0;
    vec3 grey = vec3(0.0);
    if(uOvercast > 0.0)
    {
        vec2 under = direction.xz / (direction.y + 0.09);
        vec2 drift = uWind * 6.0e-5;
        vec2 warp = (textureLod(uNoiseMap, under * 0.018 + drift * 0.3, 0.0).rg - 0.5) * 0.9;
        float big = textureLod(uNoiseMap, under * 0.034 + drift * 0.6 + warp * 0.12, 0.0).r;
        float rolls = textureLod(uNoiseMap, under * vec2(0.085, 0.13) + drift + warp * 0.2, 0.0).g;
        float rags = textureLod(uNoiseMap, under * 0.31 + drift * 1.6 + warp * 0.3, 0.0).r;
        float thickness = big * 0.50 + rolls * 0.34 + rags * 0.16;
        float relief = smoothstep(0.30, 0.70, thickness);
        float flat_ = smoothstep(0.30, 0.02, direction.y);
        relief = mix(relief, 0.35, flat_ * 0.7);
        sheet = smoothstep(0.0, 0.22, uOvercast * 1.25 - 1.0 + thickness);
        sheet = max(sheet, smoothstep(0.75, 1.0, uOvercast));
        grey = uSkyIrradiance / PI * mix(1.45, mix(0.72, 0.42, uDark), relief) * (0.86 + 0.30 * flat_);
        // Where the sun stands behind it
        float glow = pow(max(dot(direction, uSunDirection), 0.0), 6.0);
        grey *= 1.0 + glow * 0.55 * (1.0 - uDark);
    }

    // Nothing above a closed sheet can be seen, so do not march through it
    vec4 cloud = sheet > 0.995 ? vec4(0.0, 0.0, 0.0, 1.0) : clouds(direction, sky);
    vec4 open = vec4(sky * cloud.a + cloud.rgb, cloud.a * (1.0 - cirrus * 0.5));
    gl_FragColor = mix(open, vec4(grey, 0.0), sheet);
}
