// One step of the ripples, and of the foam that drifts among them
uniform sampler2D uPrevious;
uniform sampler2D uDisplacement[3];
uniform float uTiles[3];
uniform sampler2D uNoiseMap;
uniform vec3 uArea;
uniform vec2 uDrift;         // where the swell carries things
uniform float uTexel;
uniform float uDelta;
uniform float uSpeed;
uniform float uFoamLife;
uniform float uTime;

varying vec2 vUv;

#include ../includes/rocks.glsl

float swell(vec2 xz)
{
    return texture2D(uDisplacement[0], xz / uTiles[0]).y + texture2D(uDisplacement[1], xz / uTiles[1]).y;
}

void main()
{
    vec4 here = texture2D(uPrevious, vUv);
    float left = texture2D(uPrevious, vUv - vec2(uTexel, 0.0)).r;
    float right = texture2D(uPrevious, vUv + vec2(uTexel, 0.0)).r;
    float below = texture2D(uPrevious, vUv - vec2(0.0, uTexel)).r;
    float above = texture2D(uPrevious, vUv + vec2(0.0, uTexel)).r;

    vec2 xz = (vUv - 0.5) * uArea.z + uArea.xy;
    float cell = uTexel * uArea.z;
    float rock = rockDistance(vec3(xz.x, 0.2, xz.y));

    // Wave equation, damped, and calmed at the edges of the patch
    vec2 edge = smoothstep(vec2(0.0), vec2(0.06), min(vUv, 1.0 - vUv));
    float calm = mix(9.0, 0.85, edge.x * edge.y);
    float speed = here.g + uSpeed * uSpeed * (left + right + below + above - 4.0 * here.r) / (cell * cell) * uDelta;
    speed *= exp(-calm * uDelta);
    float height = (here.r + speed * uDelta) * exp(-0.35 * uDelta);
    if(rock < 0.0)
        height = speed = 0.0;

    float level = swell(xz);
    float surge = smoothstep(-0.10, 0.55, level);

    // Foam is carried by the swell, stirred by small eddies, and pushed off
    // the rock as each wave drains away
    vec2 flow = uDrift * (0.12 + 0.55 * level);
    flow += (vec2(
        texture2D(uNoiseMap, xz * 0.020 + uTime * 0.0021).g,
        texture2D(uNoiseMap, xz.yx * 0.020 - uTime * 0.0018 + 0.4).g
    ) - 0.5) * 1.5;
    if(rock < 6.0)
    {
        vec2 off = vec2(
            rockDistance(vec3(xz.x + 0.6, 0.2, xz.y)) - rockDistance(vec3(xz.x - 0.6, 0.2, xz.y)),
            rockDistance(vec3(xz.x, 0.2, xz.y + 0.6)) - rockDistance(vec3(xz.x, 0.2, xz.y - 0.6))
        );
        off /= max(length(off), 0.05);
        flow += off * (0.95 - 1.25 * surge) * exp(-max(rock, 0.0) / 2.6);
        flow += vec2(-off.y, off.x) * 0.35 * exp(-max(rock, 0.0) / 1.6);
    }
    vec4 carried = texture2D(uPrevious, vUv - flow * uDelta / uArea.z);

    // Thick foam bursts sooner than the thin lace it leaves
    float foam = carried.b * exp(-uDelta / uFoamLife * (0.55 + 1.3 * carried.b));

    // The swell breaking up against the rock
    float broken = 0.0;
    if(rock < 5.0 && rock > -0.6)
    {
        float torn = texture2D(uNoiseMap, xz * 0.075 + uTime * vec2(0.010, -0.007)).r;
        float reach = 0.22 + 1.7 * surge * surge * smoothstep(0.28, 0.66, torn);
        broken = exp(-max(rock, 0.0) / reach) * (0.34 + 1.1 * surge);
        foam = max(foam, min(broken, 1.0) * 0.98);
    }

    // Ripples steep enough to break leave a little too
    float steep = length(vec2(right - left, above - below)) / (2.0 * cell);
    float stirred = smoothstep(0.22, 0.95, steep);
    foam = max(foam, stirred * 0.60);

    float sparkle = max(carried.a * exp(-uDelta / 1.3), max(stirred, smoothstep(0.55, 1.1, broken)));

    gl_FragColor = vec4(height, speed, clamp(foam, 0.0, 1.0), min(sparkle, 1.5));
}
