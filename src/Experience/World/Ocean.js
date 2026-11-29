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

        this.parameters = { ...oceanConfig, cellSize: this.quality.oceanCellSize }

        this.setGeometry()
        this.setMaterial()
        this.setMesh()
        this.setDebug()
    }

    // Vertex positions along one axis: tiny cells at the centre, each one
    // `cellGrowth` times larger than the last, out to the horizon.
    //
    // A uniform grid spends almost all of its vertices on water hundreds of
    // metres away, where a cell covers a fraction of a pixel, and still
    // cannot resolve short waves up close. This one puts ~0.3m cells under
    // the camera and ~300m cells at the horizon, with a third of the
    // vertices of the old 512x512 plane.
    buildAxis()
    {
        const { cellSize, cellGrowth, extent } = this.parameters
        const half = [0]
        let step = cellSize
        let x = 0

        while(x < extent)
        {
            x = Math.min(x + step, extent)
            half.push(x)
            step *= cellGrowth
        }

        const negative = half.slice(1).reverse().map((value) => -value)
        return [...negative, ...half]
    }

    setGeometry()
    {
        const axis = this.buildAxis()
        const count = axis.length

        const positions = new Float32Array(count * count * 3)
        let p = 0
        for(let j = 0; j < count; j++)
        {
            for(let i = 0; i < count; i++)
            {
                positions[p++] = axis[i]
                positions[p++] = 0
                positions[p++] = axis[j]
            }
        }

        const cells = count - 1
        const indices = new Uint32Array(cells * cells * 6)
        let k = 0
        for(let j = 0; j < cells; j++)
        {
            for(let i = 0; i < cells; i++)
            {
                const a = j * count + i
                const b = a + 1
                const c = a + count
                const d = c + 1

                // Wound so the face points up (+Y)
                indices[k++] = a; indices[k++] = c; indices[k++] = b
                indices[k++] = b; indices[k++] = c; indices[k++] = d
            }
        }

        this.geometry = new THREE.BufferGeometry()
        this.geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
        this.geometry.setIndex(new THREE.BufferAttribute(indices, 1))

        this.vertexCount = count * count
    }

    setMaterial()
    {
        const textures = this.world.textures
        const { extent } = this.parameters

        this.material = new THREE.ShaderMaterial({
            vertexShader: oceanVertexShader,
            fragmentShader: oceanFragmentShader,
            side: THREE.FrontSide,
            uniforms:
            {
                ...this.world.sky.atmosphereUniforms,
                uSunIntensity: { value: this.world.sky.parameters.intensity },

                uTime: { value: 0 },
                uWaves: { value: waves.map((wave) => new THREE.Vector4(...wave)) },
                uCellSize: { value: this.parameters.cellSize },
                uCellGrowth: { value: this.parameters.cellGrowth },

                uEnvMap: { value: this.world.environment.texture },
                uNormalMap: { value: textures.waterNormals },
                uCausticMap: { value: textures.caustics },
                uNoiseMap: { value: textures.noise },

                uRippleStrength: { value: this.parameters.rippleStrength },
                uFresnelF0: { value: this.parameters.fresnelF0 },
                uSunSpecular: { value: this.parameters.sunSpecular },
                uScatterStrength: { value: this.parameters.scatterStrength },
                uFogDensity: { value: this.parameters.fogDensity },
                uHorizonFade: { value: new THREE.Vector2(extent * 0.55, extent * 0.97) },
                uDepthMin: { value: this.parameters.depthMin },
                uDepthSlope: { value: this.parameters.depthSlope },
                uCausticStrength: { value: this.parameters.causticStrength },
                uSeagrass: { value: this.parameters.seagrass },

                uAbsorption: { value: colors.absorption },
                uDeepColor: { value: colors.deep },
                uScatterColor: { value: colors.scatter },
                uSandColor: { value: colors.sand },
                uSeagrassColor: { value: colors.seagrass }
            }
        })
    }

    setMesh()
    {
        this.mesh = new THREE.Mesh(this.geometry, this.material)
        // The grid spans the horizon; there is never a frame without it
        this.mesh.frustumCulled = false
        this.scene.add(this.mesh)
    }

    setDebug()
    {
        if(!this.debug.active)
            return

        this.debugFolder = this.debug.ui.addFolder('sea')

        const bindUniform = (key, uniform, min, max, step) =>
        {
            this.debugFolder
                .add(this.parameters, key)
                .min(min).max(max).step(step)
                .onChange((value) => { this.material.uniforms[uniform].value = value })
        }

        bindUniform('rippleStrength', 'uRippleStrength', 0, 3, 0.01)
        bindUniform('sunSpecular', 'uSunSpecular', 0, 4, 0.01)
        bindUniform('scatterStrength', 'uScatterStrength', 0, 3, 0.01)
        bindUniform('depthMin', 'uDepthMin', 0.2, 20, 0.1)
        bindUniform('depthSlope', 'uDepthSlope', 0, 0.5, 0.001)
        bindUniform('causticStrength', 'uCausticStrength', 0, 3, 0.01)
        bindUniform('seagrass', 'uSeagrass', 0, 1, 0.01)
        bindUniform('fogDensity', 'uFogDensity', 0, 0.001, 0.00001)
        bindUniform('fresnelF0', 'uFresnelF0', 0, 0.1, 0.001)
        this.debugFolder.add(this.parameters, 'timeScale').min(0).max(3).step(0.01)

        const colorFolder = this.debugFolder.addFolder('colors').close()
        for(const key of ['absorption', 'deep', 'scatter', 'sand', 'seagrass'])
            colorFolder.addColor(colors, key)
    }

    update()
    {
        this.material.uniforms.uTime.value =
            this.time.elapsed * 0.001 * this.parameters.timeScale
    }

    destroy()
    {
        this.geometry.dispose()
        this.material.dispose()
    }
}
