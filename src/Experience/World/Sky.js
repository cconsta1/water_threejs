import * as THREE from 'three'
import Experience from '../Experience.js'
import stormVertexShader from '../Shaders/storm/vertex.glsl'
import stormFragmentShader from '../Shaders/storm/fragment.glsl'
import { sky as skyConfig, storm as stormConfig, colors } from '../config.js'

// The storm ceiling. Replaces the physical sky model entirely: there is no
// clear atmosphere here to scatter, just a permanent overcast deck lit from
// within by lightning.
export default class Sky
{
    constructor()
    {
        this.experience = new Experience()
        this.scene = this.experience.scene
        this.time = this.experience.time
        this.debug = this.experience.debug

        this.parameters = { ...skyConfig, ...stormConfig }

        // Shared by the ocean shader and the environment map
        this.sunDirection = new THREE.Vector3()

        // Lightning state
        this.flash = 0
        this.nextStrike = this.pickNextStrikeDelay()
        this.strikeTimer = 0
        this.flashPosition = new THREE.Vector3(0.3, 0.5, -0.8).normalize()

        this.setMesh()
        this.updateSun()
        this.setDebug()
    }

    setMesh()
    {
        this.geometry = new THREE.SphereGeometry(this.parameters.scale, 48, 32)

        this.material = new THREE.ShaderMaterial({
            vertexShader: stormVertexShader,
            fragmentShader: stormFragmentShader,
            side: THREE.BackSide,
            depthWrite: false,
            uniforms:
            {
                uTime: { value: 0 },
                uCloudDark: { value: colors.cloudDark },
                uCloudLight: { value: colors.cloudLight },
                uHorizonColor: { value: colors.fog },
                uSunDirection: { value: this.sunDirection },
                uSunColor: { value: colors.sun },
                uCoverage: { value: this.parameters.coverage },
                uFlash: { value: 0 },
                uFlashPosition: { value: this.flashPosition }
            }
        })

        this.mesh = new THREE.Mesh(this.geometry, this.material)
        // First of everything: the dome is the backdrop the rest draws onto
        this.mesh.renderOrder = -10
        this.scene.add(this.mesh)
    }

    updateSun()
    {
        const phi = THREE.MathUtils.degToRad(90 - this.parameters.elevation)
        const theta = THREE.MathUtils.degToRad(this.parameters.azimuth)

        this.sunDirection.setFromSphericalCoords(1, phi, theta)

        this.trigger?.()
    }

    // Assigned by World so the sky can request an environment map refresh
    onSunChange(callback)
    {
        this.trigger = callback
    }

    pickNextStrikeDelay()
    {
        const { strikeIntervalMin, strikeIntervalMax } = this.parameters
        return strikeIntervalMin + Math.random() * (strikeIntervalMax - strikeIntervalMin)
    }

    // Strikes are a fast attack and an exponential decay, sometimes doubled
    // up into a flicker — a single smooth pulse reads as a lamp, not lightning.
    updateLightning(delta)
    {
        this.strikeTimer += delta

        if(this.strikeTimer >= this.nextStrike)
        {
            this.strikeTimer = 0
            this.nextStrike = this.pickNextStrikeDelay()

            this.flash = this.parameters.flashStrength * (0.55 + Math.random() * 0.45)

            // Re-seat the strike somewhere in the upper hemisphere
            this.flashPosition.set(
                Math.random() * 2 - 1,
                0.25 + Math.random() * 0.7,
                Math.random() * 2 - 1
            ).normalize()

            // Half the strikes flicker a second time shortly after
            if(Math.random() < 0.5)
                this.pendingFlicker = 0.05 + Math.random() * 0.09
        }

        if(this.pendingFlicker !== undefined)
        {
            this.pendingFlicker -= delta
            if(this.pendingFlicker <= 0)
            {
                this.flash = Math.max(this.flash, this.parameters.flashStrength * 0.7)
                this.pendingFlicker = undefined
            }
        }

        // Exponential decay
        this.flash *= Math.exp(-delta * this.parameters.flashDecay)

        this.material.uniforms.uFlash.value = this.flash
    }

    setDebug()
    {
        if(!this.debug.active)
            return

        this.debugFolder = this.debug.ui.addFolder('storm')

        this.debugFolder
            .add(this.parameters, 'elevation')
            .min(0).max(90).step(0.1)
            .onChange(() => { this.updateSun() })

        this.debugFolder
            .add(this.parameters, 'azimuth')
            .min(-180).max(180).step(0.1)
            .onChange(() => { this.updateSun() })

        this.debugFolder
            .add(this.parameters, 'coverage')
            .min(0).max(1).step(0.01)
            .onChange((value) => { this.material.uniforms.uCoverage.value = value })

        this.debugFolder
            .add(this.parameters, 'flashStrength')
            .min(0).max(6).step(0.01)

        this.debugFolder
            .add(this.parameters, 'strikeIntervalMin')
            .min(0.1).max(15).step(0.1)

        this.debugFolder
            .add(this.parameters, 'strikeIntervalMax')
            .min(0.2).max(30).step(0.1)

        const debugObject = {
            strikeNow: () => { this.strikeTimer = this.nextStrike }
        }
        this.debugFolder.add(debugObject, 'strikeNow')

        const colorFolder = this.debugFolder.addFolder('colors')
        colorFolder.addColor(colors, 'cloudDark').onChange(() => this.trigger?.())
        colorFolder.addColor(colors, 'cloudLight').onChange(() => this.trigger?.())
    }

    update()
    {
        const delta = this.time.delta * 0.001

        this.material.uniforms.uTime.value =
            this.time.elapsed * 0.001 * this.parameters.timeScale

        this.updateLightning(delta)
    }

    destroy()
    {
        this.geometry.dispose()
        this.material.dispose()
    }
}
