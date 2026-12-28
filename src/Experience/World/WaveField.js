import * as THREE from 'three'
import Experience from '../Experience.js'
import Spectrum from './Spectrum.js'
import { renderPass } from '../Utils/FullscreenPass.js'
import passVertexShader from '../Shaders/bake/vertex.glsl'
import evolveShader from '../Shaders/waves/evolve.glsl'
import fftShader from '../Shaders/waves/fft.glsl'
import assembleShader from '../Shaders/waves/assemble.glsl'
import causticsVertexShader from '../Shaders/waves/causticsVertex.glsl'
import causticsFragmentShader from '../Shaders/waves/causticsFragment.glsl'
import { waves as config, ocean as oceanConfig } from '../config.js'

// Turns the wave spectrum into a moving surface, every frame, on the GPU.
//
// All three tiles go through the FFT together, stacked in one texture, then
// get unpacked into mipmapped displacement and derivative maps. A caustic
// map is traced through the middle tile.
export default class WaveField
{
    constructor()
    {
        this.experience = new Experience()
        this.renderer = this.experience.renderer.instance
        this.time = this.experience.time

        this.size = this.experience.quality.settings.fftSize
        this.spectrum = new Spectrum(this.size)
        this.seconds = 0

        // Shared by reference with every material that samples the surface
        this.uniforms = {
            uTiles: { value: config.tiles },
            uWaveTexels: { value: this.size },
            uDisplacement: { value: [] },
            uDerivative: { value: [] },
            uCaustics: { value: null }
        }

        this.setTargets()
        this.setMaterials()
        this.setCaustics()
        this.update()
    }

    setTargets()
    {
        const N = this.size
        const count = config.tiles.length
        const float = !this.experience.quality.settings.halfFloat
            && this.renderer.extensions.has('EXT_color_buffer_float')

        const working = () => new THREE.WebGLRenderTarget(N, N * count, {
            count: 2,
            type: float ? THREE.FloatType : THREE.HalfFloatType,
            minFilter: THREE.NearestFilter,
            magFilter: THREE.NearestFilter,
            depthBuffer: false
        })
        this.working = [ working(), working() ]

        const surface = () => new THREE.WebGLRenderTarget(N, N, {
            count: 2,
            type: THREE.HalfFloatType,
            wrapS: THREE.RepeatWrapping,
            wrapT: THREE.RepeatWrapping,
            minFilter: THREE.LinearMipmapLinearFilter,
            magFilter: THREE.LinearFilter,
            generateMipmaps: true,
            anisotropy: Math.min(8, this.renderer.capabilities.getMaxAnisotropy()),
            depthBuffer: false
        })
        // Two sets: the foam mask reads its own previous frame
        this.surfaces = [ config.tiles.map(surface), config.tiles.map(surface) ]
        this.current = 0

        this.causticsTarget = new THREE.WebGLRenderTarget(N * 2, N * 2, {
            type: THREE.HalfFloatType,
            wrapS: THREE.RepeatWrapping,
            wrapT: THREE.RepeatWrapping,
            minFilter: THREE.LinearMipmapLinearFilter,
            magFilter: THREE.LinearFilter,
            generateMipmaps: true,
            anisotropy: Math.min(4, this.renderer.capabilities.getMaxAnisotropy()),
            depthBuffer: false
        })
        this.uniforms.uCaustics.value = this.causticsTarget.texture
    }

    setMaterials()
    {
        const N = this.size
        const count = config.tiles.length

        this.spectrumTexture = new THREE.DataTexture(
            this.spectrum.data, N, N * count, THREE.RGBAFormat, THREE.FloatType
        )
        this.spectrumTexture.needsUpdate = true

        const pass = (fragmentShader, uniforms) => new THREE.ShaderMaterial({
            glslVersion: THREE.GLSL3,
            vertexShader: passVertexShader,
            fragmentShader,
            uniforms: { uSize: { value: N }, ...uniforms },
            depthTest: false,
            depthWrite: false
        })

        this.evolve = pass(evolveShader, {
            uSpectrum: { value: this.spectrumTexture },
            uTiles: { value: config.tiles },
            uTime: { value: 0 }
        })

        this.fft = pass(fftShader, {
            uInputA: { value: null },
            uInputB: { value: null },
            uSpan: { value: 2 },
            uVertical: { value: false }
        })

        this.assemble = pass(assembleShader, {
            uInputA: { value: null },
            uInputB: { value: null },
            uPrevious: { value: null },
            uTile: { value: 0 },
            uChoppiness: { value: config.choppiness },
            uFoamThreshold: { value: 0 },
            uFoamGain: { value: config.foamGain },
            uFoamDecay: { value: 0 }
        })
    }

