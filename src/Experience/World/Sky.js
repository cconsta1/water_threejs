import * as THREE from 'three'
import Experience from '../Experience.js'
import skyVertexShader from '../Shaders/sky/vertex.glsl'
import skyFragmentShader from '../Shaders/sky/fragment.glsl'
import { sun as sunConfig, clouds as cloudsConfig, colors } from '../config.js'

// Clear Mediterranean sky with drifting cumulus. Owns the sun direction
// and the atmosphere uniforms, which the ocean shares by reference so the
// haze on the water always matches the sky behind it.
export default class Sky
{
    constructor()
    {
        this.experience = new Experience()
        this.scene = this.experience.scene
        this.time = this.experience.time
        this.debug = this.experience.debug
        this.textures = this.experience.world.textures

        this.parameters = { ...sunConfig, ...cloudsConfig }

        this.sunDirection = new THREE.Vector3()

        // Shared with the ocean material (same objects, not copies)
        this.atmosphereUniforms = {
            uSunDirection: { value: this.sunDirection },
            uSunColor: { value: colors.sun },
            uZenithColor: { value: colors.zenith },
            uSkyColor: { value: colors.sky },
            uHorizonColor: { value: colors.horizon },
            uSunGlowColor: { value: colors.sunGlow }
        }

        this.setMesh()
        this.updateSun()
        this.setDebug()
    }

    setMesh()
    {
        this.geometry = new THREE.SphereGeometry(1, 48, 24)

        this.material = new THREE.ShaderMaterial({
            vertexShader: skyVertexShader,
            fragmentShader: skyFragmentShader,
            side: THREE.BackSide,
            depthWrite: false,
            uniforms:
            {
                ...this.atmosphereUniforms,
                uTime: { value: 0 },
                uNoiseMap: { value: this.textures.noise },
                uCloudCoverage: { value: this.parameters.coverage },
                uCloudSoftness: { value: this.parameters.softness },
                uCloudScale: { value: this.parameters.scale },
                uCloudSpeed: { value: this.parameters.speed },
                uCirrus: { value: this.parameters.cirrus },
                uCapture: { value: 0 },
                uCloudLitColor: { value: colors.cloudLit },
                uCloudShadowColor: { value: colors.cloudShadow }
            }
        })

        this.mesh = new THREE.Mesh(this.geometry, this.material)
        this.mesh.frustumCulled = false

        // Drawn last: the sea goes first and the depth test then rejects
        // every sky pixel it covers before any cloud is shaded
        this.mesh.renderOrder = 10
        this.scene.add(this.mesh)
    }

    updateSun()
    {
        const phi = THREE.MathUtils.degToRad(90 - this.parameters.elevation)
        const theta = THREE.MathUtils.degToRad(this.parameters.azimuth)

        this.sunDirection.setFromSphericalCoords(1, phi, theta)
    }

    setDebug()
    {
        if(!this.debug.active)
            return

        const folder = this.debug.ui.addFolder('sky')
        const uniforms = this.material.uniforms

        folder.add(this.parameters, 'elevation').min(2).max(89).step(0.1).onChange(() => this.updateSun())
        folder.add(this.parameters, 'azimuth').min(-180).max(180).step(0.1).onChange(() => this.updateSun())
        folder.add(this.parameters, 'coverage').min(0).max(1).step(0.01)
            .onChange((value) => { uniforms.uCloudCoverage.value = value })
        folder.add(this.parameters, 'softness').min(0.02).max(1).step(0.01)
            .onChange((value) => { uniforms.uCloudSoftness.value = value })
        folder.add(this.parameters, 'scale').min(0.1).max(2).step(0.01)
            .onChange((value) => { uniforms.uCloudScale.value = value })
        folder.add(this.parameters, 'speed').min(0).max(0.03).step(0.0005)
            .onChange((value) => { uniforms.uCloudSpeed.value = value })
        folder.add(this.parameters, 'cirrus').min(0).max(1).step(0.01)
            .onChange((value) => { uniforms.uCirrus.value = value })

        const colorFolder = folder.addFolder('colors').close()
        for(const key of ['zenith', 'sky', 'horizon', 'sunGlow', 'cloudLit', 'cloudShadow'])
            colorFolder.addColor(colors, key)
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
