import * as THREE from 'three'
import Experience from '../Experience.js'
import { renderPass } from '../Utils/FullscreenPass.js'
import { sunDirection, sunRadiance, skyIrradiance } from './atmosphere.js'
import skyVertexShader from '../Shaders/sky/vertex.glsl'
import skyFragmentShader from '../Shaders/sky/fragment.glsl'
import mapVertexShader from '../Shaders/bake/vertex.glsl'
import mapFragmentShader from '../Shaders/sky/map.glsl'
import { sky as config } from '../config.js'

const COLUMNS = 8
const ROWS = 12

// Owns the sun, the light it gives, and the sky.
//
// Ray marching clouds for every pixel of every frame would cost more than
// the rest of the scene together. They change slowly, so the sky is drawn
// into a map a few tiles per frame, and the finished maps are cross-faded.
// The dome, the reflections and the haze over the sea all read that map.
export default class Sky
{
    constructor()
    {
        this.experience = new Experience()
        this.renderer = this.experience.renderer
        this.scene = this.experience.scene
        this.time = this.experience.time
        this.debug = this.experience.debug
        this.textures = this.experience.world.textures

        this.hour = config.hour
        this.sunDirection = new THREE.Vector3()
        this.sunRadiance = new THREE.Color()
        this.skyIrradiance = new THREE.Color()
        this.ready = false

        this.lightUniforms = {
            uSunDirection: { value: this.sunDirection },
            uSunRadiance: { value: this.sunRadiance },
            uSkyIrradiance: { value: this.skyIrradiance }
        }

        this.setMap()
        this.setMesh()
        this.setHour(this.hour)
        this.setDebug()
    }

    setMap()
    {
        const width = this.experience.quality.settings.skyWidth
        const height = width / 4

        const target = () => new THREE.WebGLRenderTarget(width, height, {
            type: THREE.HalfFloatType,
            wrapS: THREE.RepeatWrapping,
            wrapT: THREE.ClampToEdgeWrapping,
            minFilter: THREE.LinearMipmapLinearFilter,
            magFilter: THREE.LinearFilter,
            generateMipmaps: false,
            depthBuffer: false
        })
        this.maps = [ target(), target(), target() ]
        this.tile = 0
        this.pendingCycles = 2
        this.hurry = 0

        this.mapUniforms = {
            uSkyFrom: { value: this.maps[0].texture },
            uSkyTo: { value: this.maps[1].texture },
            uSkyBlend: { value: 0 }
        }

        this.mapMaterial = new THREE.ShaderMaterial({
            vertexShader: mapVertexShader,
            fragmentShader: mapFragmentShader,
            defines: { CLOUD_STEPS: this.experience.quality.settings.cloudSteps },
            uniforms:
            {
                uSunDirection: { value: new THREE.Vector3() },
                uSunRadiance: { value: new THREE.Color() },
                uSkyIrradiance: { value: new THREE.Color() },
                uNoiseMap: { value: this.textures.noise },
                uCloudNoise: { value: this.textures.cloudNoise },
                uSunIrradiance: { value: config.sunIrradiance },
                uCoverage: { value: config.cloudCoverage },
                uWind: { value: new THREE.Vector2() },
                uJitter: { value: 0 }
            },
            depthTest: false,
            depthWrite: false
        })
    }

    setMesh()
    {
        this.geometry = new THREE.SphereGeometry(1, 32, 16)
        this.material = new THREE.ShaderMaterial({
            vertexShader: skyVertexShader,
            fragmentShader: skyFragmentShader,
            side: THREE.BackSide,
            depthWrite: false,
            uniforms: { ...this.lightUniforms, ...this.mapUniforms }
        })

        this.mesh = new THREE.Mesh(this.geometry, this.material)
        this.mesh.frustumCulled = false
        // After the opaque scene, so covered pixels are never shaded
        this.mesh.renderOrder = 10
        this.scene.add(this.mesh)
    }

    setHour(hour)
    {
        this.hour = hour
        sunDirection(hour, this.sunDirection)

        const sine = Math.max(this.sunDirection.y, 0.004)
        sunRadiance(sine, this.sunRadiance)
        skyIrradiance(sine, this.skyIrradiance)

        // The eye opens up as the light goes
        const luminance = this.sunRadiance.g * sine + this.skyIrradiance.g
        this.renderer.instance.toneMappingExposure = 1.13 * luminance ** -0.5

        // Redraw the map quickly until it has caught up with the new sun
        this.hurry = 2
        this.experience.world.rocks?.setLight()
    }

    // Everything one capture depends on is frozen for the whole of it
    beginCapture()
    {
        const uniforms = this.mapMaterial.uniforms
        uniforms.uSunDirection.value.copy(this.sunDirection)
        uniforms.uSunRadiance.value.copy(this.sunRadiance)
        uniforms.uSkyIrradiance.value.copy(this.skyIrradiance)

        const travel = this.time.elapsed * 0.001 * config.cloudWind
        uniforms.uWind.value.set(travel, travel * 0.35 + 5200)
        uniforms.uJitter.value = (uniforms.uJitter.value + 0.618) % 1
    }

    drawTile()
    {
        const target = this.maps[2]
        const column = this.tile % COLUMNS
        const row = Math.floor(this.tile / COLUMNS)
        // Edges on whole texels, whatever the size of the map: a gap between
        // two tiles shows up as a line across the sky
        const left = Math.round(column * target.width / COLUMNS)
        const right = Math.round((column + 1) * target.width / COLUMNS)
        const bottom = Math.round(row * target.height / ROWS)
        const top = Math.round((row + 1) * target.height / ROWS)

        target.scissorTest = true
        target.scissor.set(left, bottom, right - left, top - bottom)

        this.tile++
        const last = this.tile === COLUMNS * ROWS
        target.texture.generateMipmaps = last
        renderPass(this.renderer.instance, this.mapMaterial, target)

        if(last)
            this.finishCapture()
    }

    finishCapture()
    {
        const [ from, to, drawn ] = this.maps
        this.maps = [ to, drawn, from ]
        this.mapUniforms.uSkyFrom.value = to.texture
        this.mapUniforms.uSkyTo.value = drawn.texture
        this.tile = 0
        this.hurry = Math.max(this.hurry - 1, 0)

        if(this.pendingCycles > 0)
            this.pendingCycles--
        this.ready = this.pendingCycles === 0
    }

    update()
    {
        let tiles = this.ready ? (this.hurry > 0 ? 6 : 1) : 8
        while(tiles-- > 0)
        {
            if(this.tile === 0)
                this.beginCapture()
            this.drawTile()
        }

        this.mapUniforms.uSkyBlend.value = this.tile / (COLUMNS * ROWS)
    }

    setDebug()
    {
        if(!this.debug.active)
            return

        const folder = this.debug.ui.addFolder('sky')
        folder.add(config, 'cloudCoverage').min(0).max(1).step(0.01)
            .onChange((value) => { this.mapMaterial.uniforms.uCoverage.value = value })
        folder.add(config, 'cloudWind').min(0).max(30).step(0.1)
        folder.add(this.renderer.instance, 'toneMappingExposure').min(0.02).max(3).step(0.01).listen()
    }

    destroy()
    {
        for(const map of this.maps)
            map.dispose()
        this.mapMaterial.dispose()
        this.geometry.dispose()
        this.material.dispose()
    }
}
