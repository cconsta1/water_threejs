import * as THREE from 'three'
import Experience from '../Experience.js'
import { renderPass } from '../Utils/FullscreenPass.js'
import passVertexShader from '../Shaders/bake/vertex.glsl'
import simulateShader from '../Shaders/wash/simulate.glsl'
import strokeVertexShader from '../Shaders/wash/strokeVertex.glsl'
import strokeFragmentShader from '../Shaders/wash/strokeFragment.glsl'
import { wash as config } from '../config.js'

const MAX_STROKES = 192
const STEP = 1 / 60

// The water around the rocks, which remembers what happened to it.
//
// A square of sea is simulated on the GPU: ripples spread over it, and foam
// is made where the swell breaks on the rock, drifts away and thins out.
// Anything that touches the water adds to it with `stroke`.
export default class Wash
{
    constructor()
    {
        this.experience = new Experience()
        this.renderer = this.experience.renderer.instance
        this.time = this.experience.time
        this.world = this.experience.world
        this.size = this.experience.quality.settings.washSize

        this.area = new THREE.Vector3(...config.centre, config.size)
        this.uniforms = {
            uWashMap: { value: null },
            uWashArea: { value: this.area },
            uWashTexel: { value: 1 / this.size }
        }

        this.setTargets()
        this.setSimulation()
        this.setStrokes()
        this.setDebug()
    }

    setTargets()
    {
        const target = () => new THREE.WebGLRenderTarget(this.size, this.size, {
            type: THREE.HalfFloatType,
            minFilter: THREE.LinearMipmapLinearFilter,
            magFilter: THREE.LinearFilter,
            generateMipmaps: false,
            depthBuffer: false
        })
        this.targets = [ target(), target() ]
        this.warmUp = 2
        this.uniforms.uWashMap.value = this.targets[0].texture
    }

    setSimulation()
    {
        const { rocks, waveField, textures } = this.world
        const { swellAngle } = waveField.spectrum
        this.simulation = new THREE.ShaderMaterial({
            vertexShader: passVertexShader,
            fragmentShader: simulateShader,
            uniforms:
            {
                ...rocks.uniforms,
                ...waveField.uniforms,
                uNoiseMap: { value: textures.noise },
                uPrevious: { value: null },
                uArea: { value: this.area },
                uDrift: { value: new THREE.Vector2(Math.cos(swellAngle), Math.sin(swellAngle)) },
                uTexel: { value: 1 / this.size },
                uDelta: { value: STEP },
                uSpeed: { value: config.rippleSpeed },
                uFoamLife: { value: config.foamLife },
                uTime: { value: 0 }
            },
            depthTest: false,
            depthWrite: false
        })
    }

    setStrokes()
    {
        const geometry = new THREE.InstancedBufferGeometry()
        geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([ -1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0 ]), 3))
        geometry.setIndex([ 0, 1, 2, 0, 2, 3 ])
        this.lines = new THREE.InstancedBufferAttribute(new Float32Array(MAX_STROKES * 4), 4)
        this.looks = new THREE.InstancedBufferAttribute(new Float32Array(MAX_STROKES * 3), 3)
        this.lines.setUsage(THREE.DynamicDrawUsage)
        this.looks.setUsage(THREE.DynamicDrawUsage)
        geometry.setAttribute('line', this.lines)
        geometry.setAttribute('look', this.looks)
        geometry.instanceCount = 0

        const material = new THREE.ShaderMaterial({
            vertexShader: strokeVertexShader,
            fragmentShader: strokeFragmentShader,
            uniforms: { uArea: { value: this.area } },
            blending: THREE.CustomBlending,
            blendSrc: THREE.OneFactor,
            blendDst: THREE.OneFactor,
            side: THREE.DoubleSide,
            depthTest: false,
            depthWrite: false
        })
        this.strokes = new THREE.Mesh(geometry, material)
        this.strokes.frustumCulled = false
        this.strokeCamera = new THREE.Camera()
        this.count = 0
    }

    // Something moved through the water from one point to another. `push` is
    // the speed it gives the surface, `foam` how much of it is left white.
    stroke(fromX, fromZ, toX, toZ, radius, push, foam)
    {
        if(this.count >= MAX_STROKES)
            return
        this.lines.setXYZW(this.count, fromX, fromZ, toX, toZ)
        this.looks.setXYZ(this.count, radius, push, foam)
        this.count++
    }

    update()
    {
        const { renderer } = this
        const delta = Math.min(this.time.delta * 0.001, 0.05)
        const steps = Math.max(1, Math.ceil(delta / STEP - 0.2))
        const uniforms = this.simulation.uniforms
        uniforms.uDelta.value = delta / steps
        uniforms.uTime.value = this.world.waveField.seconds

        for(let i = 0; i < steps; i++)
        {
            uniforms.uPrevious.value = this.targets[0].texture
            const last = i === steps - 1
            // A texture that has never had its mipmaps made reads as opaque
            // black, so both targets need them once
            this.targets[1].texture.generateMipmaps = (last && this.count === 0) || this.warmUp > 0
            this.warmUp--
            renderPass(renderer, this.simulation, this.targets[1])
            this.targets.reverse()
        }

        if(this.count > 0)
        {
            this.strokes.geometry.instanceCount = this.count
            this.lines.needsUpdate = true
            this.looks.needsUpdate = true

            const target = this.targets[0]
            const { autoClear } = renderer
            target.texture.generateMipmaps = true
            renderer.autoClear = false
            renderer.setRenderTarget(target)
            renderer.render(this.strokes, this.strokeCamera)
            renderer.setRenderTarget(null)
            renderer.autoClear = autoClear
            this.count = 0
        }

        this.uniforms.uWashMap.value = this.targets[0].texture
    }

    setDebug()
    {
        const { debug } = this.experience
        if(!debug.active)
            return

        const folder = debug.ui.addFolder('wash')
        folder.add(this.simulation.uniforms.uFoamLife, 'value').min(0.5).max(20).step(0.1).name('foam life')
        folder.add(this.simulation.uniforms.uSpeed, 'value').min(0.5).max(4).step(0.1).name('ripple speed')
    }

    destroy()
    {
        for(const target of this.targets)
            target.dispose()
        this.simulation.dispose()
        this.strokes.geometry.dispose()
        this.strokes.material.dispose()
    }
}
