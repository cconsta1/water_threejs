import * as THREE from 'three'
import Experience from '../Experience.js'

// The sky the sea reflects. A small HDR cubemap of the sky alone, rendered
// from its own scene so the ocean never gets drawn into it.
//
// The clouds drift, so the capture is kept live — but only one face is
// re-rendered per frame. The whole cube refreshes ten times a second at
// 60fps, for a sixth of the cost of a full capture, and at this size the
// drift between refreshes is well under a texel.
export default class Environment
{
    constructor()
    {
        this.experience = new Experience()
        this.renderer = this.experience.renderer.instance
        this.sky = this.experience.world.sky

        this.size = 256
        this.face = 0

        this.setCapture()
        this.refresh()
    }

    setCapture()
    {
        this.renderTarget = new THREE.WebGLCubeRenderTarget(this.size, {
            type: THREE.HalfFloatType,
            generateMipmaps: true,
            minFilter: THREE.LinearMipmapLinearFilter
        })

        this.cubeCamera = new THREE.CubeCamera(0.1, 1000, this.renderTarget)

        // A sky-only scene: the dome shares its geometry and material with
        // the one in the main scene, so it is the same sky, not a copy
        this.captureScene = new THREE.Scene()
        const dome = new THREE.Mesh(this.sky.geometry, this.sky.material)
        dome.frustumCulled = false
        this.captureScene.add(dome)

        this.texture = this.renderTarget.texture
    }

    // Full capture. Also sets up the cube camera's coordinate system.
    refresh()
    {
        this.sky.material.uniforms.uCapture.value = 1
        this.cubeCamera.update(this.renderer, this.captureScene)
        this.sky.material.uniforms.uCapture.value = 0
    }

    update()
    {
        const camera = this.cubeCamera.children[this.face]
        const previousTarget = this.renderer.getRenderTarget()

        // Mipmaps once per full cycle, after the last face lands
        this.renderTarget.texture.generateMipmaps = this.face === 5

        this.sky.material.uniforms.uCapture.value = 1
        this.renderer.setRenderTarget(this.renderTarget, this.face)
        this.renderer.render(this.captureScene, camera)
        this.renderer.setRenderTarget(previousTarget)
        this.sky.material.uniforms.uCapture.value = 0

        this.face = (this.face + 1) % 6
    }

    destroy()
    {
        this.renderTarget.dispose()
    }
}
