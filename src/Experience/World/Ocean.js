import * as THREE from 'three'
import Experience from '../Experience.js'
import oceanVertexShader from '../Shaders/ocean/vertex.glsl'
import oceanFragmentShader from '../Shaders/ocean/fragment.glsl'
import { ocean as oceanConfig, waves, colors } from '../config.js'

export default class Ocean
{
    constructor()
    {
        this.experience = new Experience()
        this.scene = this.experience.scene
        this.time = this.experience.time
        this.debug = this.experience.debug
        this.world = this.experience.world
        this.quality = this.experience.quality

        this.parameters = { ...oceanConfig }

        this.setGeometry()
        this.setMaterial()
        this.setMesh()
        this.setDebug()
    }

    setGeometry()
    {
        this.geometry = new THREE.PlaneGeometry(
            this.parameters.size,
            this.parameters.size,
            this.quality.oceanSegments,
            this.quality.oceanSegments
        )
        this.geometry.rotateX(-Math.PI * 0.5)
    }

    setMaterial()
    {
        this.material = new THREE.ShaderMaterial({
            vertexShader: oceanVertexShader,
            fragmentShader: oceanFragmentShader,
            side: THREE.FrontSide,
            uniforms:
            {
                uTime: { value: 0 },
                uWaves: { value: waves.map((wave) => new THREE.Vector4(...wave)) },

                uSunDirection: { value: this.world.sky.sunDirection },
                uSunColor: { value: colors.sun },
                uStarIntensity: { value: this.parameters.starIntensity },
                uFresnelF0: { value: this.parameters.fresnelF0 },
                uEmissionColor: { value: colors.emission },
                uEmissionStrength: { value: this.parameters.emissionStrength },
                uFlash: { value: 0 },
                uPlanetDirection: { value: new THREE.Vector3(0, 1, 0) },
                uPlanetLight: { value: colors.planetAtmosphere },
                uPlanetLightStrength: { value: this.parameters.planetLightStrength },
                uEnvMap: { value: this.world.environment.texture },

                uDeepColor: { value: colors.deep },
                uShallowColor: { value: colors.shallow },
                uScatterColor: { value: colors.scatter },
                uFoamColor: { value: colors.foam },
                uFogColor: { value: colors.fog },
                uFogDensity: { value: this.parameters.fogDensity },
                uDepthFalloff: { value: this.parameters.depthFalloff },
                uReflectionStrength: { value: this.parameters.reflectionStrength },

                uNoiseHeight: { value: this.parameters.noiseHeight },
                uNoiseScale: { value: this.parameters.noiseScale },
                uCrestSoftness: { value: this.parameters.crestSoftness },
                uFoamThreshold: { value: this.parameters.foamThreshold },
                uRippleStrength: { value: this.parameters.rippleStrength },
                uFoamAmount: { value: this.parameters.foamAmount }
            }
        })
    }

    setMesh()
    {
        this.mesh = new THREE.Mesh(this.geometry, this.material)
        this.scene.add(this.mesh)
    }

    setDebug()
    {
        if(!this.debug.active)
            return

        this.debugFolder = this.debug.ui.addFolder('ocean')

        // Bind a config value straight to its uniform
        const bindUniform = (key, uniform, min, max, step) =>
        {
            this.debugFolder
                .add(this.parameters, key)
                .min(min).max(max).step(step)
                .onChange((value) => { this.material.uniforms[uniform].value = value })
        }

        bindUniform('noiseHeight', 'uNoiseHeight', 0, 8, 0.01)
        bindUniform('noiseScale', 'uNoiseScale', 0.001, 0.05, 0.0001)
        bindUniform('crestSoftness', 'uCrestSoftness', 0.5, 10, 0.01)
        bindUniform('foamThreshold', 'uFoamThreshold', 0, 1, 0.01)
        bindUniform('rippleStrength', 'uRippleStrength', 0, 1, 0.01)
        bindUniform('foamAmount', 'uFoamAmount', 0, 2, 0.01)
        bindUniform('starIntensity', 'uStarIntensity', 0, 4, 0.01)
        bindUniform('fresnelF0', 'uFresnelF0', 0, 0.1, 0.001)
        bindUniform('emissionStrength', 'uEmissionStrength', 0, 2, 0.01)
        bindUniform('planetLightStrength', 'uPlanetLightStrength', 0, 3, 0.01)
        bindUniform('fogDensity', 'uFogDensity', 0, 0.002, 0.00001)
        bindUniform('depthFalloff', 'uDepthFalloff', 0.1, 6, 0.01)
        bindUniform('reflectionStrength', 'uReflectionStrength', 0, 1.5, 0.01)

        const colorFolder = this.debugFolder.addFolder('colors')
        colorFolder.addColor(colors, 'deep')
        colorFolder.addColor(colors, 'shallow')
        colorFolder.addColor(colors, 'scatter')
        colorFolder.addColor(colors, 'foam')
        colorFolder.addColor(colors, 'fog')
        colorFolder.addColor(colors, 'emission')
    }

    update()
    {
        this.material.uniforms.uTime.value =
            this.time.elapsed * 0.001 * this.parameters.timeScale

        // Lightning has to reach the liquid too, or strikes look painted on
        this.material.uniforms.uFlash.value = this.world.sky.flash

        // Point the planetlight at wherever the companion actually sits
        if(this.world.planet)
        {
            this.material.uniforms.uPlanetDirection.value
                .copy(this.world.planet.group.position)
                .normalize()
        }
    }
}
