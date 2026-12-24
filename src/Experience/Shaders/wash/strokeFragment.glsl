varying vec2 vPosition;
varying vec4 vLine;
varying vec3 vLook;

void main()
{
    vec2 along = vLine.zw - vLine.xy;
    vec2 from = vPosition - vLine.xy;
    float t = clamp(dot(from, along) / max(dot(along, along), 1e-6), 0.0, 1.0);
    vec2 offset = (from - along * t) / vLook.x;
    float body = exp(-dot(offset, offset) * 1.4);
    gl_FragColor = vec4(0.0, vLook.y * body, vLook.z * body, vLook.z * body);
}
