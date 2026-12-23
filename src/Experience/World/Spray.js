import * as THREE from 'three'
import Experience from '../Experience.js'
import sprayVertexShader from '../Shaders/spray/vertex.glsl'
import sprayFragmentShader from '../Shaders/spray/fragment.glsl'

const GRAVITY = 9.81

// Water thrown up where a crest hits a stack. Every burst comes from a
// Surf 'break' event, the same one the sound plays.
export default class Spray
{
    constructor()
    {
        this.experience = new Experience()
        this.scene = this.experience.scene
        this.time = this.experience.time
        this.sizes = this.experience.sizes
        this.camera = this.experience.camera.instance
        this.renderer = this.experience.renderer.instance
        this.world = this.experience.world

        this.count = this.experience.quality.settings.spray
        this.next = 0
        this.jets = []
        this.velocity = new Float32Array(this.count * 3)
        this.life = new Float32Array(this.count)
        this.span = new Float32Array(this.count).fill(1)
        this.drag = new Float32Array(this.count)

        this.setMesh()

        this.world.surf.on('break', ({ point, energy }) =>
        {
            this.jets.push({ point, energy, remaining: 0.42, owed: 0 })
        })
    }

    setMesh()
    {
        this.geometry = new THREE.BufferGeometry()
        this.position = new THREE.BufferAttribute(new Float32Array(this.count * 3), 3)
        // size in metres, opacity, random seed
        this.look = new THREE.BufferAttribute(new Float32Array(this.count * 3), 3)
        this.position.setUsage(THREE.DynamicDrawUsage)
        this.look.setUsage(THREE.DynamicDrawUsage)
        this.geometry.setAttribute('position', this.position)
        this.geometry.setAttribute('look', this.look)

        this.material = new THREE.ShaderMaterial({
            vertexShader: sprayVertexShader,
            fragmentShader: sprayFragmentShader,
            transparent: true,
            depthWrite: false,
            uniforms:
            {
                ...this.world.sky.lightUniforms,
                uNoiseMap: { value: this.world.textures.noise },
                uPixelsPerMetre: { value: 1 }
            }
        })

        this.mesh = new THREE.Points(this.geometry, this.material)
        this.mesh.frustumCulled = false
        this.scene.add(this.mesh)
    }

    spawn({ point, energy })
    {
        const i = this.next
        this.next = (this.next + 1) % this.count

        // Along the waterline, thrown up and back off the rock
        const side = (Math.random() + Math.random() - 1) * 1.7
        const mist = Math.random() < 0.34
        const reach = 1 - Math.abs(side) / 2.2
        const up = (1.2 + Math.random() ** 1.6 * 6.2 * reach) * (0.45 + energy * 0.62)

        const { array } = this.position
        array[i * 3] = point.x - point.nz * side + (Math.random() - 0.5) * 0.3
        array[i * 3 + 1] = point.height - 0.05
        array[i * 3 + 2] = point.z + point.nx * side + (Math.random() - 0.5) * 0.3

        const out = 0.2 + Math.random() * 1.7
        this.velocity[i * 3] = point.nx * out - point.nz * side * 0.7
        this.velocity[i * 3 + 1] = mist ? up * 0.72 : up
        this.velocity[i * 3 + 2] = point.nz * out + point.nx * side * 0.7

        this.life[i] = this.span[i] = mist ? 1.0 + Math.random() * 1.1 : 0.7 + Math.random() * 0.8
        this.drag[i] = mist ? 1.9 : 0.35

        this.look.array[i * 3] = mist ? 0.42 + Math.random() * 0.6 : 0.02 + Math.random() ** 3 * 0.09
        this.look.array[i * 3 + 2] = Math.random()
    }

    update()
    {
        const delta = Math.min(this.time.delta * 0.001, 0.05)

        for(const jet of this.jets)
        {
            jet.owed += jet.energy * this.count * 0.18 * delta
            jet.remaining -= delta
            while(jet.owed > 1)
            {
                jet.owed--
                this.spawn(jet)
            }
        }
        this.jets = this.jets.filter((jet) => jet.remaining > 0)

        const position = this.position.array
        const look = this.look.array
        for(let i = 0; i < this.count; i++)
        {
            if(this.life[i] <= 0)
                continue

            this.life[i] -= delta
            const slow = Math.exp(-this.drag[i] * delta)
            const v = i * 3
            this.velocity[v] = this.velocity[v] * slow + 0.25 * delta
            this.velocity[v + 1] = this.velocity[v + 1] * slow - GRAVITY * (this.drag[i] > 1 ? 0.42 : 1) * delta
            this.velocity[v + 2] = this.velocity[v + 2] * slow + 0.5 * delta
            position[v] += this.velocity[v] * delta
            position[v + 1] += this.velocity[v + 1] * delta
            position[v + 2] += this.velocity[v + 2] * delta

            const age = 1 - this.life[i] / this.span[i]
            const mist = this.drag[i] > 1
            if(mist)
                look[v] += delta * 0.55
            const fade = Math.min(age * 9, 1) * (1 - age) ** (mist ? 1.6 : 0.6)
            look[v + 1] = this.life[i] > 0 ? fade * (mist ? 0.20 : 0.8) : 0
        }

        this.position.needsUpdate = true
        this.look.needsUpdate = true

        this.material.uniforms.uPixelsPerMetre.value =
            this.sizes.height * this.renderer.getPixelRatio() * 0.5 * this.camera.projectionMatrix.elements[5]
    }

    destroy()
    {
        this.geometry.dispose()
        this.material.dispose()
    }
}
