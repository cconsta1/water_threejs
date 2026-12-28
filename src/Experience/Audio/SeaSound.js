const SPEED_OF_SOUND = 343

// Marks in sound/waves.mp3, in seconds: start, length, and how far in the
// recording is loudest
const NEAR = [
    [ 0, 7.7, 3.2 ], [ 7.82, 7.75, 3.2 ], [ 15.69, 7.1, 3.2 ], [ 22.91, 6.4, 3.2 ],
    [ 29.43, 7.55, 3 ], [ 37.1, 7.55, 3.2 ], [ 44.77, 7.3, 3.1 ], [ 52.19, 7.35, 2.8 ],
    [ 59.66, 7.75, 3.2 ], [ 67.53, 6.75, 3.2 ], [ 74.4, 4.95, 2.35 ]
]
const ROCK = [
    [ 79.47, 4.8, 2.25 ], [ 84.39, 7.3, 2.15 ], [ 91.81, 5.25, 2.35 ], [ 97.18, 6.75, 2.6 ],
    [ 104.05, 7.75, 2.6 ], [ 111.92, 7.75, 2.6 ], [ 119.79, 5, 2.6 ], [ 124.91, 6.15, 2.5 ],
    [ 131.18, 6.1, 1.45 ], [ 137.4, 6.9, 1.75 ]
]
const SPLASH = [ 144.42, 145.29, 146.16, 147.03, 147.9, 148.77, 149.64, 150.51 ]
    .map((start) => [ start, 0.75, 0.07 ])

// The same for sound/thunder.mp3: start and length of each clap
const THUNDER = [ [ 0, 11.5 ], [ 12, 9.8 ], [ 22.3, 17 ] ]

// How far ahead the waves are read. Longer than any recording takes to rise,
// so its loudest moment can be made to meet the crest it belongs to.
export const LOOK_AHEAD = 3.6

const OVERLAP = 6
const RISE = Float32Array.from({ length: 33 }, (_, i) => Math.sin(i / 32 * Math.PI / 2))
const FALL = RISE.slice().reverse()

const clamp = (value, low, high) => Math.min(Math.max(value, low), high)

// The sea, from recordings of real waves.
//
//   bed     a calm shore a little way off, always there
//   foam    the fizz of white water, as loud as there is foam nearby
//   near    a wave passing the viewer, one recording for each crest
//   rock    a wave breaking on the rocks, heard from where it hits
//   splash  a hand in the water
//   rain    as much of it as is falling
//   thunder after lightning, as late as it is far away
export default class SeaSound
{
    constructor(context, { bed, foam, waves }, destination = context.destination)
    {
        this.context = context
        this.waves = waves
        this.recent = new Map()
        this.lastRock = -Infinity
        this.rockRest = 0
        this.lastSplash = -Infinity
        this.fizz = 0            // foam near the viewer
        this.nearness = 1        // 1 at the water, 0 high above it

        const limiter = context.createDynamicsCompressor()
        limiter.threshold.value = -8
        limiter.ratio.value = 5
        limiter.attack.value = 0.01
        limiter.release.value = 0.35
        limiter.connect(destination)

        this.output = context.createGain()
        this.output.gain.value = 0
        this.output.connect(limiter)

        this.bed = this.loop(bed, 0.24)
        this.foam = this.loop(foam, 0)
    }

    // A recording that never ends. What it goes through can be turned up,
    // down and duller.
    loop(buffer, level)
    {
        const gain = this.context.createGain()
        const filter = this.context.createBiquadFilter()
        filter.type = 'lowpass'
        filter.frequency.value = 18000
        gain.gain.value = level
        filter.connect(gain).connect(this.output)
        return { buffer, gain, filter, next: 0 }
    }

    addRain(buffer)
    {
        this.rain = this.loop(buffer, 0)
    }

    fade(level, seconds, when = this.context.currentTime)
    {
        this.output.gain.cancelScheduledValues(when)
        this.output.gain.setTargetAtTime(level, when, seconds / 3)
    }

    // Any recording but the last few used
    choose(marks)
    {
        const recent = this.recent.get(marks) ?? []
        const fresh = marks.filter((mark) => !recent.includes(mark))
        const mark = fresh[Math.floor(Math.random() * fresh.length)]
        this.recent.set(marks, [ mark, ...recent ].slice(0, Math.min(4, marks.length - 1)))
        return mark
    }

