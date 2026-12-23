// AgX for its gentle highlights, then some of the contrast and colour that
// it trades away for them. Runs in display space, where those are even.
vec3 CustomToneMapping(vec3 color)
{
    vec3 graded = pow(AgXToneMapping(color), vec3(1.0 / 2.2));

    graded = mix(graded, graded * graded * (3.0 - 2.0 * graded), 0.55);
    float luminance = dot(graded, vec3(0.2126, 0.7152, 0.0722));
    graded = max(mix(vec3(luminance), graded, 1.34), 0.0);

    return pow(graded, vec3(2.2));
}
