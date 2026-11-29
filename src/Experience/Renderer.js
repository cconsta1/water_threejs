import * as THREE from 'three'
import Experience from './Experience.js'
import { renderer as rendererConfig } from './config.js'

// Renders straight to the canvas. There is no post-processing chain:
// tone mapping and the sRGB conversion happen at the end of each shader,
// and multisampling comes from the default framebuffer.
//
// The previous version ran a 4x MSAA half-float target, a luminosity pass,
// ten bloom blurs, an output pass and a grade pass — five full-screen
// round trips through memory every frame before anything was shaded.
export default class Renderer
{
    constructor()
    {
        this.experience = new Experience()
        this.canvas = this.experience.canvas
        this.sizes = this.experience.sizes
        this.scene = this.experience.scene
        this.camera = this.experience.camera
        this.quality = this.experience.quality

        this.setInstance()

        // Adaptive resolution: Quality decides, the renderer follows
        this.quality.on('change', () =>
        {
            this.instance.setPixelRatio(this.quality.pixelRatio)
        })
    }

    setInstance()
    {
        this.instance = new THREE.WebGLRenderer({
            canvas: this.canvas,
            antialias: true,
            stencil: false,
            powerPreference: 'high-performance'
        })
        this.instance.toneMapping = THREE.NeutralToneMapping
        this.instance.toneMappingExposure = rendererConfig.toneMappingExposure
        this.instance.outputColorSpace = THREE.SRGBColorSpace
        this.instance.setClearColor(rendererConfig.clearColor)
        this.instance.setSize(this.sizes.width, this.sizes.height)
        this.instance.setPixelRatio(this.quality.pixelRatio)
    }

    resize()
    {
        // Re-derive the budget: the window may have moved to another display
        this.quality.evaluate()

        this.instance.setSize(this.sizes.width, this.sizes.height)
        this.instance.setPixelRatio(this.quality.pixelRatio)
    }

    update()
    {
        this.instance.render(this.scene, this.camera.instance)
    }
}
