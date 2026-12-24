// A capsule between two points on the water, as a flat quad
attribute vec4 line;    // from x, z to x, z
attribute vec3 look;    // radius, push on the surface, foam
uniform vec3 uArea;

varying vec2 vPosition;
varying vec4 vLine;
varying vec3 vLook;

void main()
{
    vec2 along = line.zw - line.xy;
    float reach = length(along);
    along = reach > 1e-4 ? along / reach : vec2(1.0, 0.0);
    vec2 across = vec2(-along.y, along.x);
    float margin = look.x * 2.2;

    vPosition = (line.xy + line.zw) * 0.5
        + along * position.x * (reach * 0.5 + margin)
        + across * position.y * margin;
    vLine = line;
    vLook = look;
    gl_Position = vec4((vPosition - uArea.xy) / uArea.z * 2.0, 0.0, 1.0);
}
