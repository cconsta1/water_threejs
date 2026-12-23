import * as THREE from 'three'
import Experience from './Experience.js'
import { colors } from './config.js'
import toneMappingShader from './Shaders/includes/toneMapping.glsl'

// three leaves this hook for a tone curve of your own
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment
    .replace('vec3 CustomToneMapping( vec3 color ) { return color; }', toneMappingShader)

// Renders straight to the canvas, with no post-processing chain. Tone mapping
// and the sRGB conversion run at the end of each shader, and multisampling
// comes from the default framebuffer.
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
        this.setRecovery()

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
            antialias: this.quality.settings.antialias,
            stencil: false,
            powerPreference: 'high-performance'
        })
        this.instance.toneMapping = THREE.CustomToneMapping
        this.instance.outputColorSpace = THREE.SRGBColorSpace
        this.instance.setClearColor(colors.background)
        this.instance.setSize(this.sizes.width, this.sizes.height)
        this.instance.setPixelRatio(this.quality.pixelRatio)
    }

    // Phones take the GPU away from pages in the background. The noise, sky
    // and waves live only there, so start afresh when it comes back.
    setRecovery()
    {
        this.onRestored = () => window.location.reload()
        this.canvas.addEventListener('webglcontextrestored', this.onRestored)
    }

    destroy()
    {
        this.canvas.removeEventListener('webglcontextrestored', this.onRestored)
        this.instance.dispose()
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
