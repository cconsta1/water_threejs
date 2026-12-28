uniform vec3 uSkyIrradiance;
uniform vec3 uKeyRadiance;
varying float vOpacity;
varying vec2 vStreak;

void main()
{
    // A drop is a lens that holds the whole sky, so it shows light against
    // the rocks and hardly at all against the clouds
    // Smoothed edges are read a little outside the quad, where this would go
    // below nothing and draw black
    float alpha = vOpacity * 0.62 * max(1.0 - vStreak.x * vStreak.x, 0.0) * smoothstep(0.0, 0.25, vStreak.y) * smoothstep(1.0, 0.45, vStreak.y);
    vec3 color = (uSkyIrradiance * 1.30 + uKeyRadiance * 0.2) / 3.14159;
    gl_FragColor = vec4(color * alpha, alpha);
}
