import * as THREE from 'three'
import Experience from '../Experience.js'

export default class Environment
{
    constructor()
    {
        this.experience = new Experience()
        this.scene = this.experience.scene
        this.renderer = this.experience.renderer

        this.setCubeCamera()
        this.refresh()
    }

    setCubeCamera()
    {
        this.renderTarget = new THREE.WebGLCubeRenderTarget(1024, {
            format: THREE.RGBAFormat,
            generateMipmaps: true,
            minFilter: THREE.LinearMipmapLinearFilter
        })

        this.cubeCamera = new THREE.CubeCamera(1, 10000, this.renderTarget)

        // The ocean shader samples this for its sky reflections
        this.texture = this.renderTarget.texture
        this.scene.environment = this.texture
    }

    // Re-capture the sky. Called once at startup, and again whenever the
    // sun moves from the debug panel.
    refresh()
    {
        this.cubeCamera.update(this.renderer.instance, this.scene)
    }

    destroy()
    {
        this.renderTarget.dispose()
    }
}
