import * as THREE from 'three'
import Experience from '../Experience.js'
import splashVertexShader from '../Shaders/splash/vertex.glsl'
import splashFragmentShader from '../Shaders/splash/fragment.glsl'

const between = (low, high) => low + Math.random() * (high - low)
const DROP = 0
const SHEET = 1
const MIST = 2

// Water thrown up where a crest hits the rock. Every burst comes from a Surf
// 'break' event, the same one the sound plays.
//
// A wave does not break into a cloud but into fingers: jets that leave the
// rock together, each stretched into a string of drops because its tip is
// faster than its root. Torn sheets of white water hold them together at the
// bottom, mist stays in the air, and what ran up the rock drips off again.
//
// A piece is written once, when it is thrown. The GPU works out where it is
// from then on, so thousands cost next to nothing.
export default class Splash
{
    constructor()
    {
        this.experience = new Experience()
        this.scene = this.experience.scene
        this.sizes = this.experience.sizes
        this.camera = this.experience.camera.instance
        this.renderer = this.experience.renderer.instance
        this.world = this.experience.world

        this.scale = this.experience.quality.settings.spray / 640
        this.count = Math.round(9000 * this.scale)
        this.next = 0
        this.falling = []
        this.lastLanding = 0

        this.setMesh()
        this.world.surf.on('break', (hit) => this.burst(hit))
    }

