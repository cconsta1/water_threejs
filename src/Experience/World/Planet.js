import * as THREE from 'three'
import Experience from '../Experience.js'
import planetVertexShader from '../Shaders/planet/vertex.glsl'
import planetFragmentShader from '../Shaders/planet/fragment.glsl'
import { planet as planetConfig, colors } from '../config.js'

// The companion world, hanging low over the sea.
//
// Placed at a fixed distance and rendered before everything else, so it
// reads as genuinely far off rather than as an object floating in the
// scene. It never moves, so nothing here runs per frame beyond the slow
// drift of its cloud bands.
export default class Planet
{
    constructor()
    {
        this.experience = new Experience()
        this.scene = this.experience.scene
        this.time = this.experience.time
        this.debug = this.experience.debug
        this.world = this.experience.world

        this.parameters = { ...planetConfig }

        this.setGeometry()
        this.setMaterial()
        this.setMesh()
        this.setDebug()
    }

    setGeometry()
    {
        this.geometry = new THREE.SphereGeometry(this.parameters.radius, 64, 48)
    }

    setMaterial()
    {
        this.material = new THREE.ShaderMaterial({
            vertexShader: planetVertexShader,
            fragmentShader: planetFragmentShader,
            depthWrite: false,
            uniforms:
            {
                uTime: { value: 0 },
                uBandDark: { value: colors.planetDark },
                uBandLight: { value: colors.planetLight },
                uSunDirection: { value: this.world.sky.sunDirection },
                uSunColor: { value: colors.sun },
                uFogColor: { value: colors.fog },
                uHazeAmount: { value: this.parameters.haze },
                uTerminatorSoftness: { value: this.parameters.terminatorSoftness },
                uAmbient: { value: this.parameters.ambient }
            }
        })
    }

    setMesh()
    {
        this.mesh = new THREE.Mesh(this.geometry, this.material)

        // Sit it just inside the storm dome, low over the horizon
        const azimuth = THREE.MathUtils.degToRad(this.parameters.azimuth)
        const elevation = THREE.MathUtils.degToRad(this.parameters.elevation)
        const distance = this.parameters.distance

        this.mesh.position.set(
            Math.sin(azimuth) * Math.cos(elevation) * distance,
            Math.sin(elevation) * distance,
            Math.cos(azimuth) * Math.cos(elevation) * distance
        )

        // Tilt the pole, so the bands are not dead level with the horizon
        this.mesh.rotation.z = THREE.MathUtils.degToRad(this.parameters.tilt)

        // Draw after the storm dome but before the sea
        this.mesh.renderOrder = -1
        this.mesh.frustumCulled = false

        this.scene.add(this.mesh)
    }

    setDebug()
    {
        if(!this.debug.active)
            return

        this.debugFolder = this.debug.ui.addFolder('planet')

        this.debugFolder
            .add(this.parameters, 'azimuth')
            .min(-180).max(180).step(0.5)
            .onChange(() => { this.updateTransform() })

        this.debugFolder
            .add(this.parameters, 'elevation')
            .min(-10).max(60).step(0.1)
            .onChange(() => { this.updateTransform() })

        this.debugFolder
            .add(this.parameters, 'haze')
            .min(0).max(1).step(0.01)
            .onChange((value) => { this.material.uniforms.uHazeAmount.value = value })

        this.debugFolder
            .add(this.parameters, 'ambient')
            .min(0).max(1).step(0.01)
            .onChange((value) => { this.material.uniforms.uAmbient.value = value })

        this.debugFolder
            .add(this.parameters, 'terminatorSoftness')
            .min(0.01).max(1).step(0.01)
            .onChange((value) => { this.material.uniforms.uTerminatorSoftness.value = value })

        this.debugFolder.add(this.mesh, 'visible')

        const colorFolder = this.debugFolder.addFolder('colors')
        colorFolder.addColor(colors, 'planetDark')
        colorFolder.addColor(colors, 'planetLight')
    }

    updateTransform()
    {
        const azimuth = THREE.MathUtils.degToRad(this.parameters.azimuth)
        const elevation = THREE.MathUtils.degToRad(this.parameters.elevation)
        const distance = this.parameters.distance

        this.mesh.position.set(
            Math.sin(azimuth) * Math.cos(elevation) * distance,
            Math.sin(elevation) * distance,
            Math.cos(azimuth) * Math.cos(elevation) * distance
        )
    }

    update()
    {
        this.material.uniforms.uTime.value = this.time.elapsed * 0.001
    }

    destroy()
    {
        this.geometry.dispose()
        this.material.dispose()
    }
}
