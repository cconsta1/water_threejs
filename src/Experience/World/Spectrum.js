import { waves as config, sky as skyConfig } from '../config.js'

const G = 9.81
const SURFACE_TENSION = 7.4e-5

// Small seeded generator, so the sea is the same on every visit
function random(seed)
{
    return () =>
    {
        seed = (seed + 0x6d2b79f5) | 0
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
}

// Compass bearing to an angle in the XZ plane, given that -Z is the bearing
// of the opening view
export function bearingToAngle(bearing)
{
    const relative = (bearing - skyConfig.viewBearing) * Math.PI / 180
    return Math.atan2(-Math.cos(relative), Math.sin(relative))
}

export function dispersion(k)
{
    return Math.sqrt(G * k + SURFACE_TENSION * k * k * k)
}

// The sea state, as wave amplitudes over wave vectors.
//
// The GPU turns all of them into a surface every frame (see WaveField). The
// strongest few are also kept here, so the same surface can be evaluated on
// the CPU at any point: that is what moves the camera, throws the spray and
// plays the sound.
export default class Spectrum
{
    constructor(size)
    {
        this.size = size
        this.tiles = config.tiles
        this.slopeVariance = this.tiles.map(() => 0)

        this.windAngle = bearingToAngle(config.windHeading)
        this.swellAngle = bearingToAngle(config.swellHeading)
        this.windPeak = 22 * Math.cbrt(G * G / (config.windSpeed * config.fetch))
        this.swellPeak = 2 * Math.PI / config.swellPeriod

        this.spreadNorms = new Map()
        this.build()
    }

    // cos^2s directional spreading, normalised over the circle
    spreading(theta, s)
    {
        s = Math.round(s * 4) / 4

        let norm = this.spreadNorms.get(s)
        if(norm === undefined)
        {
            let sum = 0
            const steps = 256
            for(let i = 0; i < steps; i++)
                sum += Math.abs(Math.cos(Math.PI * i / steps)) ** (2 * s)
            norm = steps / (sum * 2 * Math.PI)
            this.spreadNorms.set(s, norm)
        }

        return norm * Math.abs(Math.cos(theta / 2)) ** (2 * s)
    }

    // Energy density over the two components of the wave vector
    energy(kx, kz)
    {
        const k = Math.hypot(kx, kz)
        const omega = dispersion(k)
        const angle = Math.atan2(kz, kx)
        const dOmega = (G + 3 * SURFACE_TENSION * k * k) / (2 * omega)

        const { windSpeed, fetch, swellHeight } = config

        // JONSWAP
        const ratio = this.windPeak / omega
        const sigma = omega <= this.windPeak ? 0.07 : 0.09
        const alpha = 0.076 * (windSpeed ** 2 / (fetch * G)) ** 0.22
        const peak = 3.3 ** Math.exp(-((omega - this.windPeak) ** 2) / (2 * (sigma * this.windPeak) ** 2))
        let wind = alpha * G * G / omega ** 5 * Math.exp(-1.25 * ratio ** 4) * peak

        // Directions scatter more the shorter the wave
        const s = Math.max(1.2, 11 * Math.min(1, (omega / this.windPeak) ** -1.6))
        wind *= this.spreading(angle - this.windAngle, s)

        // Swell: a narrow band around one period
        const width = 0.085 * this.swellPeak
        const swell = (swellHeight / 4) ** 2 / (width * Math.sqrt(2 * Math.PI))
            * Math.exp(-((omega - this.swellPeak) ** 2) / (2 * width * width))
            * this.spreading(angle - this.swellAngle, 38)

        // Viscosity smooths the shortest ripples
        const damping = Math.exp(-((k * 0.012) ** 2))

        return (wind * damping + swell) * dOmega / k
    }

    build()
    {
        const N = this.size
        const count = this.tiles.length
        const next = random(config.seed)
        const gauss = () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next())

        const amplitudes = new Float32Array(N * N * count * 2)
        const modes = []

        // Each tile takes over where the previous one runs out of resolution
        const cuts = [ 0 ]
        for(let c = 1; c < count; c++)
            cuts.push(2 * Math.PI / this.tiles[c] * 6)
        cuts.push(Infinity)

        for(let c = 0; c < count; c++)
        {
            const dk = 2 * Math.PI / this.tiles[c]

            for(let j = 0; j < N; j++)
            {
                for(let i = 0; i < N; i++)
                {
                    const re = gauss()
                    const im = gauss()

                    // The Nyquist row has no mirror image, so it stays empty
                    if(i === N / 2 || j === N / 2)
                        continue

                    const kx = (i < N / 2 ? i : i - N) * dk
                    const kz = (j < N / 2 ? j : j - N) * dk
                    const k = Math.hypot(kx, kz)
                    if(k < 1e-6 || k < cuts[c] || k >= cuts[c + 1])
                        continue

                    const energy = this.energy(kx, kz) * dk * dk
                    const scale = Math.sqrt(energy) / 2
                    const index = ((c * N + j) * N + i) * 2
                    amplitudes[index] = re * scale
                    amplitudes[index + 1] = im * scale

                    this.slopeVariance[c] += energy * k * k

                    if(c < 2)
                        modes.push([ kx, kz, 2 * Math.hypot(re, im) * scale, Math.atan2(im, re), c ])
                }
            }
        }

        // Texture layout: h0(k) in RG, conjugate of h0(-k) in BA
        this.data = new Float32Array(N * N * count * 4)
        for(let c = 0; c < count; c++)
        {
            for(let j = 0; j < N; j++)
            {
                for(let i = 0; i < N; i++)
                {
                    const here = (c * N + j) * N + i
                    const mirror = (c * N + (N - j) % N) * N + (N - i) % N
                    this.data[here * 4] = amplitudes[here * 2]
                    this.data[here * 4 + 1] = amplitudes[here * 2 + 1]
                    this.data[here * 4 + 2] = amplitudes[mirror * 2]
                    this.data[here * 4 + 3] = -amplitudes[mirror * 2 + 1]
                }
            }
        }

        // Keep the strongest waves for the CPU
        modes.sort((a, b) => b[2] - a[2])
        this.modes = modes.slice(0, 260).map(([ kx, kz, amplitude, phase, c ]) =>
        {
            // Texels are sampled at their centres, half a texel along
            const shift = 0.5 * this.tiles[c] / N
            return {
                kx, kz, amplitude,
                phase: phase - (kx + kz) * shift,
                omega: dispersion(Math.hypot(kx, kz))
            }
        })
        this.cosine = new Float64Array(this.modes.length)
        this.sine = new Float64Array(this.modes.length)
        this.deviation = Math.sqrt(this.modes.reduce((sum, m) => sum + m.amplitude ** 2 / 2, 0))
    }

    // Splits every wave into a part that depends on time, worked out once a
    // frame, and a part that depends on place, worked out once per point
    advance(time)
    {
        this.modes.forEach((mode, i) =>
        {
            this.cosine[i] = Math.cos(mode.omega * time)
            this.sine[i] = Math.sin(mode.omega * time)
        })
    }

    place(x, z, probe = {})
    {
        const count = this.modes.length
        probe.real ??= new Float64Array(count)
        probe.imaginary ??= new Float64Array(count)

        this.modes.forEach((mode, i) =>
        {
            const angle = mode.kx * x + mode.kz * z + mode.phase
            probe.real[i] = mode.amplitude * Math.cos(angle)
            probe.imaginary[i] = mode.amplitude * Math.sin(angle)
        })
        return probe
    }

    // Height of the surface at a placed point at some other time
    predict(probe, time)
    {
        return this.modes.reduce((height, { omega }, i) =>
            height + probe.real[i] * Math.cos(omega * time) + probe.imaginary[i] * Math.sin(omega * time), 0)
    }

    // Height of the surface at a placed point, and its vertical speed
    read(probe)
    {
        const { real, imaginary } = probe
        let height = 0
        let speed = 0

        for(let i = 0; i < real.length; i++)
        {
            const c = this.cosine[i]
            const s = this.sine[i]
            height += real[i] * c + imaginary[i] * s
            speed += (imaginary[i] * c - real[i] * s) * this.modes[i].omega
        }

        probe.height = height
        probe.speed = speed
        return probe
    }
}
