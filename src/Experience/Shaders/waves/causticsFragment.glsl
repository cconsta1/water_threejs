// Where the sheet is squeezed into a smaller area it gets brighter
varying vec2 vBefore;
varying vec2 vAfter;

void main()
{
    vec2 bx = dFdx(vBefore);
    vec2 by = dFdy(vBefore);
    vec2 ax = dFdx(vAfter);
    vec2 ay = dFdy(vAfter);

    float before = abs(bx.x * by.y - bx.y * by.x);
    float after = abs(ax.x * ay.y - ax.y * ay.x);

    gl_FragColor = vec4(vec3(min(before / max(after, 1e-12), 9.0)), 1.0);
}
