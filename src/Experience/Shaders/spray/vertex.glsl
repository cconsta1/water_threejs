attribute vec3 look;   // size in metres, opacity, seed
uniform float uPixelsPerMetre;

varying float vOpacity;
varying float vSeed;
varying float vMist;

void main()
{
    vec4 view = viewMatrix * vec4(position, 1.0);
    float size = look.x * uPixelsPerMetre / max(-view.z, 0.1);

    vMist = step(0.3, look.x);
    vSeed = look.z;
    // Drops smaller than a pixel dim instead of flickering
    vOpacity = look.y * min(size / 1.6, 1.0);

    gl_Position = look.y > 0.0 ? projectionMatrix * view : vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = max(size, 1.6);
}