    setMesh()
    {
        this.geometry = new THREE.InstancedBufferGeometry()
        this.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([ -1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0 ]), 3))
        this.geometry.setIndex([ 0, 1, 2, 0, 2, 3 ])
        const attribute = (name) =>
        {
            // Born long ago, so nothing shows until it is thrown
            const buffer = new THREE.InstancedBufferAttribute(new Float32Array(this.count * 4).fill(-1e4), 4)
            buffer.setUsage(THREE.DynamicDrawUsage)
            this.geometry.setAttribute(name, buffer)
            return buffer
        }
        this.start = attribute('start')      // where, and when
        this.launch = attribute('launch')    // how fast, and for how long
        this.look = attribute('look')        // size, seed, kind, opacity
        this.geometry.instanceCount = this.count

        const { foam } = this.experience.resources.items
        const { sky, rocks } = this.world
        this.material = new THREE.ShaderMaterial({
            vertexShader: splashVertexShader,
            fragmentShader: splashFragmentShader,
            transparent: true,
            premultipliedAlpha: true,
            depthWrite: false,
            side: THREE.DoubleSide,
            uniforms:
            {
                ...sky.lightUniforms,
                ...sky.mapUniforms,
                ...rocks.uniforms,
                ...rocks.shadowUniforms,
                uFoamMap: { value: foam ?? null },
                uTime: { value: 0 },
                uBreeze: { value: new THREE.Vector3(0.9, 0.1, -0.5) },
                uPixelsPerMetre: { value: 1 }
            }
        })

        this.mesh = new THREE.Mesh(this.geometry, this.material)
        this.mesh.frustumCulled = false
        this.mesh.renderOrder = 2
        this.mesh.visible = false
        this.scene.add(this.mesh)
    }

    throw(kind, birth, x, y, z, vx, vy, vz, span, size, opacity)
    {
        const i = this.next
        this.next = (this.next + 1) % this.count
        this.start.setXYZW(i, x, y, z, birth)
        this.launch.setXYZW(i, vx, vy, vz, span)
        this.look.setXYZW(i, size, Math.random(), kind, opacity)
        this.written++
        this.until = Math.max(this.until ?? 0, birth + span)
    }

    burst({ point, energy })
    {
        const now = this.world.waveField.seconds
        const { nx, nz, wall } = point
        const first = this.next
        this.written = 0

        const reach = 0.7 + energy * 1.1
        const top = (3.0 + energy * 5.2) * (0.62 + 0.38 * wall)
        // Over a low rock the water is thrown on with the wave
        const over = (1 - wall) * 5.5
        // The crest runs along the rock, so one end goes up before the other
        const along = Math.random() < 0.5 ? -1 : 1
        const place = (side, off, y) => [ point.x - nz * side + nx * off, point.height + y, point.z + nx * side + nz * off ]
        const heading = (up, out, sway) => [ nx * out - nz * sway, up, nz * out + nx * sway ]
        const delay = (side) => (side / reach * along + 1) * 0.16

        const fingers = Math.round((9 + energy * 16) * Math.sqrt(this.scale))
        const drops = Math.round((16 + energy * 16) * Math.sqrt(this.scale))
        for(let f = 0; f < fingers; f++)
        {
            const side = (Math.random() + Math.random() - 1) * reach
            const centred = 1 - (side / reach) ** 2 * 0.55
            const speed = top * centred * between(0.45, 1.0)
            const out = between(0.2, 1.7) - over * between(0.4, 1)
            const sway = side * between(0.4, 1.5) + between(-0.5, 0.5)
            const birth = now + delay(side) + between(0, 0.10)
            for(let d = 0; d < drops; d++)
            {
                const s = 0.30 + 0.70 * Math.random() ** 0.8
                const loose = 0.10 + 0.22 * s
                const [ vx, vy, vz ] = heading(speed * s, out * s, sway * s)
                this.throw(DROP, birth + between(0, 0.05), ...place(side + between(-0.06, 0.06), 0.12, -0.15),
                    vx + between(-loose, loose), vy + between(-loose, loose), vz + between(-loose, loose),
                    between(0.9, 2.2), 0.006 + 0.020 * Math.random() ** 3, 0.85)
            }
        }

        const sheets = Math.round((7 + energy * 13) * this.scale ** 0.5)
        for(let i = 0; i < sheets; i++)
        {
            const side = (Math.random() + Math.random() - 1) * reach
            const speed = top * between(0.25, 0.78) * (1 - (side / reach) ** 2 * 0.5)
            const out = between(0.1, 1.1) - over * between(0.4, 1)
            this.throw(SHEET, now + delay(side) + between(0, 0.22), ...place(side, 0.25, -0.35),
                ...heading(speed, out, side * between(0.3, 1.0)),
                between(0.65, 1.25), between(0.30, 0.62) * (0.65 + energy * 0.4), between(0.7, 1))
        }

        const mists = Math.round((2 + energy * 6) * this.scale ** 0.5)
        for(let i = 0; i < mists; i++)
        {
            const side = between(-reach, reach)
            this.throw(MIST, now + delay(side) + between(0.15, 0.5), ...place(side, 0.5, between(0.3, 1.0)),
                ...heading(top * between(0.25, 0.60), between(0.2, 0.9) - over * 0.5, side * 0.4),
                between(1.8, 3.6), between(0.5, 0.9) * (0.7 + energy * 0.4), between(0.05, 0.12) * (0.5 + energy))
        }

        // What ran up the wall comes back down in drips
        const drips = Math.round(wall === 1 ? energy * 46 * this.scale : 0)
        for(let i = 0; i < drips; i++)
        {
            const side = between(-reach, reach)
            this.throw(DROP, now + between(0.7, 2.6), ...place(side, between(0.02, 0.2), between(0.3, 0.6 + energy * 1.5)),
                nx * 0.15, 0, nz * 0.15, 1, between(0.007, 0.016), 0.7)
        }

        this.upload(first)

        // Foam where it hits, and again where it comes down
        this.stroke(point, 0.8, 0.9 + energy, 0.5 + energy * 0.55, energy * 0.35, 0.25 + energy * 0.6)
        this.falling.push({ at: now + 0.35 + top / 9.81 * 1.5, point, energy, out: 1.4 - over * 0.6, reach })
    }

    upload(first)
    {
        const written = Math.min(this.written, this.count)
        for(const attribute of [ this.start, this.launch, this.look ])
        {
            const ahead = Math.min(written, this.count - first)
            attribute.addUpdateRange(first * 4, ahead * 4)
            if(written > ahead)
                attribute.addUpdateRange(0, (written - ahead) * 4)
            attribute.needsUpdate = true
        }
    }

    stroke({ x, z, nx, nz }, off, reach, radius, push, foam)
    {
        const cx = x + nx * off
        const cz = z + nz * off
        this.world.wash.stroke(cx - nz * reach, cz + nx * reach, cx + nz * reach, cz - nx * reach, radius, push, foam)
    }

    update()
    {
        const now = this.world.waveField.seconds
        while(this.falling.length && this.falling[0].at < now)
        {
            const { point, energy, out, reach } = this.falling.shift()
            this.stroke(point, out, reach, 0.5 + energy * 0.4, -energy * 0.18, energy * 0.35)
        }

        // An empty draw still costs a state change
        this.mesh.visible = now < (this.until ?? 0)
        const { uTime, uPixelsPerMetre } = this.material.uniforms
        uTime.value = now
        uPixelsPerMetre.value = this.sizes.height * this.renderer.getPixelRatio() * 0.5 * this.camera.projectionMatrix.elements[5]
    }

    destroy()
    {
        this.geometry.dispose()
        this.material.dispose()
    }
}
