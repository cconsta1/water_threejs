import * as THREE from 'three'
import Experience from '../Experience.js'
import planetVertexShader from '../Shaders/planet/vertex.glsl'
import planetFragmentShader from '../Shaders/planet/fragment.glsl'
import ringsVertexShader from '../Shaders/rings/vertex.glsl'
import ringsFragmentShader from '../Shaders/rings/fragment.glsl'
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

        this.group = new THREE.Group()

        this.setGeometry()
        this.setMaterial()
        this.setMesh()
        this.setRings()
        this.setMoons()
        this.setTransform()

        this.scene.add(this.group)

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
                uPoleColor: { value: colors.planetPole },
                uStormColor: { value: colors.planetStorm },
                uAtmosphereColor: { value: colors.planetAtmosphere },
                uHazeAmount: { value: this.parameters.haze },
                uTerminatorSoftness: { value: this.parameters.terminatorSoftness },
                uAmbient: { value: this.parameters.ambient },
                uBrightness: { value: this.parameters.brightness }
            }
        })
    }

    setMesh()
    {
        this.mesh = new THREE.Mesh(this.geometry, this.material)

        // Tilt the pole, so the bands are not dead level with the horizon
        this.mesh.rotation.z = THREE.MathUtils.degToRad(this.parameters.tilt)

        // Draw after the storm dome but before the sea
        this.mesh.renderOrder = -1
        this.mesh.frustumCulled = false

        this.group.add(this.mesh)
    }

    setRings()
    {
        const inner = this.parameters.radius * this.parameters.ringInner
        const outer = this.parameters.radius * this.parameters.ringOuter

        // A ring geometry's own UVs are awkward for radial banding, so the
        // shader works from object-space radius instead
        this.ringGeometry = new THREE.RingGeometry(inner, outer, 192, 1)

        this.ringMaterial = new THREE.ShaderMaterial({
            vertexShader: ringsVertexShader,
            fragmentShader: ringsFragmentShader,
            transparent: true,
            side: THREE.DoubleSide,
            depthWrite: false,
            uniforms:
            {
                uTime: { value: 0 },
                uInnerRadius: { value: inner },
                uOuterRadius: { value: outer },
                uPlanetRadius: { value: this.parameters.radius },
                uRingColor: { value: colors.ringBright },
                uRingColorAlt: { value: colors.ringDusty },
                uSunDirection: { value: this.world.sky.sunDirection },
                uSunColor: { value: colors.sun },
                uFogColor: { value: colors.fog },
                uHazeAmount: { value: this.parameters.haze },
                uOpacity: { value: this.parameters.ringOpacity },
                uPlanetCentre: { value: new THREE.Vector3() }
            }
        })

        this.rings = new THREE.Mesh(this.ringGeometry, this.ringMaterial)

        // Lay the annulus into the planet's equatorial plane, then tip it so
        // we see it from slightly above rather than exactly edge-on
        this.rings.rotation.x = -Math.PI * 0.5 + THREE.MathUtils.degToRad(this.parameters.ringTilt)
        this.rings.rotation.z = THREE.MathUtils.degToRad(this.parameters.tilt)

        this.rings.renderOrder = -1
        this.rings.frustumCulled = false

        this.group.add(this.rings)
    }

    // A couple of moons, purely for scale: a lone sphere in the sky has no
    // size until something small sits next to it.
    setMoons()
    {
        this.moonGeometry = new THREE.SphereGeometry(1, 24, 16)

        this.moonMaterial = new THREE.MeshBasicMaterial({
            color: colors.planetPole,
            toneMapped: true
        })

        this.moons = []

        for(const moon of this.parameters.moons)
        {
            const mesh = new THREE.Mesh(this.moonGeometry, this.moonMaterial)

            mesh.scale.setScalar(this.parameters.radius * moon.size)
            mesh.position.set(
                this.parameters.radius * moon.x,
                this.parameters.radius * moon.y,
                this.parameters.radius * moon.z
            )
            mesh.renderOrder = -1
            mesh.frustumCulled = false

            this.moons.push(mesh)
            this.group.add(mesh)
        }
    }

    setTransform()
    {
        const azimuth = THREE.MathUtils.degToRad(this.parameters.azimuth)
        const elevation = THREE.MathUtils.degToRad(this.parameters.elevation)
        const distance = this.parameters.distance

        this.group.position.set(
            Math.sin(azimuth) * Math.cos(elevation) * distance,
            Math.sin(elevation) * distance,
            Math.cos(azimuth) * Math.cos(elevation) * distance
        )

        // The ring shader needs the planet centre in world space to cast
        // the shadow; the group origin is exactly that.
        if(this.ringMaterial)
            this.ringMaterial.uniforms.uPlanetCentre.value.copy(this.group.position)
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
            .onChange((value) =>
            {
                this.material.uniforms.uHazeAmount.value = value
                this.ringMaterial.uniforms.uHazeAmount.value = value
            })

        this.debugFolder
            .add(this.parameters, 'ambient')
            .min(0).max(1).step(0.01)
            .onChange((value) => { this.material.uniforms.uAmbient.value = value })

        this.debugFolder
            .add(this.parameters, 'terminatorSoftness')
            .min(0.01).max(1).step(0.01)
            .onChange((value) => { this.material.uniforms.uTerminatorSoftness.value = value })

        this.debugFolder
            .add(this.parameters, 'brightness')
            .min(0).max(4).step(0.01)
            .onChange((value) => { this.material.uniforms.uBrightness.value = value })

        this.debugFolder
            .add(this.parameters, 'ringOpacity')
            .min(0).max(1).step(0.01)
            .onChange((value) => { this.ringMaterial.uniforms.uOpacity.value = value })

        this.debugFolder
            .add(this.parameters, 'ringTilt')
            .min(-45).max(45).step(0.5)
            .onChange((value) =>
            {
                this.rings.rotation.x = -Math.PI * 0.5 + THREE.MathUtils.degToRad(value)
            })

        this.debugFolder.add(this.group, 'visible')

        const colorFolder = this.debugFolder.addFolder('colors')
        colorFolder.addColor(colors, 'planetDark')
        colorFolder.addColor(colors, 'planetLight')
        colorFolder.addColor(colors, 'planetPole')
        colorFolder.addColor(colors, 'planetStorm')
        colorFolder.addColor(colors, 'planetAtmosphere')
        colorFolder.addColor(colors, 'ringBright')
        colorFolder.addColor(colors, 'ringDusty')
    }

    updateTransform()
    {
        this.setTransform()
    }

    update()
    {
        const elapsed = this.time.elapsed * 0.001

        this.material.uniforms.uTime.value = elapsed
        this.ringMaterial.uniforms.uTime.value = elapsed
    }

    destroy()
    {
        this.geometry.dispose()
        this.material.dispose()
        this.ringGeometry.dispose()
        this.ringMaterial.dispose()
        this.moonGeometry.dispose()
        this.moonMaterial.dispose()
    }
}
