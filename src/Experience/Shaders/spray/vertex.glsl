// One piece of thrown water: a quad that faces the viewer and is drawn out
// along the way it flies
attribute vec3 centre;
attribute vec3 velocity;
attribute vec4 look;        // size in metres, opacity, seed, 1 for mist

uniform vec3 uKeyDirection;
uniform float uPixelsPerMetre;

varying vec2 vSprite;
varying vec2 vCell;
varying float vOpacity;
varying float vMist;
varying float vLit;

#include ../includes/skyMap.glsl
#include ../includes/rockShadow.glsl

void main()
{
    if(look.y <= 0.0)
    {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        return;
    }

    vec3 view = (viewMatrix * vec4(centre, 1.0)).xyz;
    vec3 flight = mat3(viewMatrix) * velocity;
    float speed = length(flight.xy);
    vec2 along = speed > 0.05 ? flight.xy / speed : vec2(0.0, 1.0);
    // Mist only hangs there, turned any which way
    float turn = look.z * 6.2832;
    along = normalize(mix(along, vec2(sin(turn), cos(turn)), look.w));
    vec2 across = vec2(along.y, -along.x);
    float stretch = 1.0 + min(speed * 0.085, 0.8) * (1.0 - look.w);

    float side = fract(look.z * 91.7) < 0.5 ? -1.0 : 1.0;
    view.xy += (across * position.x * side + along * position.y * stretch) * look.x;

    vSprite = position.xy * 0.5 + 0.5;
    vCell = vec2(floor(fract(look.z * 7.31) * 4.0), floor(fract(look.z * 53.9) * 4.0));
    vMist = look.w;
    vOpacity = look.y * min(look.x * uPixelsPerMetre / max(-view.z, 0.1) / 1.4, 1.0);
    vLit = rockShadow(centre, 3.0) * smoothstep(0.0, 0.7, skyRadiance(uKeyDirection, 3.0).a);

    gl_Position = projectionMatrix * vec4(view, 1.0);
}
