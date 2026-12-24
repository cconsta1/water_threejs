// The patch of sea that remembers what disturbed it.
//   R height of the ripples   G their speed
//   B foam                    A light of the plankton in it
uniform sampler2D uWashMap;
uniform vec3 uWashArea;      // centre x, centre z, size

vec2 washUv(vec2 xz)
{
    return (xz - uWashArea.xy) / uWashArea.z + 0.5;
}

// Nothing at the edges, so the end of the patch never shows
float washWithin(vec2 uv)
{
    vec2 edge = smoothstep(vec2(0.0), vec2(0.10), min(uv, 1.0 - uv));
    return edge.x * edge.y;
}
