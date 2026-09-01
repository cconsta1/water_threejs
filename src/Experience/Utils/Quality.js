import Experience from '../Experience.js'
import { quality as qualityConfig } from '../config.js'

// Picks a render scale from how many pixels the display actually asks for.
//
// A 5K Retina panel at devicePixelRatio 2 wants ~23 megapixels per frame.
// The ocean fragment shader runs several octaves of simplex noise per pixel,
// so cost scales directly with that number and a naive setPixelRatio(2) drops
// a large display to a fraction of the framerate of a small one.
export default class Quality
{
    constructor()
    {
        this.experience = new Experience()
        this.sizes = this.experience.sizes
        this.debug = this.experience.debug

        this.parameters = { ...qualityConfig }

        this.evaluate()
        this.setDebug()
    }

    evaluate()
    {
        const nativePixelRatio = Math.min(window.devicePixelRatio, this.parameters.maxPixelRatio)
        const megapixels = (this.sizes.width * this.sizes.height * nativePixelRatio ** 2) / 1e6

        // Walk down the tiers until the frame fits the budget
        let ratio = nativePixelRatio

        if(megapixels > this.parameters.megapixelBudget)
        {
            ratio = Math.sqrt(
                (this.parameters.megapixelBudget * 1e6) / (this.sizes.width * this.sizes.height)
            )
            ratio = Math.max(ratio, this.parameters.minPixelRatio)
        }

        this.pixelRatio = ratio

        // Mesh density follows the same budget: there is no point shading a
        // 512x512 grid of vertices into a quarter-resolution buffer.
        this.oceanSegments = megapixels > this.parameters.megapixelBudget * 1.6
            ? this.parameters.oceanSegmentsLow
            : this.parameters.oceanSegmentsHigh

        this.megapixels = megapixels
    }

    setDebug()
    {
        if(!this.debug.active)
            return

        this.debugFolder = this.debug.ui.addFolder('quality')

        this.debugFolder.add(this, 'pixelRatio').listen().disable()
        this.debugFolder.add(this, 'megapixels').listen().disable()
        this.debugFolder.add(this, 'oceanSegments').listen().disable()
    }
}
