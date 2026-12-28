import EventEmitter from './EventEmitter.js'
import Experience from '../Experience.js'
import { quality as qualityConfig } from '../config.js'

// Fits the scene to the device.
//
// 1. A level, chosen once, sets how much there is to draw.
// 2. The pixel ratio starts from a megapixel budget rather than from
//    devicePixelRatio: a large Retina panel at 2x asks for 6-23 megapixels.
// 3. Then it measures. A fast display that the GPU cannot keep up with gets
//    every second frame instead, evenly spaced.
// 4. Below that, once a second it steps the pixel ratio down when the GPU is
//    falling behind, or back up to where it started when there is headroom.
//    A ratio that has failed is remembered for a while, so it does not
//    bounce: every change makes new buffers, and that can be seen.
export default class Quality extends EventEmitter
{
    constructor()
    {
        super()

        this.experience = new Experience()
        this.sizes = this.experience.sizes
        this.time = this.experience.time
        this.debug = this.experience.debug

        this.parameters = { ...qualityConfig }
        this.level = this.chooseLevel()
        this.settings = this.parameters.levels[this.level]

        this.frames = 0
        this.windowTime = 0
        this.headroomWindows = 0
        this.ceiling = Infinity      // last ratio known to be too slow
        this.ceilingExpires = 0
        this.failures = 0            // steps up that had to be taken back
        this.refreshCap = Infinity   // frame rate the browser will not exceed
        this.capExpires = 0
        this.trial = null            // the step down being judged
        this.late = 0                // frames that missed their turn
        this.behind = 0              // seconds in a row with too many of them
        this.fps = 0
        this.adaptive = true

        this.evaluate()
        this.setDebug()
    }

    // iPads call themselves Macs, so go by the pointer and not the name
    chooseLevel()
    {
        const touch = window.matchMedia('(pointer: coarse)').matches
        if(touch)
            return Math.min(window.screen.width, window.screen.height) < 600 ? 'low' : 'medium'

        return navigator.hardwareConcurrency <= 4 ? 'medium' : 'high'
    }

    // Starting point, and the ceiling for upward steps
    evaluate()
    {
        const { megapixels, minPixelRatio } = this.settings
        const area = this.sizes.width * this.sizes.height

        const sharpest = Math.min(window.devicePixelRatio, this.parameters.maxPixelRatio)
        const budget = Math.sqrt(megapixels * 1e6 / area)
        const ratio = Math.min(Math.max(budget, minPixelRatio), sharpest)
        this.maxRatio = ratio

        // A resize keeps whatever the measurements have settled on, if lower
        this.pixelRatio = this.pixelRatio ? Math.min(this.pixelRatio, ratio) : ratio
        this.ceiling = Infinity
        this.trial = null
        this.behind = 0
        this.time.divisor = 1
        this.restart()
    }

    restart()
    {
        this.frames = 0
        this.late = 0
        this.windowTime = 0
    }

    setRatio(ratio)
    {
        ratio = Math.min(Math.max(ratio, this.settings.minPixelRatio), this.maxRatio)

        if(Math.abs(ratio - this.pixelRatio) < 0.01)
            return

        this.pixelRatio = ratio
        this.trigger('change')
    }

    // Called every frame with the frame's duration in milliseconds
    update(delta)
    {
        // A stall (tab in the background, a debugger) says nothing about
        // the GPU; drop the measurement window rather than react to it
        if(delta > 250)
        {
            this.restart()
            return
        }

        this.frames++
        this.windowTime += delta
        if(delta > this.time.interval * this.time.divisor * 1.4)
            this.late++

        if(this.windowTime < 1000)
            return

        this.fps = (this.frames * 1000) / this.windowTime
        const late = this.late / this.frames
        this.restart()

        if(this.adaptive && !this.pace(late))
            this.adapt(performance.now())
    }

    // Whether the display is fast enough to skip some of its frames. While
    // it is, that is the only thing that changes.
    pace(late)
    {
        const { time } = this
        const slower = 1000 / time.interval / (time.divisor + 1)
        if(slower < 48)
            return false

        this.behind = late > 0.08 ? this.behind + 1 : 0
        if(this.behind >= 2)
        {
            this.behind = 0
            time.divisor++
        }
        return true
    }

    adapt(now)
    {
        if(now > this.capExpires)
            this.refreshCap = Infinity

        if(this.trial && this.judgeTrial(now))
            return

        const target = Math.min(this.parameters.targetFps, this.refreshCap * 0.9)
        const upgrade = Math.min(this.parameters.upgradeFps, this.refreshCap * 0.96)

        if(this.fps < target)
        {
            // Pixel cost scales with ratio squared; aim straight for the target
            const scale = Math.max(Math.sqrt(this.fps / upgrade), 0.7)
            const before = this.pixelRatio
            this.headroomWindows = 0
            if(this.climbed)
                this.failures++
            this.climbed = false
            this.setRatio(before * scale)

            if(this.pixelRatio < before)
            {
                this.trial = { ratio: before, fps: this.fps }
                this.ceiling = before
                // Longer every time, or it would never come to rest
                this.ceilingExpires = now + 60000 * 2 ** Math.min(this.failures, 4)
            }
        }
        else if(this.fps >= upgrade && this.pixelRatio < this.maxRatio)
        {
            this.headroomWindows++

            if(now > this.ceilingExpires)
                this.ceiling = Infinity
            // Stepping up has failed before, so leave it alone for now
            else if(this.failures > 0)
                return

            // Sustained headroom only, and never back up to a ratio that failed
            const next = Math.min(this.pixelRatio * 1.12, this.ceiling * 0.97)
            if(this.headroomWindows >= 3 && next > this.pixelRatio)
            {
                this.headroomWindows = 0
                this.climbed = true
                this.setRatio(next)
            }
        }
        else
        {
            this.headroomWindows = 0
        }
    }

    // Fewer pixels, same frame rate: then pixels were not the problem. That
    // is what iPhones do in Low Power Mode, which holds pages at 30fps. Give
    // the sharpness back and take that rate as the goal for a while.
    judgeTrial(now)
    {
        const { ratio, fps } = this.trial
        this.trial = null

        const fewerPixels = 1 - (this.pixelRatio / ratio) ** 2
        if(fewerPixels < 0.15 || this.fps > fps * 1.06)
            return false

        this.refreshCap = Math.max(this.fps, fps)
        this.capExpires = now + 60000
        this.ceiling = Infinity
        this.setRatio(ratio)
        return true
    }

    setDebug()
    {
        if(!this.debug.active)
            return

        const folder = this.debug.ui.addFolder('quality')

        folder.add(this, 'adaptive')
        folder.add(this, 'fps').listen().disable()
        folder.add(this, 'pixelRatio').listen().disable()
        folder.add(this, 'level').disable()
    }
}
