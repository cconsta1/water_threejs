import * as THREE from 'three'
import { sky as config } from '../config.js'

// Where the sun, the moon and the stars stand over Cyprus at a given moment,
// and the light that reaches the sea. Positions follow the short formulas of
// Meeus, Astronomical Algorithms: good to a fraction of a degree. The
// scattering matches Shaders/sky/map.glsl.
const EARTH = 6360000
const ATMOSPHERE = 6420000
const RAYLEIGH = [ 5.8e-6, 13.5e-6, 33.1e-6 ]
const OZONE = [ 0.65e-6, 1.88e-6, 0.085e-6 ]
const MIE = 5e-6

const { degToRad, radToDeg } = THREE.MathUtils
const sin = (degrees) => Math.sin(degToRad(degrees))
const cos = (degrees) => Math.cos(degToRad(degrees))
const turn = (degrees) => ((degrees % 360) + 360) % 360

// Days since noon on 1 January 2000, universal time
const days = (date) => date.getTime() / 86400000 - 10957.5

// Direction of a point of the sky from its hour angle and declination in
// degrees, with the compass turned so that -Z is the opening view
function direction(hourAngle, declination, target)
{
    const { latitude, viewBearing } = config
    const up = sin(latitude) * sin(declination) + cos(latitude) * cos(declination) * cos(hourAngle)
    const north = cos(latitude) * sin(declination) - sin(latitude) * cos(declination) * cos(hourAngle)
    const east = -cos(declination) * sin(hourAngle)

    const forward = north * cos(viewBearing) + east * sin(viewBearing)
    const right = east * cos(viewBearing) - north * sin(viewBearing)
    return target.set(right, up, -forward).normalize()
}

// Right ascension of the meridian over Cyprus
function siderealTime(date)
{
    return turn(280.46061837 + 360.98564736629 * days(date) + config.longitude)
}

function fromEcliptic(longitude, latitude, date, target)
{
    const tilt = 23.4393 - 3.563e-7 * days(date)
    const x = cos(latitude) * cos(longitude)
    const y = cos(latitude) * sin(longitude) * cos(tilt) - sin(latitude) * sin(tilt)
    const z = cos(latitude) * sin(longitude) * sin(tilt) + sin(latitude) * cos(tilt)
    const ascension = radToDeg(Math.atan2(y, x))
    return direction(siderealTime(date) - ascension, radToDeg(Math.asin(z)), target)
}

// Bends light over the horizon: what looks like the edge of the sun is
// already below it
function refract(target)
{
    const height = radToDeg(Math.asin(target.y))
    if(height < -1.5)
        return target
    const lift = 1.02 / Math.tan(degToRad(height + 10.3 / (height + 5.11))) / 60
    const flat = Math.hypot(target.x, target.z)
    const raised = degToRad(height + Math.max(lift, 0))
    target.x *= Math.cos(raised) / flat
    target.z *= Math.cos(raised) / flat
    target.y = Math.sin(raised)
    return target
}

export function sunDirection(date, target)
{
    const d = days(date)
    const anomaly = 357.5291 + 0.98560028 * d
    const longitude = 280.459 + 0.98564736 * d + 1.915 * sin(anomaly) + 0.020 * sin(2 * anomaly)
    return refract(fromEcliptic(longitude, 0, date, target))
}

export function moonDirection(date, target)
{
    const d = days(date)
    const mean = 218.3165 + 13.17639648 * d
    const elongation = 297.8502 + 12.19074912 * d
    const sunAnomaly = 357.5291 + 0.98560028 * d
    const anomaly = 134.9634 + 13.06499295 * d
    const node = 93.2721 + 13.22935024 * d

    const longitude = mean
        + 6.289 * sin(anomaly)
        + 1.274 * sin(2 * elongation - anomaly)
        + 0.658 * sin(2 * elongation)
        + 0.214 * sin(2 * anomaly)
        - 0.185 * sin(sunAnomaly)
        - 0.114 * sin(2 * node)
    const latitude = 5.128 * sin(node)
        + 0.281 * sin(anomaly + node)
        + 0.278 * sin(anomaly - node)
        + 0.173 * sin(2 * elongation - node)

    // Seen from the surface and not the centre of the Earth, it sits lower
    fromEcliptic(longitude, latitude, date, target)
    target.y -= 0.0166
    return refract(target.normalize())
}

// Turns world directions into celestial ones: X towards right ascension 0,
// Y towards 6 hours, Z towards the north celestial pole
export function celestialMatrix(date, target)
{
    const sidereal = siderealTime(date)
    const axis = (ascension, declination) => direction(sidereal - ascension, declination, new THREE.Vector3())

    const x = axis(0, 0)
    const y = axis(90, 0)
    const z = axis(0, 90)
    return target.set(x.x, x.y, x.z, y.x, y.y, y.z, z.x, z.y, z.z)
}

function opticalDepth(sine, steps = 24)
{
    const b = EARTH * sine
    const reach = -b + Math.sqrt(b * b - EARTH * EARTH + ATMOSPHERE * ATMOSPHERE)
    const depth = [ 0, 0, 0 ]
    let previous = 0

    for(let i = 0; i < steps; i++)
    {
        const next = reach * ((i + 1) / steps) ** 2
        const t = (previous + next) / 2
        const height = Math.sqrt(EARTH * EARTH + t * t + 2 * EARTH * t * sine) - EARTH
        const span = next - previous
        previous = next

        depth[0] += Math.exp(-height / 8000) * span
        depth[1] += Math.exp(-height / 1200) * span
        depth[2] += Math.max(0, 1 - Math.abs(height - 25000) / 15000) * span
    }
    return depth
}

// Fraction of a beam that makes it down through the air
export function transmittance(sine, target)
{
    const depth = opticalDepth(Math.max(sine, 0.004))
    const channel = (i) => Math.exp(-(RAYLEIGH[i] * depth[0] + MIE * 1.1 * depth[1] + OZONE[i] * depth[2]))
    return target.setRGB(channel(0), channel(1), channel(2))
}

// Sky light and exposure for a height of the sun, between the keyed moods.
// Both span orders of magnitude, so they are blended as logarithms.
export function mood(sunSine, irradiance)
{
    const { moods } = config
    const height = radToDeg(Math.asin(sunSine))
    let i = moods.findIndex(([ level ]) => height > level)
    i = i === -1 ? moods.length - 1 : Math.max(i, 1)

    const [ from, to ] = [ moods[i - 1], moods[i] ]
    const t = THREE.MathUtils.clamp((from[0] - height) / (from[0] - to[0]), 0, 1)
    const blend = (a, b) => Math.exp(THREE.MathUtils.lerp(Math.log(a), Math.log(b), t))

    irradiance.setRGB(...from[1].map((value, channel) => blend(value, to[1][channel])))
    return blend(from[2], to[2])
}
