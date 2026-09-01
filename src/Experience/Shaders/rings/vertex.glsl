varying vec3 vWorldPosition;
varying vec3 vObjectPosition;

void main()
{
    vObjectPosition = position;

    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldPosition = worldPosition.xyz;

    gl_Position = projectionMatrix * viewMatrix * worldPosition;
}
