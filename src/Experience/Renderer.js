import * as THREE from 'three'
import Experience from './Experience.js'
import Post from './Post.js'
import { colors } from './config.js'
import toneMappingShader from './Shaders/includes/toneMapping.glsl'

const RELOADS_KEY = 'cyprus-sea:reloads'

// three leaves this hook for a tone curve of your own
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment
    .replace('vec3 CustomToneMapping( vec3 color ) { return color; }', toneMappingShader)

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
            // Smooth edges come from the target the scene is drawn into
            antialias: false,
            stencil: false,
            powerPreference: 'high-performance'
        })
        this.instance.toneMapping = THREE.CustomToneMapping
        this.instance.outputColorSpace = THREE.SRGBColorSpace
        this.instance.setClearColor(colors.background)
        this.instance.setSize(this.sizes.width, this.sizes.height)
        this.instance.setPixelRatio(this.quality.pixelRatio)
        this.post = new Post(this.instance, this.quality.settings.samples)
    }

    // Phones take the GPU away from pages in the background. The noise, sky
    // and waves live only there, so start afresh when it comes back.
    setRecovery()
    {
        const reload = () => window.location.reload()

        // Sometimes the GPU never says it is back. Do not wait for ever, but
        // do not go round in circles either.
        this.onLost = () =>
        {
            this.recovery = setInterval(() =>
            {
                if(document.hidden)
                    return
                clearInterval(this.recovery)
                try
                {
                    const tries = Number(sessionStorage.getItem(RELOADS_KEY))
                    if(tries < 2)
                    {
                        sessionStorage.setItem(RELOADS_KEY, tries + 1)
                        reload()
                    }
                }
                catch { /* no way to count, so leave it to the visitor */ }
            }, 3000)
        }
        this.onRestored = reload
        this.canvas.addEventListener('webglcontextlost', this.onLost)
        this.canvas.addEventListener('webglcontextrestored', this.onRestored)
    }

    // It is running, so whatever went wrong before is behind us
    settled()
    {
        try { sessionStorage.removeItem(RELOADS_KEY) }
        catch { /* nothing was stored either */ }
    }

    // Compiles every shader without holding up the page. Doing it during the
    // first frame can freeze a phone for long enough to lose the GPU.
    async prepare()
    {
        this.instance.setRenderTarget(this.post.scene)
        const compiled = this.instance.compileAsync(this.scene, this.camera.instance)
        this.instance.setRenderTarget(null)
        await compiled
    }

    destroy()
    {
        clearInterval(this.recovery)
        this.canvas.removeEventListener('webglcontextlost', this.onLost)
        this.canvas.removeEventListener('webglcontextrestored', this.onRestored)
        this.post.destroy()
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
        this.post.render(this.scene, this.camera.instance)
    }
}