    // Plays one mark so that its loudest moment falls at `peakTime`
    play(mark, peakTime, { gain, rate = 1, brightness = 20000, fadeIn = 0.02, lead = Infinity, output = this.output })
    {
        const { context } = this
        const [ start, length, peak ] = mark

        // Skip what should already have been heard, or more than `lead`
        const now = context.currentTime
        const wanted = Math.min(peak / rate, lead)
        const available = Math.max(Math.min(wanted, peakTime - now), 0)
        const offset = peak - available * rate
        const begin = Math.max(peakTime - available, now)
        const duration = (length - offset) / rate

        const source = context.createBufferSource()
        source.buffer = this.waves
        source.playbackRate.value = rate

        const filter = context.createBiquadFilter()
        filter.type = 'lowpass'
        filter.frequency.value = brightness
        filter.Q.value = 0.3

        const level = context.createGain()
        level.gain.setValueAtTime(0, begin)
        level.gain.linearRampToValueAtTime(gain, begin + fadeIn)
        level.gain.setValueAtTime(gain, begin + Math.max(duration - 0.12, fadeIn))
        level.gain.linearRampToValueAtTime(0, begin + duration)

        source.connect(filter).connect(level).connect(output)
        source.start(begin, start + offset, length - offset)
        return source
    }

    // Copies of a loop, each fading into the next
    extend(loop)
    {
        const { context } = this
        const now = context.currentTime
        if(now < loop.next - 0.5)
            return

        const { buffer } = loop
        const first = loop.next === 0
        const start = first ? now + 0.02 : Math.max(loop.next, now + 0.02)
        // Every time round starts somewhere else, so no pattern is learnt
        const offset = Math.random() * buffer.duration * (first ? 0.6 : 0.25)
        const end = start + buffer.duration - offset

        const source = context.createBufferSource()
        source.buffer = buffer
        const level = context.createGain()
        level.gain.setValueAtTime(0, 0)
        level.gain.setValueCurveAtTime(RISE, start, first ? 0.5 : OVERLAP)
        level.gain.setValueCurveAtTime(FALL, end - OVERLAP, OVERLAP - 0.02)
        source.connect(level).connect(loop.filter)
        source.start(start, offset)
        source.onended = () => level.disconnect()

        loop.next = end - OVERLAP
    }

    setListener(position, forward)
    {
        const { listener } = this.context
        this.ear = position
        if(listener.positionX)
        {
            listener.positionX.value = position.x
            listener.positionY.value = position.y
            listener.positionZ.value = position.z
            listener.forwardX.value = forward.x
            listener.forwardY.value = forward.y
            listener.forwardZ.value = forward.z
        }
        else
        {
            listener.setPosition(position.x, position.y, position.z)
            listener.setOrientation(forward.x, forward.y, forward.z, 0, 1, 0)
        }
    }

    // Called every frame. `swell` is the height of the sea at the viewer now,
    // in standard deviations, and `rain` how hard it rains, from 0 to 1.
    update(swell, delta, rain)
    {
        const now = this.context.currentTime
        this.extend(this.bed)
        this.extend(this.foam)

        // From high up the sea is one soft, even sound
        const height = this.ear ? this.ear.y : 0
        this.nearness = 1 - clamp((height - 4) / 26, 0, 1)

        this.bed.gain.gain.setTargetAtTime(0.25 + clamp(swell, -1.5, 2) * 0.045, now, 0.5)
        this.bed.filter.frequency.setTargetAtTime(5000 + this.nearness * 13000, now, 0.4)

        // Foam hisses for a while after the wave that made it
        this.fizz *= Math.exp(-delta / 3.2)
        const level = 1 - Math.exp(-this.fizz * 0.75)
        this.foam.gain.gain.setTargetAtTime((0.035 + level * 0.36) * (0.35 + 0.65 * this.nearness), now, 0.28)
        this.foam.filter.frequency.setTargetAtTime(2600 + level * 12000, now, 0.35)

        // Light rain is a soft patter. Heavy rain has more of everything,
        // the bright hiss of small drops most of all.
        if(this.rain)
        {
            if(rain > 0.01)
                this.extend(this.rain)
            this.rain.gain.gain.setTargetAtTime(rain > 0.01 ? 0.10 + rain * 0.42 : 0, now, 1.5)
            this.rain.filter.frequency.setTargetAtTime(3800 + rain * 10000, now, 1.5)
        }
    }

