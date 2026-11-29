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

        window.requestAnimationFrame((timestamp) =>
        {
            this.tick(timestamp)
        })
    }

    tick(timestamp)
    {
        // The rAF timestamp is the frame's start time, which is steadier
        // than sampling the clock here after other callbacks have run
        this.rawDelta = Math.max(timestamp - this.current, 0)
        this.delta = Math.min(this.rawDelta, 100)
        this.current = timestamp
        this.elapsed = this.current - this.start

        this.trigger('tick')

        window.requestAnimationFrame((nextTimestamp) =>
        {
            this.tick(nextTimestamp)
        })
    }
}
