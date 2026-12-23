import * as THREE from 'three'
import Experience from '../Experience.js'
import { renderPass } from '../Utils/FullscreenPass.js'
import bakeVertexShader from '../Shaders/bake/vertex.glsl'
import noiseShader from '../Shaders/bake/noise.glsl'
import cloudNoiseShader from '../Shaders/bake/cloudNoise.glsl'

// Noise textures, rendered once on the GPU at startup
export default class Textures
{
    constructor()
    {
        this.experience = new Experience()
        this.renderer = this.experience.renderer.instance

        this.setNoise()
        this.setCloudNoise()
    }

    material(fragmentShader, uniforms = {})
    {
        return new THREE.ShaderMaterial({
            vertexShader: bakeVertexShader,
            fragmentShader,
            uniforms,
            depthTest: false,
            depthWrite: false
        })
    }

    setNoise()
    {
        this.noiseTarget = new THREE.WebGLRenderTarget(1024, 1024, {
            type: THREE.HalfFloatType,
            wrapS: THREE.RepeatWrapping,
            wrapT: THREE.RepeatWrapping,
            minFilter: THREE.LinearMipmapLinearFilter,
            magFilter: THREE.LinearFilter,
            generateMipmaps: true,
            anisotropy: Math.min(8, this.renderer.capabilities.getMaxAnisotropy()),
            depthBuffer: false
        })
        const material = this.material(noiseShader)
        renderPass(this.renderer, material, this.noiseTarget)
        material.dispose()

        this.noise = this.noiseTarget.texture
    }

    setCloudNoise()
    {
        const size = 128
        this.cloudTarget = new THREE.WebGL3DRenderTarget(size, size, size, { depthBuffer: false })

        const texture = this.cloudTarget.texture
        texture.wrapS = texture.wrapT = texture.wrapR = THREE.RepeatWrapping
        texture.minFilter = texture.magFilter = THREE.LinearFilter

        const material = this.material(cloudNoiseShader, { uSlice: { value: 0 } })
        for(let i = 0; i < size; i++)
        {
            material.uniforms.uSlice.value = (i + 0.5) / size
            renderPass(this.renderer, material, this.cloudTarget, i)
        }
        material.dispose()

        this.cloudNoise = texture
    }

    destroy()
    {
        this.noiseTarget.dispose()
        this.cloudTarget.dispose()
    }
}
