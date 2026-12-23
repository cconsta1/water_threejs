uniform vec3 uSunDirection;
uniform vec3 uSunRadiance;
uniform vec3 uSkyIrradiance;
uniform sampler2D uNoiseMap;

varying float vOpacity;
varying float vSeed;
varying float vMist;

void main()
{
    vec2 p = gl_PointCoord - 0.5;
    float body = 1.0 - smoothstep(0.12, 0.5, length(p));

    // Mist is torn, not a round puff
    float torn = texture2D(uNoiseMap, gl_PointCoord * 0.11 + vSeed * vec2(7.3, 3.1)).a;
    body *= mix(1.0, smoothstep(0.26, 0.74, torn) * 1.5, vMist);

    vec3 color = (uSunRadiance * 0.55 + uSkyIrradiance) * 0.27;
    gl_FragColor = vec4(color, body * vOpacity);

    #include <tonemapping_fragment>
    #include <colorspace_fragment>
}