    // A crest will pass the viewer `ahead` seconds from now
    crest(size, ahead)
    {
        const strength = Math.min(Math.max((size - 0.3) / 1.9, 0), 1)
        const side = this.context.createStereoPanner()
        side.pan.value = Math.random() * 0.9 - 0.45
        side.connect(this.output)

        const source = this.play(this.choose(NEAR), this.context.currentTime + ahead, {
            gain: (0.26 + strength * 0.88) * (0.25 + 0.75 * this.nearness),
            rate: 1.05 - strength * 0.10 + (Math.random() - 0.5) * 0.05,
            brightness: 2600 + strength * 12000,
            fadeIn: 0.25,
            output: side
        })
        source.onended = () => side.disconnect()
        this.fizz += strength * 0.35
    }

    // A crest has just hit the rock
    crash({ point, energy })
    {
        const { context } = this
        const now = context.currentTime
        const away = this.ear ? Math.hypot(this.ear.x - point.x, this.ear.y, this.ear.z - point.z) : 0
        this.fizz += energy * 0.55 / (1 + (away / 16) ** 2)

        // One crest reaches many points one after the other. That is one
        // sound, and only the heavier ones stand out from the wash.
        if(energy < 0.65 || now - this.lastRock < this.rockRest)
            return
        this.lastRock = now
        this.rockRest = 3.2 + Math.random() * 4

        const panner = context.createPanner()
        panner.panningModel = 'HRTF'
        panner.distanceModel = 'inverse'
        panner.refDistance = 14
        panner.rolloffFactor = 0.9
        panner.setPosition(point.x, 1, point.z)
        panner.connect(this.output)

        const source = this.play(this.choose(ROCK), now + 0.55 + away / SPEED_OF_SOUND, {
            gain: 0.12 + energy * 0.26,
            rate: 1.06 - energy * 0.10 + (Math.random() - 0.5) * 0.08,
            fadeIn: 0.3,
            lead: 0.55,
            output: panner
        })
        source.onended = () => panner.disconnect()
    }

    // Lightning was seen at `seen`. Sound takes three seconds a kilometre,
    // and the air swallows the crack of it on the way and leaves the rumble.
    thunder(buffer, seen, bearing, distance)
    {
        const { context } = this
        const when = seen + distance / SPEED_OF_SOUND
        if(when < context.currentTime)
            return

        const [ start, length ] = this.choose(THUNDER)
        const near = clamp(1300 / distance, 0, 1)
        const source = context.createBufferSource()
        source.buffer = buffer
        source.playbackRate.value = 0.92 + Math.random() * 0.14

        const filter = context.createBiquadFilter()
        filter.type = 'lowpass'
        filter.frequency.value = 350 + 3800 * near ** 2
        const level = context.createGain()
        level.gain.value = 0.25 + 0.75 * near
        const panner = context.createPanner()
        panner.panningModel = 'HRTF'
        panner.rolloffFactor = 0
        const { x, z } = this.ear ?? { x: 0, z: 0 }
        panner.setPosition(x + Math.sin(bearing) * 100, 20, z - Math.cos(bearing) * 100)

        source.connect(filter).connect(level).connect(panner).connect(this.output)
        source.start(when, start, length)
        source.onended = () => panner.disconnect()
    }

    // A hand moving through the water
    splash({ speed, pan, distance })
    {
        const now = this.context.currentTime
        const strength = Math.min(speed / 9, 1)
        if(now - this.lastSplash < 0.16)
            return
        this.lastSplash = now

        const side = this.context.createStereoPanner()
        side.pan.value = pan * 0.7
        side.connect(this.output)
        const source = this.play(this.choose(SPLASH), now + 0.07, {
            gain: (0.10 + strength * 0.34) / (0.6 + distance * 0.05),
            rate: 0.86 + Math.random() * 0.3,
            brightness: 1800 + strength * 9000,
            fadeIn: 0.01,
            output: side
        })
        source.onended = () => side.disconnect()
    }
}
