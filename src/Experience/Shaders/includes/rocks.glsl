// Distance to the rock from any point, in metres. Negative inside.
uniform highp sampler3D uRockField;
uniform vec3 uRockMin;
uniform vec3 uRockSize;

float rockDistance(vec3 p)
{
    vec3 uv = (p - uRockMin) / uRockSize;
    vec3 inside = clamp(uv, 0.0, 1.0);
    return texture(uRockField, inside).r * 12.75 - 6.4 + length((uv - inside) * uRockSize);
}

// Whether a ray comes anywhere near the rocks at all
bool rockAhead(vec3 p, vec3 direction)
{
    vec3 inverse = 1.0 / (direction + vec3(1e-5));
    vec3 a = (uRockMin - 1.0 - p) * inverse;
    vec3 b = (uRockMin + uRockSize + 1.0 - p) * inverse;
    vec3 enter = min(a, b);
    vec3 leave = max(a, b);
    return max(max(enter.x, enter.y), enter.z) < min(min(leave.x, leave.y), leave.z)
        && min(min(leave.x, leave.y), leave.z) > 0.0;
}
