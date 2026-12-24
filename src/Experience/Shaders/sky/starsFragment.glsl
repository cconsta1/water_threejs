varying vec3 vColor;

void main()
{
    vec2 p = gl_PointCoord * 2.0 - 1.0;
    gl_FragColor = vec4(vColor * exp(-dot(p, p) * 3.2), 1.0);
}
