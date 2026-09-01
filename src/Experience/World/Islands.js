import * as THREE from 'three'
import Experience from '../Experience.js'
import rockVertexShader from '../Shaders/rock/vertex.glsl'
import rockFragmentShader from '../Shaders/rock/fragment.glsl'
import {
    islands as islandsConfig,
    colors,
    ocean as oceanConfig,
    camera as cameraConfig
} from '../config.js'

// Wind-carved stone arches and stacks — the only things still standing.
//
// Built from primitives whose vertices are pushed around by noise, rather
// than modelled: an arch is a half-torus, a stack is a tapered cylinder,
// and the erosion is the same displacement pass applied to both.
export default class Islands
{
    constructor()
    {
        this.experience = new Experience()
        this.scene = this.experience.scene
        this.time = this.experience.time
        this.debug = this.experience.debug
        this.world = this.experience.world

        this.parameters = { ...islandsConfig }

        // Deterministic layout, so the scene is the same on every reload
        this.random = this.makeRandom(this.parameters.seed)

        this.setMaterial()
        this.setFormations()
        this.setDebug()
    }

    // Small deterministic PRNG (mulberry32) — Math.random would reshuffle
    // the islands on every refresh
    makeRandom(seed)
    {
        let a = seed

        return () =>
        {
            a |= 0
            a = (a + 0x6D2B79F5) | 0
            let t = Math.imul(a ^ (a >>> 15), 1 | a)
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296
        }
    }

    setMaterial()
    {
        this.material = new THREE.ShaderMaterial({
            vertexShader: rockVertexShader,
            fragmentShader: rockFragmentShader,
            uniforms:
            {
                uTime: { value: 0 },
                uRockColor: { value: colors.rock },
                uFogColor: { value: colors.fog },
                uFogDensity: { value: oceanConfig.fogDensity },
                uSunDirection: { value: this.world.sky.sunDirection },
                uSunColor: { value: colors.sun },
                uCloudLight: { value: colors.cloudLight },
                uFlash: { value: 0 },
                uFlashPosition: { value: this.world.sky.flashPosition },
                uAcidColor: { value: colors.scatter },
                uWaterLine: { value: 0 }
            }
        })
    }

    // Smooth 3D value noise, so erosion is irregular rather than periodic.
    // A sum of sinusoids reads as a regular bulge; this does not.
    noise3(x, y, z)
    {
        const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z)
        const xf = x - xi, yf = y - yi, zf = z - zi

        const fade = (t) => t * t * (3 - 2 * t)
        const u = fade(xf), v = fade(yf), w = fade(zf)

        const hash = (a, b, c) =>
        {
            let h = a * 374761393 + b * 668265263 + c * 2147483647
            h = (h ^ (h >>> 13)) * 1274126177
            return ((h ^ (h >>> 16)) >>> 0) / 4294967296
        }

        const lerp = (a, b, t) => a + (b - a) * t

