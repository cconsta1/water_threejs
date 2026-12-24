import * as THREE from 'three'
import { renderPass } from './Utils/FullscreenPass.js'
import passVertexShader from './Shaders/bake/vertex.glsl'
import downsampleShader from './Shaders/post/downsample.glsl'
import upsampleShader from './Shaders/post/upsample.glsl'
import compositeShader from './Shaders/post/composite.glsl'

const LEVELS = 6

// The scene is drawn in plain light, with no upper limit, and turned into a
// picture here. Bright things spill over their surroundings, through a chain
// of ever smaller copies, as they do in an eye that has got used to the dark.
export default class Post
{
    constructor(renderer, samples)
    {
        this.renderer = renderer
        this.size = new THREE.Vector2()

        const target = (options = {}) => new THREE.WebGLRenderTarget(4, 4, {
            type: THREE.HalfFloatType,
            minFilter: THREE.LinearFilter,
            magFilter: THREE.LinearFilter,
            depthBuffer: false,
            ...options
        })
        this.scene = target({ depthBuffer: true, samples })
        this.down = Array.from({ length: LEVELS }, () => target())
        this.up = Array.from({ length: LEVELS - 1 }, () => target())

        const pass = (fragmentShader, uniforms) => new THREE.ShaderMaterial({
            vertexShader: passVertexShader,
            fragmentShader,
            uniforms,
            depthTest: false,
            depthWrite: false
        })
        this.downsample = pass(downsampleShader, {
            uSource: { value: null },
            uTexel: { value: new THREE.Vector2() }
        })
        this.upsample = pass(upsampleShader, {
            uSource: { value: null },
            uWider: { value: null },
            uTexel: { value: new THREE.Vector2() },
            uSpread: { value: 0.62 }
        })
        this.composite = pass(compositeShader, {
            uScene: { value: this.scene.texture },
            uGlare: { value: this.up[0].texture },
            uGlareAmount: { value: 0.13 },
            uSeed: { value: 0 },
            uNight: { value: 0 }
        })
    }

    fit()
    {
        this.renderer.getDrawingBufferSize(this.size)
        const { x, y } = this.size
        if(this.scene.width === x && this.scene.height === y)
            return

        this.scene.setSize(x, y)
        this.down.forEach((target, i) =>
        {
            const scale = 2 ** (i + 1)
            const width = Math.max(Math.round(x / scale), 1)
            const height = Math.max(Math.round(y / scale), 1)
            target.setSize(width, height)
            this.up[i]?.setSize(width, height)
        })
    }

    render(scene, camera)
    {
        const { renderer } = this
        this.fit()

        renderer.setRenderTarget(this.scene)
        renderer.render(scene, camera)
        renderer.setRenderTarget(null)

        let source = this.scene
        for(const target of this.down)
        {
            this.downsample.uniforms.uSource.value = source.texture
            this.downsample.uniforms.uTexel.value.set(1 / source.width, 1 / source.height)
            renderPass(renderer, this.downsample, target)
            source = target
        }

        for(let i = LEVELS - 2; i >= 0; i--)
        {
            this.upsample.uniforms.uSource.value = this.down[i].texture
            this.upsample.uniforms.uWider.value = source.texture
            this.upsample.uniforms.uTexel.value.set(1 / source.width, 1 / source.height)
            renderPass(renderer, this.upsample, this.up[i])
            source = this.up[i]
        }

        this.composite.uniforms.uSeed.value = Math.random() * 500
        renderPass(renderer, this.composite, null)
    }

    destroy()
    {
        for(const target of [ this.scene, ...this.down, ...this.up ])
            target.dispose()
        for(const material of [ this.downsample, this.upsample, this.composite ])
            material.dispose()
    }
}
