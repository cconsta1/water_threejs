import * as THREE from 'three'
import Experience from '../Experience.js'
import oceanVertexShader from '../Shaders/ocean/vertex.glsl'
import oceanFragmentShader from '../Shaders/ocean/fragment.glsl'
import { ocean as oceanConfig, colors } from '../config.js'

export default class Ocean
{
    constructor()
    {
        this.experience = new Experience()
        this.scene = this.experience.scene
        this.debug = this.experience.debug
        this.world = this.experience.world
        this.quality = this.experience.quality

        const { cellSize, cellGrowth } = this.quality.settings
        this.parameters = { ...oceanConfig, cellSize, cellGrowth }

        this.setGeometry()
        this.setMaterial()
        this.setMesh()
        this.setDebug()
    }

    // Vertex positions along one axis: small cells at the centre, each one
    // `cellGrowth` times larger than the last, out to the horizon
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
    }

    setMaterial()
    {
        const { sky, rocks, wash, waveField, textures } = this.world
        const { pebbles, foam } = this.experience.resources.items
        const anisotropy = Math.min(8, this.experience.renderer.instance.capabilities.getMaxAnisotropy())
        for(const texture of [ pebbles, foam ])
        {
            if(!texture)
                continue
            texture.wrapS = texture.wrapT = THREE.RepeatWrapping
            texture.anisotropy = anisotropy
        }
        const { extent, depthMin, depthSlope, cellSize, cellGrowth } = this.parameters

        this.material = new THREE.ShaderMaterial({
            vertexShader: oceanVertexShader,
            fragmentShader: oceanFragmentShader,
            uniforms:
            {
                // Shared by reference with the systems that own them
                ...sky.lightUniforms,
                ...sky.mapUniforms,
                ...waveField.uniforms,
                ...rocks.uniforms,
                ...rocks.mirrorUniforms,
                ...rocks.shadowUniforms,
                ...wash.uniforms,
                ...sky.weatherUniforms,

                uTime: { value: 0 },
                uSparkle: sky.sparkle,
                uPebbles: { value: pebbles ?? null },
                uFoamMap: { value: foam ?? null },
                uFoamTile: { value: this.parameters.foamTile },
                uNoiseMap: { value: textures.noise },
                uSlopeVariance: { value: waveField.spectrum.slopeVariance },
                uCellSize: { value: cellSize },
                uCellGrowth: { value: cellGrowth },
                uHorizonFade: { value: new THREE.Vector2(extent * 0.6, extent * 0.97) },
                uDepthMin: { value: depthMin },
                uDepthSlope: { value: depthSlope },
                uAbsorption: { value: colors.absorption },
                uDeepColor: { value: colors.deep },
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

        bindUniform('depthMin', 'uDepthMin', 0.5, 20, 0.1)
        bindUniform('depthSlope', 'uDepthSlope', 0, 0.5, 0.001)
        bindUniform('foamTile', 'uFoamTile', 1, 20, 0.1)

        const colorFolder = this.debugFolder.addFolder('colors').close()
        for(const key of [ 'absorption', 'deep', 'seagrass' ])
            colorFolder.addColor(colors, key)
    }

    update()
    {
        this.material.uniforms.uTime.value = this.world.waveField.seconds
    }

    destroy()
    {
        this.geometry.dispose()
        this.material.dispose()
    }
}
