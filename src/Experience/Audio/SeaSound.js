const SPEED_OF_SOUND = 343

// Seeded only by Math.random: every channel of every loop is different, so
// the layers never line up into something recognisable
function noiseBuffer(context, seconds, kind)
{
    const length = Math.floor(seconds * context.sampleRate)
    const buffer = context.createBuffer(2, length, context.sampleRate)
    // Extra samples at the end are folded over the start to hide the seam
    const seam = Math.floor(0.25 * context.sampleRate)

    for(let channel = 0; channel < 2; channel++)
    {
        const raw = new Float32Array(length + seam)
        let b0 = 0, b1 = 0, b2 = 0, brown = 0

        for(let i = 0; i < raw.length; i++)
        {
            const white = Math.random() * 2 - 1
            if(kind === 'white')
            {
                raw[i] = white * 0.5
            }
            else if(kind === 'pink')
            {
                b0 = 0.99765 * b0 + white * 0.0990460
                b1 = 0.96300 * b1 + white * 0.2965164
                b2 = 0.57000 * b2 + white * 1.0526913
                raw[i] = (b0 + b1 + b2 + white * 0.1848) * 0.16
            }
            else
            {
                brown = (brown + 0.02 * white) / 1.02
                raw[i] = brown * 3.2
            }
        }

        const data = buffer.getChannelData(channel)
        for(let i = 0; i < length; i++)
        {
            const t = i < seam ? i / seam : 1
            data[i] = raw[i] * Math.sqrt(t) + (i < seam ? raw[length + i] * Math.sqrt(1 - t) : 0)
        }
    }
    return buffer
}

// Thousands of tiny bubbles popping: the fizz of foam as it drains
function fizzBuffer(context, seconds)
{
    const length = Math.floor(seconds * context.sampleRate)
    const buffer = context.createBuffer(2, length, context.sampleRate)

    for(let channel = 0; channel < 2; channel++)
    {
        const data = buffer.getChannelData(channel)
        const pops = Math.floor(seconds * 900)
        for(let n = 0; n < pops; n++)
        {
            const start = Math.floor(Math.random() * length)
            const frequency = 2200 + Math.random() ** 2 * 7000
            const decay = 0.0008 + Math.random() * 0.0028
            const gain = Math.random() ** 3 * 0.55
            // A decaying sine, by recurrence: no sin or exp per sample
            const samples = Math.floor(decay * 6 * context.sampleRate)
            const step = 2 * Math.PI * frequency / context.sampleRate
            const fade = Math.exp(-1 / (decay * context.sampleRate))
            const turn = 2 * fade * Math.cos(step)
            const loss = fade * fade
            let last = 0
            let current = gain * fade * Math.sin(step)
            for(let i = 1; i < samples; i++)
            {
                data[(start + i) % length] += current
                const next = turn * current - loss * last
                last = current
                current = next
            }
        }
    }
    return buffer
}

// The sound of the sea, synthesised. There are no recordings and no loops of
// a wave breaking: noise and bubbles are shaped, moment by moment, by the
// same waves that are on screen.
//
//   far     low roar of the open sea, always there, breathing with the swell
//   wave    the body of each crest as it passes under the viewer
//   foam    hiss that follows a crest and takes a few seconds to drain
//   rocks   the wash around the stacks, heard from where they stand
//   breaks  a thump and a burst of spray when a crest hits one
//   drops   single bubbles, from the small waves close by
//
// Takes any AudioContext, so it can also be rendered offline.
export default class SeaSound
{
    constructor(context, destination = context.destination)
    {
        this.context = context
        this.foamLevel = 0
        this.rockLevel = 0
        this.lastTime = null

        this.buffers = {
            white: noiseBuffer(context, 7, 'white'),
            pink: noiseBuffer(context, 11, 'pink'),
            brown: noiseBuffer(context, 13, 'brown'),
            fizz: fizzBuffer(context, 5)
        }

        const limiter = context.createDynamicsCompressor()
        limiter.threshold.value = -9
        limiter.ratio.value = 6
        limiter.attack.value = 0.004
        limiter.release.value = 0.3
        limiter.connect(destination)

        this.output = context.createGain()
        this.output.gain.value = 0
        this.output.connect(limiter)

        this.far = this.layer('brown', [ [ 'lowpass', 260 ], [ 'highpass', 38 ] ], this.output)
        this.wave = this.layer('pink', [ [ 'lowpass', 500 ], [ 'highpass', 90 ] ], this.output)
        this.foam = this.layer('white', [ [ 'highpass', 1700 ], [ 'lowpass', 6500 ] ], this.output)
        this.fizz = this.layer('fizz', [ [ 'highpass', 1500 ] ], this.output)

        this.rockPanner = this.panner()
        this.rockWash = this.layer('pink', [ [ 'lowpass', 900 ], [ 'highpass', 160 ] ], this.rockPanner)
        this.rockFizz = this.layer('white', [ [ 'highpass', 2400 ], [ 'lowpass', 8000 ] ], this.rockPanner)
    }

