import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import GradePass from './Passes/GradePass.js'
import Experience from './Experience.js'
import { renderer as rendererConfig, bloom as bloomConfig } from './config.js'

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
        this.setComposer()
    }

    setInstance()
    {
        this.instance = new THREE.WebGLRenderer({
            canvas: this.canvas,
            antialias: true,
            powerPreference: 'high-performance'
        })
        this.instance.toneMapping = THREE.ACESFilmicToneMapping
        this.instance.toneMappingExposure = rendererConfig.toneMappingExposure
        this.instance.outputColorSpace = THREE.SRGBColorSpace
        this.instance.setClearColor(rendererConfig.clearColor)
        this.instance.setSize(this.sizes.width, this.sizes.height)
        this.instance.setPixelRatio(this.quality.pixelRatio)
    }

    setComposer()
    {
        // The grade pass isolates the sky by depth, so the composer's
        // render target needs a depth texture attached.
        const renderTarget = new THREE.WebGLRenderTarget(
            this.sizes.width,
            this.sizes.height,
            {
                samples: 4,
                type: THREE.HalfFloatType
            }
        )
        renderTarget.depthTexture = new THREE.DepthTexture(this.sizes.width, this.sizes.height)
        renderTarget.depthTexture.type = THREE.UnsignedIntType

        this.renderTarget = renderTarget
        this.composer = new EffectComposer(this.instance, renderTarget)
        this.composer.setSize(this.sizes.width, this.sizes.height)
        this.composer.setPixelRatio(this.quality.pixelRatio)

        this.composer.addPass(new RenderPass(this.scene, this.camera.instance))

        // Subtle bloom, so only the sun glints on the crests blow out
        this.bloomPass = new UnrealBloomPass(
            new THREE.Vector2(this.sizes.width, this.sizes.height),
            bloomConfig.strength,
            bloomConfig.radius,
            bloomConfig.threshold
        )
        this.composer.addPass(this.bloomPass)

        this.composer.addPass(new OutputPass())

        // Grade last, so it works on the tone-mapped, display-referred image
        // RenderPass writes the scene (and its depth) into the composer's
        // write buffer, which is renderTarget2 after the swap. That is the
        // one carrying this frame's depth when the grade pass runs.
        this.gradePass = new GradePass()
        this.gradePass.uniforms.tDepth.value = this.composer.renderTarget2.depthTexture
        this.gradePass.setDebug(this.experience.debug)
        this.composer.addPass(this.gradePass)
    }

    resize()
    {
        // Re-derive the budget: the window may have moved to another display
        this.quality.evaluate()

        this.instance.setSize(this.sizes.width, this.sizes.height)
        this.instance.setPixelRatio(this.quality.pixelRatio)

        this.composer.setSize(this.sizes.width, this.sizes.height)
        this.composer.setPixelRatio(this.quality.pixelRatio)

        this.renderTarget.depthTexture.image.width = this.sizes.width * this.sizes.pixelRatio
        this.renderTarget.depthTexture.image.height = this.sizes.height * this.sizes.pixelRatio
        this.renderTarget.depthTexture.needsUpdate = true
    }

    update()
    {
        this.composer.render()
    }
}
