import * as THREE from 'three'
import Experience from '../Experience.js'
import bakeVertexShader from '../Shaders/bake/vertex.glsl'
import noiseFragmentShader from '../Shaders/bake/noise.glsl'
import waterNormalsFragmentShader from '../Shaders/bake/waterNormals.glsl'
import causticsFragmentShader from '../Shaders/bake/caustics.glsl'

// Bakes every texture the scene needs, once, on the GPU at startup.
//
// The sky and sea used to evaluate dozens of octaves of simplex noise per
// pixel per frame. The same detail baked into tileable, mipmapped textures
// costs a handful of fetches, and the mipmaps antialias it for free.
export default class Textures
{
    constructor()
    {
        this.experience = new Experience()
        this.renderer = this.experience.renderer.instance

        this.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy())

        this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2))
        this.quad.frustumCulled = false
        this.camera = new THREE.Camera()

        // Noise and normals are half-float: at 8 bits the cloud edges and the
        // sun glints, which both amplify small differences, step visibly.
        this.noise = this.bake(noiseFragmentShader, 512, THREE.HalfFloatType)
        this.waterNormals = this.bake(waterNormalsFragmentShader, 512, THREE.HalfFloatType)
        this.caustics = this.bake(causticsFragmentShader, 512, THREE.UnsignedByteType)

        this.quad.geometry.dispose()
    }

    bake(fragmentShader, size, type)
    {
        const target = new THREE.WebGLRenderTarget(size, size, {
            wrapS: THREE.RepeatWrapping,
            wrapT: THREE.RepeatWrapping,
            magFilter: THREE.LinearFilter,
            minFilter: THREE.LinearMipmapLinearFilter,
            generateMipmaps: true,
            depthBuffer: false,
            type,
            anisotropy: this.anisotropy
        })

        const material = new THREE.ShaderMaterial({
            vertexShader: bakeVertexShader,
            fragmentShader,
            depthTest: false,
            depthWrite: false
        })
        this.quad.material = material

        const previousTarget = this.renderer.getRenderTarget()
        this.renderer.setRenderTarget(target)
        this.renderer.render(this.quad, this.camera)
        this.renderer.setRenderTarget(previousTarget)

        material.dispose()

        // Keep the target alive: its texture is the result
        this.targets ??= []
        this.targets.push(target)

        return target.texture
    }

    destroy()
    {
        for(const target of this.targets)
            target.dispose()
    }
}
