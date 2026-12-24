uniform sampler2D uDisplacement[3];
uniform float uTiles[3];
uniform float uWaveTexels;
uniform float uCellSize;
uniform float uCellGrowth;
uniform vec3 uKeyDirection;

varying vec3 vWorldPosition;
varying vec2 vSurface;   // where this point sits before the waves move it
varying float vHeight;
varying float vKeyClear; // how much of the key light the clouds let through

#include ../includes/skyMap.glsl

vec3 displacement(sampler2D map, float tile, float cell)
{
    // Skip detail finer than the mesh can hold, or it aliases into crawl
    float lod = log2(max(cell * uWaveTexels / tile, 1.0));
    return textureLod(map, position.xz / tile, lod).xyz;
}

void main()
{
    // Cells grow geometrically from the centre, so their size is a linear
    // function of the distance along each axis
    float span = max(abs(position.x), abs(position.z));
    float cell = uCellSize + (uCellGrowth - 1.0) * span;

    vec3 offset = displacement(uDisplacement[0], uTiles[0], cell);
    offset += displacement(uDisplacement[1], uTiles[1], cell);

    vSurface = position.xz;
    vWorldPosition = position + offset;
    vHeight = offset.y;
    vKeyClear = smoothstep(0.0, 0.7, skyRadiance(uKeyDirection, 3.0).a);

    gl_Position = projectionMatrix * viewMatrix * vec4(vWorldPosition, 1.0);
}
