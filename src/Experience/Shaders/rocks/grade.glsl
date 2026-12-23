if(vRockPosition.y < uClipHeight) discard;

// The scan is a reddish inland rock. Bleach it to the pale limestone of the
// Paphos coast, keeping the cracks and stains it came with.
float rockLuminance = dot(diffuseColor.rgb, vec3(0.30, 0.55, 0.15));
vec3 limestone = pow(rockLuminance, 0.80) * 1.28 * vec3(0.96, 0.85, 0.69);
diffuseColor.rgb = mix(limestone, diffuseColor.rgb * 1.7, 0.25);

// The scan runs out of detail at this size. Pits, streaks where rain runs
// down the faces, and tilted bedding planes carry on from there.
float rockPatches = texture2D(uNoiseMap, vRockPosition.xz * 0.021 + vRockPosition.y * 0.043).r;
vec2 rockSide = vec2(vRockPosition.x + vRockPosition.z, vRockPosition.y);
float rockPits = texture2D(uNoiseMap, rockSide * 0.23).g + texture2D(uNoiseMap, (vRockPosition.xz + vRockPosition.y * 0.4) * 0.41).g;
float rockStreaks = texture2D(uNoiseMap, rockSide * vec2(0.16, 0.018)).g;
float rockBeds = texture2D(uNoiseMap, vec2(vRockPosition.x * 0.010 + vRockPosition.z * 0.014, vRockPosition.y * 0.105 + vRockPosition.x * 0.022)).g;
diffuseColor.rgb *= (0.72 + 0.56 * rockPatches)
    * mix(0.62, 1.12, smoothstep(0.72, 1.12, rockPits))
    * mix(0.74, 1.10, smoothstep(0.36, 0.60, rockStreaks))
    * mix(0.76, 1.10, smoothstep(0.40, 0.56, rockBeds));

// Wet up to the reach of the swell, with a dark band of algae below that
float rockWater = texture2D(uSwell, vRockPosition.xz / uSwellTile).y;
float rockReach = vRockPosition.y - (rockPatches - 0.5) * 2.6;
float rockWet = 1.0 - smoothstep(0.35, 1.25, min(rockReach, vRockPosition.y - rockWater + 0.2));
float rockAlgae = 1.0 - smoothstep(-0.1, 0.75, rockReach);
diffuseColor.rgb *= mix(vec3(1.0), vec3(0.50, 0.47, 0.42), rockWet);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.055, 0.060, 0.030), rockAlgae * 0.72);