    setCaustics()
    {
        const segments = this.size
        const geometry = new THREE.PlaneGeometry(1, 1, segments, segments)
        geometry.translate(0.5, 0.5, 0)

        this.causticsMaterial = new THREE.ShaderMaterial({
            vertexShader: causticsVertexShader,
            fragmentShader: causticsFragmentShader,
            uniforms:
            {
                uDerivative: { value: null },
                uTile: { value: config.tiles[1] },
                uDepth: { value: oceanConfig.causticDepth }
            },
            blending: THREE.CustomBlending,
            blendSrc: THREE.OneFactor,
            blendDst: THREE.OneFactor,
            side: THREE.DoubleSide,
            depthTest: false,
            depthWrite: false
        })

        this.causticsMesh = new THREE.Mesh(geometry, this.causticsMaterial)
        this.causticsMesh.frustumCulled = false
        this.causticsCamera = new THREE.Camera()
        this.black = new THREE.Color(0x000000)
        this.clearColor = new THREE.Color()
    }

    update()
    {
        this.seconds = this.time.elapsed * 0.001
        this.transform()
        this.unpack()
        // They change slowly enough for sixty a second
        if(this.time.current - (this.traced ?? -Infinity) > 14)
        {
            this.traced = this.time.current
            this.traceCaustics()
        }
    }

    transform()
    {
        this.evolve.uniforms.uTime.value = this.seconds
        renderPass(this.renderer, this.evolve, this.working[0])

        let read = 0
        const uniforms = this.fft.uniforms
        for(const vertical of [ false, true ])
        {
            uniforms.uVertical.value = vertical
            for(let span = 2; span <= this.size; span *= 2)
            {
                uniforms.uSpan.value = span
                uniforms.uInputA.value = this.working[read].textures[0]
                uniforms.uInputB.value = this.working[read].textures[1]
                renderPass(this.renderer, this.fft, this.working[1 - read])
                read = 1 - read
            }
        }
        this.result = this.working[read]
    }

    unpack()
    {
        const previous = this.surfaces[this.current]
        this.current = 1 - this.current
        const next = this.surfaces[this.current]

        const uniforms = this.assemble.uniforms
        uniforms.uInputA.value = this.result.textures[0]
        uniforms.uInputB.value = this.result.textures[1]
        uniforms.uFoamDecay.value = Math.exp(-this.time.delta * 0.001 / config.foamLife)

        for(let i = 0; i < next.length; i++)
        {
            uniforms.uTile.value = i
            uniforms.uFoamThreshold.value = config.foamThreshold[i]
            uniforms.uPrevious.value = previous[i].textures[0]
            renderPass(this.renderer, this.assemble, next[i])
        }

        this.uniforms.uDisplacement.value = next.map((target) => target.textures[0])
        this.uniforms.uDerivative.value = next.map((target) => target.textures[1])
    }

    traceCaustics()
    {
        this.causticsMaterial.uniforms.uDerivative.value = this.uniforms.uDerivative.value[1]

        const { renderer } = this
        const previousTarget = renderer.getRenderTarget()
        const previousAlpha = renderer.getClearAlpha()
        renderer.getClearColor(this.clearColor)

        renderer.setClearColor(this.black, 1)
        renderer.setRenderTarget(this.causticsTarget)
        renderer.render(this.causticsMesh, this.causticsCamera)
        renderer.setRenderTarget(previousTarget)
        renderer.setClearColor(this.clearColor, previousAlpha)
    }

    destroy()
    {
        for(const target of [ ...this.working, ...this.surfaces.flat(), this.causticsTarget ])
            target.dispose()
        for(const material of [ this.evolve, this.fft, this.assemble, this.causticsMaterial ])
            material.dispose()
        this.causticsMesh.geometry.dispose()
        this.spectrumTexture.dispose()
    }
}
