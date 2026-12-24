import * as THREE from 'three'
import Experience from '../Experience.js'
import sprayVertexShader from '../Shaders/spray/vertex.glsl'
import sprayFragmentShader from '../Shaders/spray/fragment.glsl'

const GRAVITY = 9.81
const between = (low, high) => low + Math.random() * (high - low)

// Water thrown up where a crest hits the rock. Every burst comes from a
// Surf 'break' event, the same one the sound plays.
//
//   sheets  torn clumps of white water that rise with the wave and fall
//   drops   smaller pieces that fly further
//   mist    what hangs in the air afterwards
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
        this.bursts = []
        this.pieces = Array.from({ length: this.count }, () => ({
            life: 0, span: 1, size: 0, growth: 0, drag: 0, fall: 1, opacity: 0, seed: 0, mist: 0,
            x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0
        }))
        this.next = 0

        this.setMesh()
        this.world.surf.on('break', (hit) => this.burst(hit))
    }

    setMesh()
    {
        this.geometry = new THREE.InstancedBufferGeometry()
        this.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([ -1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0 ]), 3))
        this.geometry.setIndex([ 0, 1, 2, 0, 2, 3 ])
        const attribute = (name, size) =>
        {
            const buffer = new THREE.InstancedBufferAttribute(new Float32Array(this.count * size), size)
            buffer.setUsage(THREE.DynamicDrawUsage)
            this.geometry.setAttribute(name, buffer)
            return buffer
        }
        this.centre = attribute('centre', 3)
        this.velocity = attribute('velocity', 3)
        this.look = attribute('look', 4)
        this.geometry.instanceCount = 0

        const { splash } = this.experience.resources.items
        const { sky, rocks } = this.world
        this.material = new THREE.ShaderMaterial({
            vertexShader: sprayVertexShader,
            fragmentShader: sprayFragmentShader,
            transparent: true,
            premultipliedAlpha: true,
            depthWrite: false,
            side: THREE.DoubleSide,
            uniforms:
            {
                ...sky.lightUniforms,
                ...sky.mapUniforms,
                ...rocks.shadowUniforms,
                uSplash: { value: splash ?? null },
                uPixelsPerMetre: { value: 1 }
            }
        })

        this.mesh = new THREE.Mesh(this.geometry, this.material)
        this.mesh.frustumCulled = false
        this.mesh.renderOrder = 2
        this.scene.add(this.mesh)
    }

    // A wave does not hit everywhere at once: it runs along the rock
    burst({ point, energy })
    {
        const along = Math.random() < 0.5 ? -1 : 1
        this.bursts.push({ point, energy, along, age: 0, length: 0.30 + energy * 0.22, owed: 0 })

        const x = point.x + point.nx * 0.8
        const z = point.z + point.nz * 0.8
        const reach = 0.9 + energy
        this.world.wash.stroke(
            x - point.nz * reach, z + point.nx * reach,
            x + point.nz * reach, z - point.nx * reach,
            0.5 + energy * 0.55, energy * 0.35, 0.25 + energy * 0.6
        )
    }

    spawn({ point, energy, along, age, length })
    {
        const piece = this.pieces[this.next]
        this.next = (this.next + 1) % this.count

        const front = (age / length * 2 - 1) * along * 1.3
        const side = front + (Math.random() + Math.random() - 1) * 0.9
        const power = (0.45 + energy * 0.55) * (1 - Math.abs(side) * 0.22)
        const kind = Math.random()
        const mist = kind > 0.80
        const drop = kind < 0.36

        piece.mist = mist ? 1 : 0
        piece.seed = Math.random()
        piece.x = point.x - point.nz * side + point.nx * between(-0.1, 0.35)
        piece.y = point.height + (mist ? 0.5 : -0.25)
        piece.z = point.z + point.nx * side + point.nz * between(-0.1, 0.35)

        // Against a wall it goes up. Over a low rock it is thrown on with
        // the wave instead.
        const up = (mist ? between(1.6, 3.4) : drop ? between(2.6, 7.4) : between(1.8, 5.4)) * power * (0.4 + 0.6 * point.wall)
        const out = (between(0.1, 1.5) - (1 - point.wall) * 4.2) * power
        const sway = side * 0.7 + between(-0.4, 0.4)
        piece.vx = point.nx * out - point.nz * sway
        piece.vy = up
        piece.vz = point.nz * out + point.nx * sway

        piece.size = (mist ? between(0.55, 0.95) : drop ? between(0.10, 0.26) : between(0.34, 0.80)) * (0.55 + power * 0.5)
        piece.growth = mist ? 0.55 : drop ? 0.12 : 0.62
        piece.drag = mist ? 1.7 : drop ? 0.25 : 0.55
        piece.fall = mist ? 0.28 : 1
        piece.opacity = mist ? 0.20 : drop ? 0.85 : 0.90
        piece.span = piece.life = mist ? between(1.3, 2.4) : drop ? between(0.7, 1.3) : between(0.6, 1.05)
    }

    update()
    {
        const delta = Math.min(this.time.delta * 0.001, 0.05)

        for(const burst of this.bursts)
        {
            burst.age += delta
            burst.owed += (0.4 + burst.energy) * this.count * 0.16 * delta / burst.length * 0.45
            while(burst.owed > 1)
            {
                burst.owed--
                this.spawn(burst)
            }
        }
        this.bursts = this.bursts.filter((burst) => burst.age < burst.length)

        let shown = 0
        for(const piece of this.pieces)
        {
            if(piece.life <= 0)
                continue
            piece.life -= delta

            const slow = Math.exp(-piece.drag * delta)
            piece.vx = piece.vx * slow + 0.3 * delta
            piece.vy = piece.vy * slow - GRAVITY * piece.fall * delta
            piece.vz = piece.vz * slow - 0.2 * delta
            piece.x += piece.vx * delta
            piece.y += piece.vy * delta
            piece.z += piece.vz * delta
            piece.size += piece.growth * delta
            if(piece.life <= 0 || (piece.y < -0.7 && piece.vy < 0))
            {
                piece.life = 0
                continue
            }

            const age = 1 - piece.life / piece.span
            const opacity = piece.opacity * Math.min(age * 10, 1) * (1 - age ** 1.8)
            this.centre.setXYZ(shown, piece.x, piece.y, piece.z)
            this.velocity.setXYZ(shown, piece.vx, piece.vy, piece.vz)
            this.look.setXYZW(shown, piece.size, opacity, piece.seed, piece.mist)
            shown++
        }

        this.geometry.instanceCount = shown
        // An empty draw still costs a state change
        this.mesh.visible = shown > 0
        if(shown > 0)
            for(const attribute of [ this.centre, this.velocity, this.look ])
                attribute.needsUpdate = true

        this.material.uniforms.uPixelsPerMetre.value =
            this.sizes.height * this.renderer.getPixelRatio() * 0.5 * this.camera.projectionMatrix.elements[5]
    }

    destroy()
    {
        this.geometry.dispose()
        this.material.dispose()
    }
}
