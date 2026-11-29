import EventEmitter from './EventEmitter.js'
import Experience from '../Experience.js'
import { quality as qualityConfig, ocean as oceanConfig } from '../config.js'

// Keeps the frame rate up by owning the render resolution.
//
// 1. A starting pixel ratio from a megapixel budget, rather than trusting
//    devicePixelRatio: a large Retina panel at 2x asks for 6-23 megapixels.
// 2. Then it measures. Once a second it looks at the real frame rate and
//    steps the pixel ratio down when the GPU is falling behind, or back up
//    when there is headroom. A ratio that has already failed is remembered
//    for a while, so it does not bounce between two levels.
export default class Quality extends EventEmitter
{
    constructor()
    {
        super()

        this.experience = new Experience()
        this.sizes = this.experience.sizes
        this.debug = this.experience.debug

        this.parameters = { ...qualityConfig }

        this.frames = 0
        this.windowTime = 0
        this.headroomWindows = 0
        this.ceiling = Infinity      // last ratio known to be too slow
        this.ceilingExpires = 0
        this.fps = 0
        this.adaptive = true

        this.evaluate()

        // Small screens and weak devices get a coarser sea mesh
        this.oceanCellSize = this.megapixels < 1.2 || navigator.hardwareConcurrency <= 4
            ? this.parameters.cellSizeLow
            : oceanConfig.cellSize

        this.setDebug()
    }

    // Starting point, and the ceiling for upward steps
    evaluate()
    {
        const { maxPixelRatio, minPixelRatio, megapixelBudget } = this.parameters
        const area = this.sizes.width * this.sizes.height

        this.maxRatio = Math.min(window.devicePixelRatio, maxPixelRatio)
        this.megapixels = (area * this.maxRatio ** 2) / 1e6

        let ratio = this.maxRatio
        if(this.megapixels > megapixelBudget)
            ratio = Math.max(Math.sqrt((megapixelBudget * 1e6) / area), minPixelRatio)

        // A resize keeps whatever the measurements have settled on, if lower
        this.pixelRatio = this.pixelRatio ? Math.min(this.pixelRatio, ratio) : ratio
        this.ceiling = Infinity
    }

    setRatio(ratio)
    {
        const { minPixelRatio } = this.parameters
        ratio = Math.min(Math.max(ratio, minPixelRatio), this.maxRatio)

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
            this.frames = 0
            this.windowTime = 0
            return
        }

        this.frames++
        this.windowTime += delta

        if(this.windowTime < 1000)
            return

        this.fps = (this.frames * 1000) / this.windowTime
        this.frames = 0
        this.windowTime = 0

        if(!this.adaptive)
            return

        const now = performance.now()
        const { targetFps, upgradeFps } = this.parameters

        if(this.fps < targetFps)
        {
            // Pixel cost scales with ratio squared; aim straight for the target
            const scale = Math.max(Math.sqrt(this.fps / upgradeFps), 0.7)
            this.ceiling = this.pixelRatio
            this.ceilingExpires = now + 20000
            this.headroomWindows = 0
            this.setRatio(this.pixelRatio * scale)
        }
        else if(this.fps >= upgradeFps && this.pixelRatio < this.maxRatio)
        {
            this.headroomWindows++

            if(now > this.ceilingExpires)
                this.ceiling = Infinity

            // Sustained headroom only, and never back up to a ratio that failed
            const next = Math.min(this.pixelRatio * 1.12, this.ceiling * 0.97)
            if(this.headroomWindows >= 3 && next > this.pixelRatio)
            {
                this.headroomWindows = 0
                this.setRatio(next)
            }
        }
        else
        {
            this.headroomWindows = 0
        }
    }

    setDebug()
    {
        if(!this.debug.active)
            return

        const folder = this.debug.ui.addFolder('quality')

        folder.add(this, 'adaptive')
        folder.add(this, 'fps').listen().disable()
        folder.add(this, 'pixelRatio').listen().disable()
        folder.add(this, 'megapixels').listen().disable()
        folder.add(this, 'oceanCellSize').disable()
    }
}
