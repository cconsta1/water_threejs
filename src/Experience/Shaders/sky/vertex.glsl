// The dome is a unit sphere that travels with the camera and is pinned to
// the far plane, so it is always behind everything else. Drawn after the
// sea, the depth test then rejects every sky pixel the water covers before
// the fragment shader runs.
varying vec3 vDirection;

void main()
{
    vDirection = position;

    vec4 clip = projectionMatrix * viewMatrix * vec4(cameraPosition + position * 100.0, 1.0);
    clip.z = clip.w * 0.99999;
    gl_Position = clip;
}
