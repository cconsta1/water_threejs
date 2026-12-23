uniform vec3 uSunDirection;
uniform vec3 uSunRadiance;

varying vec3 vDirection;

#include ../includes/skyMap.glsl

void main()
{
    vec3 direction = normalize(vDirection);
    // Half a mip up, which averages out the grain of the cloud march
    vec4 sky = skyRadiance(direction, 0.6);
    vec3 color = sky.rgb;

    // The disc, with the glare a lens or an eye adds around it
    float separation = acos(clamp(dot(direction, uSunDirection), -1.0, 1.0));
    float disc = 1.0 - smoothstep(0.0046, 0.0062, separation);
    float glare = exp(-separation * 95.0) * 0.55 + exp(-separation * 22.0) * 0.075;
    color += uSunRadiance * (disc * 60.0 + glare) * smoothstep(0.0, 0.9, sky.a);

    gl_FragColor = vec4(color, 1.0);

    #include <tonemapping_fragment>
    #include <colorspace_fragment>

    // Half a step of noise hides the 8-bit banding in the gradient
    float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    gl_FragColor.rgb += (noise - 0.5) / 255.0;
}