    // A looping noise source through a chain of filters
    layer(buffer, filters, destination)
    {
        const source = this.context.createBufferSource()
        source.buffer = this.buffers[buffer]
        source.loop = true

        let node = source
        const chain = filters.map(([ type, frequency ]) =>
        {
            const filter = this.context.createBiquadFilter()
            filter.type = type
            filter.frequency.value = frequency
            filter.Q.value = 0.5
            node.connect(filter)
            node = filter
            return filter
        })

        const gain = this.context.createGain()
        gain.gain.value = 0
        node.connect(gain)
        gain.connect(destination)
        source.start(0, Math.random() * source.buffer.duration)

        return { gain: gain.gain, filters: chain }
    }

    panner(x = 0, y = 0, z = 0)
    {
        const panner = this.context.createPanner()
        panner.panningModel = 'HRTF'
        panner.distanceModel = 'inverse'
        panner.refDistance = 22
        panner.rolloffFactor = 0.9
        panner.connect(this.output)
        this.place(panner, x, y, z)
        return panner
    }

    place(panner, x, y, z)
    {
        if(panner.positionX)
        {
            panner.positionX.value = x
            panner.positionY.value = y
            panner.positionZ.value = z
        }
        else
        {
            panner.setPosition(x, y, z)
        }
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

    distanceTo(point)
    {
        return this.ear
            ? Math.hypot(this.ear.x - point.x, this.ear.y, this.ear.z - point.z)
            : 0
    }

    fade(level, seconds, when = this.context.currentTime)
    {
        this.output.gain.cancelScheduledValues(when)
        this.output.gain.setTargetAtTime(level, when, seconds / 3)
    }

    // Called every frame with the state of the sea
    update(surf, when = this.context.currentTime)
    {
        const delta = this.lastTime === null ? 0 : Math.max(when - this.lastTime, 0)
        this.lastTime = when

        const { deviation, viewer, points } = surf

        // 0 in a deep trough, 1 under a big crest. The speed term leads the
        // crest slightly, as the sound of an arriving wave does.
        const level = (viewer.height + viewer.speed * 0.10) / deviation
        const crest = Math.min(Math.max((level + 1.1) / 3.1, 0), 1.15)
        const swell = crest ** 2.4

        // Foam follows quickly and drains slowly
        const foamTarget = swell * 0.95
        const foamRate = foamTarget > this.foamLevel ? 3.2 : 0.62
        this.foamLevel += (foamTarget - this.foamLevel) * (1 - Math.exp(-delta * foamRate))

        const set = (param, value, lag = 0.07) => param.setTargetAtTime(value, when, lag)
        set(this.far.gain, 0.11 + swell * 0.20, 0.2)
        set(this.wave.gain, 0.02 + swell * 0.62)
        set(this.wave.filters[0].frequency, 260 + swell * 1500)
        set(this.foam.gain, 0.004 + this.foamLevel ** 1.5 * 0.105)
        set(this.foam.filters[1].frequency, 3000 + this.foamLevel * 6000)
        set(this.fizz.gain, 0.02 + this.foamLevel * 0.13)

        // Water climbing and falling at the foot of the stacks. Only the part
        // nearest the viewer counts: averaged all the way round, crests and
        // troughs cancel and the rhythm is lost.
        if(points.length > 0)
        {
            const away = points.map((point) => this.distanceTo(point))
            const closest = Math.min(...away)
            let height = 0
            let x = 0
            let z = 0
            let total = 0
            points.forEach((point, i) =>
            {
                const weight = Math.exp((closest - away[i]) / 3)
                height += point.height * weight
                x += point.x * weight
                z += point.z * weight
                total += weight
            })
            this.place(this.rockPanner, x / total, 0.5, z / total)

            const climb = Math.min(Math.max((height / total / deviation + 0.9) / 2.6, 0), 1.2) ** 2
            const rate = climb > this.rockLevel ? 5 : 0.9
            this.rockLevel += (climb - this.rockLevel) * (1 - Math.exp(-delta * rate))
            set(this.rockWash.gain, 0.02 + climb * 0.62)
            set(this.rockWash.filters[0].frequency, 380 + climb * 1300)
            set(this.rockFizz.gain, 0.003 + this.rockLevel ** 1.4 * 0.10)
        }

        // Small waves slapping nearby
        const liveliness = 1.5 + Math.abs(viewer.speed) / deviation * 5
        if(Math.random() < liveliness * delta)
            this.drop(when + Math.random() * 0.05)
    }

    // One bubble closing: a short tone that rises as it shrinks
    drop(when)
    {
        const { context } = this
        const pitch = 420 + Math.random() ** 2 * 1500
        const length = 0.03 + Math.random() * 0.07

        const tone = context.createOscillator()
        tone.frequency.setValueAtTime(pitch, when)
        tone.frequency.exponentialRampToValueAtTime(pitch * (1.15 + Math.random() * 0.5), when + length)

        const gain = context.createGain()
        const level = 0.006 + Math.random() ** 2 * 0.03
        gain.gain.setValueAtTime(0, when)
        gain.gain.linearRampToValueAtTime(level, when + 0.003)
        gain.gain.exponentialRampToValueAtTime(0.0001, when + length)

        const side = context.createStereoPanner()
        side.pan.value = Math.random() * 1.6 - 0.8

        tone.connect(gain).connect(side).connect(this.output)
        tone.start(when)
        tone.stop(when + length + 0.02)
        tone.onended = () => side.disconnect()
    }

    // A crest hitting a stack
    crash({ point, energy }, when = this.context.currentTime)
    {
        // One crest reaches many points one after the other. That is one
        // sound, unless a clearly bigger hit follows, and the weak ones are
        // already in the wash.
        const since = when - (this.lastCrash?.when ?? -Infinity)
        if(energy < 0.5 || (since < 2.6 && energy < this.lastCrash.energy * 1.4))
            return
        this.lastCrash = { when, energy }

        const { context } = this
        const start = when + this.distanceTo(point) / SPEED_OF_SOUND
        const panner = this.panner(point.x, 1, point.z)
        const length = 1.5 + energy * 1.4

        const burst = (buffer, type, from, to, level, attack, decay) =>
        {
            const source = context.createBufferSource()
            source.buffer = this.buffers[buffer]
            source.loop = true

            const filter = context.createBiquadFilter()
            filter.type = type
            filter.Q.value = 0.6
            filter.frequency.setValueAtTime(from, start)
            filter.frequency.exponentialRampToValueAtTime(to, start + decay)

            const gain = context.createGain()
            gain.gain.setValueAtTime(0, start)
            gain.gain.linearRampToValueAtTime(level * energy, start + attack)
            gain.gain.setTargetAtTime(0, start + attack, decay / 3)

            source.connect(filter).connect(gain).connect(panner)
            source.start(start, Math.random() * source.buffer.duration)
            source.stop(start + length + 0.5)
            return source
        }

        burst('brown', 'lowpass', 190, 70, 1.5, 0.03, 0.55)
        burst('pink', 'lowpass', 2600, 420, 0.85, 0.06, 1.0)
        const last = burst('white', 'highpass', 1500, 3800, 0.17, 0.16, length)
        last.onended = () => panner.disconnect()
    }
}