        return lerp(
            lerp(
                lerp(hash(xi, yi, zi),       hash(xi + 1, yi, zi),       u),
                lerp(hash(xi, yi + 1, zi),   hash(xi + 1, yi + 1, zi),   u), v),
            lerp(
                lerp(hash(xi, yi, zi + 1),     hash(xi + 1, yi, zi + 1),     u),
                lerp(hash(xi, yi + 1, zi + 1), hash(xi + 1, yi + 1, zi + 1), u), v),
            w) * 2 - 1
    }

    fbm3(x, y, z)
    {
        let sum = 0, amplitude = 1, frequency = 1

        for(let octave = 0; octave < 4; octave++)
        {
            sum += this.noise3(x * frequency, y * frequency, z * frequency) * amplitude
            amplitude *= 0.5
            frequency *= 2.07
        }

        return sum
    }

    // Push vertices around so the primitive stops reading as one. Displacement
    // rises with height, leaving the base broad and the crown eaten away,
    // which is roughly how wind erosion actually distributes.
    erode(geometry, strength, frequency, offset)
    {
        const position = geometry.attributes.position
        const vertex = new THREE.Vector3()

        for(let i = 0; i < position.count; i++)
        {
            vertex.fromBufferAttribute(position, i)

            const nx = this.fbm3(
                vertex.x * frequency + offset,
                vertex.y * frequency * 0.55,
                vertex.z * frequency)
            const ny = this.fbm3(
                vertex.x * frequency + 31.4 + offset,
                vertex.y * frequency * 0.75,
                vertex.z * frequency + 17.2)
            const nz = this.fbm3(
                vertex.x * frequency + 63.1 + offset,
                vertex.y * frequency * 0.55,
                vertex.z * frequency + 41.7)

            // Horizontal undercutting grows with height
            const heightFactor = 0.45 + Math.max(vertex.y, 0) * 0.020

            vertex.x += nx * strength * heightFactor
            vertex.z += nz * strength * heightFactor
            vertex.y += ny * strength * 0.42

            position.setXYZ(i, vertex.x, vertex.y, vertex.z)
        }

        position.needsUpdate = true
        geometry.computeVertexNormals()

        return geometry
    }

    // A half-torus standing on end, with the lower half cut away by the
    // waterline — the classic sea arch
    createArch(scale, offset)
    {
        const radius = 26 * scale
        const tube = 7.5 * scale

        const geometry = new THREE.TorusGeometry(radius, tube, 22, 72, Math.PI)
        geometry.rotateZ(Math.PI)
        geometry.translate(0, radius * 0.92, 0)

        return this.erode(geometry, 10.5 * scale, 0.055, offset)
    }

    // A tapered stack, wider at the base
    createStack(scale, offset)
    {
        const height = 60 * scale
        const geometry = new THREE.CylinderGeometry(
            9 * scale, 19 * scale, height, 26, 20
        )
        geometry.translate(0, height * 0.42, 0)

        return this.erode(geometry, 12.0 * scale, 0.048, offset)
    }

    // A low broken mesa
    createMesa(scale, offset)
    {
        const height = 26 * scale
        const geometry = new THREE.CylinderGeometry(
            17 * scale, 26 * scale, height, 28, 12
        )
        geometry.translate(0, height * 0.35, 0)

        return this.erode(geometry, 9.5 * scale, 0.052, offset)
    }

    setFormations()
    {
        this.group = new THREE.Group()
        this.geometries = []

        const cameraPosition = cameraConfig.position

        const {
            count, minRadius, maxRadius, distanceBias,
            heroCount, heroRadiusMin, heroRadiusMax, heroScaleMin, heroScaleMax
        } = this.parameters

        for(let i = 0; i < count + heroCount; i++)
        {
            // The first few are "hero" formations: large and close, so the
            // scene has something to read as architecture rather than a
            // uniform scatter of distant lumps.
            const isHero = i < heroCount

            const angle = this.random() * Math.PI * 2

            let distance, scale

            if(isHero)
            {
                distance = heroRadiusMin + this.random() * (heroRadiusMax - heroRadiusMin)
                scale = heroScaleMin + this.random() * (heroScaleMax - heroScaleMin)
            }

            else
            {
                // Raising t to a power pulls the distribution inward; a plain
                // sqrt spreads by area and buries almost everything in haze.
                const t = Math.pow(this.random(), distanceBias)
                distance = minRadius + (maxRadius - minRadius) * t
                scale = 0.55 + this.random() * 1.15
            }

            let geometry
            const kind = this.random()
            const offset = this.random() * 500

            if(kind < 0.42)
                geometry = this.createArch(scale, offset)
            else if(kind < 0.78)
                geometry = this.createStack(scale, offset)
            else
                geometry = this.createMesa(scale, offset)

            this.geometries.push(geometry)

            const x = Math.cos(angle) * distance
            const z = Math.sin(angle) * distance

            // Keep a clear bubble around the camera. Distance from the origin
            // is not sufficient — the camera sits well off-centre, so a
            // formation on the "inner" ring can still land on the lens.
            const dx = x - cameraPosition.x
            const dz = z - cameraPosition.z

            if(Math.sqrt(dx * dx + dz * dz) < this.parameters.cameraClearance)
            {
                geometry.dispose()
                this.geometries.pop()
                continue
            }

            const mesh = new THREE.Mesh(geometry, this.material)
            mesh.position.set(
                x,
                // Sink each formation a little so it emerges from the liquid
                -4 - this.random() * 9,
                z
            )
            mesh.rotation.y = this.random() * Math.PI * 2

            this.group.add(mesh)
        }

        this.scene.add(this.group)
    }

    setDebug()
    {
        if(!this.debug.active)
            return

        this.debugFolder = this.debug.ui.addFolder('islands')

        this.debugFolder.add(this.group, 'visible').name('visible')
        this.debugFolder.addColor(colors, 'rock')
    }

    update()
    {
        // Carry the lightning through so the rock catches the flash
        this.material.uniforms.uFlash.value = this.world.sky.flash
        this.material.uniforms.uTime.value = this.time.elapsed * 0.001
    }

    destroy()
    {
        this.geometries.forEach((geometry) => geometry.dispose())
        this.material.dispose()
    }
}
