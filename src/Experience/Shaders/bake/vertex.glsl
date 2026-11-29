// Fullscreen triangle-pair for the startup bakes. No camera involved.
varying vec2 vUv;

void main()
{
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
}
