attribute vec4 occlusion;
uniform vec3 uKeyDirection;

varying vec3 vWorldPosition;
varying vec3 vNormal;
varying vec2 vAtlas;
varying float vOcclusion;
varying float vKeyClear;

#include ../includes/skyMap.glsl

void main()
{
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorldPosition = world.xyz;
    vNormal = normalize(mat3(modelMatrix) * normal);
    vAtlas = uv;
    vOcclusion = occlusion.r;
    vKeyClear = smoothstep(0.0, 0.7, skyRadiance(uKeyDirection, 3.0).a);
    gl_Position = projectionMatrix * viewMatrix * world;
}
