import * as THREE from 'three'
import { sky as config } from '../config.js'

// The same atmosphere as Shaders/sky/map.glsl, evaluated for single
// directions. Gives the colour of the light that reaches the sea.
const EARTH = 6360000
const ATMOSPHERE = 6420000
const RAYLEIGH = [ 5.8e-6, 13.5e-6, 33.1e-6 ]
const OZONE = [ 0.65e-6, 1.88e-6, 0.085e-6 ]
const MIE = 5e-6

// Sun position for an hour of solar time
export function sunDirection(hour, target)
{
    const { latitude, declination, viewBearing } = config
    const lat = THREE.MathUtils.degToRad(latitude)
    const dec = THREE.MathUtils.degToRad(declination)
    const angle = (hour - 12) * Math.PI / 12

    const up = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(angle)
    const south = Math.sin(lat) * Math.cos(dec) * Math.cos(angle) - Math.cos(lat) * Math.sin(dec)
    const west = Math.cos(dec) * Math.sin(angle)

    // Turn the compass so that -Z points along the opening view
    const view = THREE.MathUtils.degToRad(viewBearing)
    const north = -south
    const east = -west
    const forward = north * Math.cos(view) + east * Math.sin(view)
    const right = east * Math.cos(view) - north * Math.sin(view)

    return target.set(right, up, -forward).normalize()
}

function opticalDepth(altitude, sine, steps = 24)
{
    const r = EARTH + altitude
    const b = r * sine
    const reach = -b + Math.sqrt(b * b - r * r + ATMOSPHERE * ATMOSPHERE)
    const depth = [ 0, 0, 0 ]
    let previous = 0

    for(let i = 0; i < steps; i++)
    {
        const next = reach * ((i + 1) / steps) ** 2
        const t = (previous + next) / 2
        const height = Math.sqrt(r * r + t * t + 2 * r * t * sine) - EARTH
        const span = next - previous
        previous = next

        depth[0] += Math.exp(-height / 8000) * span
        depth[1] += Math.exp(-height / 1200) * span
        depth[2] += Math.max(0, 1 - Math.abs(height - 25000) / 15000) * span
    }
    return depth
}

export function sunRadiance(elevationSine, target)
{
    const depth = opticalDepth(0, elevationSine)
    const channel = (i) => config.sunIrradiance
        * Math.exp(-(RAYLEIGH[i] * depth[0] + MIE * 1.1 * depth[1] + OZONE[i] * depth[2]))
    return target.setRGB(channel(0), channel(1), channel(2))
}

// Light arriving from the whole sky. What the air removes from the beam is
// scattered, and a bit over half of it ends up coming down. Sunlit clouds add
// white light to that.
export function skyIrradiance(elevationSine, target)
{
    const depth = opticalDepth(0, elevationSine)
    const beam = sunRadiance(elevationSine, new THREE.Color()).toArray()
    const channel = (i) =>
    {
        const scattering = RAYLEIGH[i] * depth[0] + MIE * depth[1]
        const absorbed = Math.exp(-OZONE[i] * depth[2])
        return config.sunIrradiance * Math.max(elevationSine, 0.02) * 0.55
            * (1 - Math.exp(-scattering)) * absorbed
            + beam[i] * (0.015 + 0.13 * elevationSine) + config.sunIrradiance * 0.003
    }
    return target.setRGB(channel(0), channel(1), channel(2))
}
