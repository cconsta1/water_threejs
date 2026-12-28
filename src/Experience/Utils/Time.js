import EventEmitter from './EventEmitter.js'

export default class Time extends EventEmitter
{
    constructor()
    {
        super()

        // Setup
        this.start = performance.now()
        this.current = this.start
        this.elapsed = 0
        this.delta = 16      // ms, clamped: drives animation
        this.rawDelta = 16   // ms, unclamped: what the frame actually took

        // Fast displays ask for a frame up to 240 times a second. `divisor`
        // draws every second or third time they do, which looks smoother than
        // now and then missing one.
        this.divisor = 1
        this.interval = 1000 / 60   // ms between two refreshes of the display
        this.asked = this.start
        this.asks = 0
        this.gaps = []

        window.requestAnimationFrame((timestamp) =>
        {
            this.tick(timestamp)
        })
    }

    tick(timestamp)
    {
        window.requestAnimationFrame((nextTimestamp) =>
        {
            this.tick(nextTimestamp)
        })

        this.measure(timestamp)
        if(++this.asks % this.divisor !== 0)
            return

        // The rAF timestamp is the frame's start time, which is steadier
        // than sampling the clock here after other callbacks have run
        this.rawDelta = Math.max(timestamp - this.current, 0)
        this.delta = Math.min(this.rawDelta, 100)
        this.current = timestamp
        this.elapsed = this.current - this.start

        this.trigger('tick')
    }

    // The shortest gaps are the display's own; longer ones are frames that
    // came late
    measure(timestamp)
    {
        this.gaps.push(timestamp - this.asked)
        this.asked = timestamp
        if(this.gaps.length < 60)
            return
        this.gaps.sort((a, b) => a - b)
        this.interval = Math.max(this.gaps[9], 1)
        this.gaps.length = 0
    }
}
