import * as THREE from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import Experience from '../Experience.js'
import { marchingCubes } from '../Utils/MarchingCubes.js'
import rockVertexShader from '../Shaders/rock/vertex.glsl'
import rockFragmentShader from '../Shaders/rock/fragment.glsl'
import {
    islands as islandsConfig,
    colors,
    ocean as oceanConfig,
    camera as cameraConfig
} from '../config.js'

// Sea stacks and arches, built as signed distance fields and polygonised.
//
// The earlier approach displaced the vertices of a torus or cylinder, which
// tears the mesh: neighbouring vertices move independently, so faces stretch
// into spikes and pass through each other. An SDF is watertight by
// construction, and smooth-minimum lets separate lumps melt into one another
// so a stack reads as a single eroded mass rather than a pile of primitives.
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
        this.random = this.makeRandom(this.parameters.seed)

        this.setMaterial()
        this.setFormations()
        this.setDebug()
    }

    // Deterministic PRNG (mulberry32), so the scene is identical each reload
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

    // ─── Noise, for eroding the distance field ────────────────────

    hash3(x, y, z)
    {
        let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 1274126177)
        h = Math.imul(h ^ (h >>> 13), 1274126177)
        return ((h ^ (h >>> 16)) >>> 0) / 4294967296
    }

    noise3(x, y, z)
    {
        const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z)
        const xf = x - xi, yf = y - yi, zf = z - zi

        const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10)
        const u = fade(xf), v = fade(yf), w = fade(zf)
        const lerp = (a, b, t) => a + (b - a) * t

        return lerp(
            lerp(
                lerp(this.hash3(xi, yi, zi),         this.hash3(xi + 1, yi, zi),         u),
                lerp(this.hash3(xi, yi + 1, zi),     this.hash3(xi + 1, yi + 1, zi),     u), v),
            lerp(
                lerp(this.hash3(xi, yi, zi + 1),     this.hash3(xi + 1, yi, zi + 1),     u),
                lerp(this.hash3(xi, yi + 1, zi + 1), this.hash3(xi + 1, yi + 1, zi + 1), u), v),
            w) * 2 - 1
    }

    fbm3(x, y, z, octaves = 4)
    {
        let sum = 0, amplitude = 1, frequency = 1, norm = 0

        for(let o = 0; o < octaves; o++)
        {
            sum += this.noise3(x * frequency, y * frequency, z * frequency) * amplitude
            norm += amplitude
            amplitude *= 0.5
            frequency *= 2.03
        }

        return sum / norm
    }

    // ─── SDF primitives and operators ─────────────────────────────

    // Polynomial smooth minimum: blends two surfaces into one continuous
    // form instead of leaving a hard crease where they meet
    static smoothMin(a, b, k)
    {
        const h = Math.max(0, Math.min(1, 0.5 + 0.5 * (b - a) / k))
        return b * (1 - h) + a * h - k * h * (1 - h)
    }

    static sdEllipsoid(x, y, z, rx, ry, rz)
    {
        const k0 = Math.sqrt((x / rx) ** 2 + (y / ry) ** 2 + (z / rz) ** 2)
        const k1 = Math.sqrt((x / (rx * rx)) ** 2 + (y / (ry * ry)) ** 2 + (z / (rz * rz)) ** 2)
        return k1 > 1e-9 ? k0 * (k0 - 1) / k1 : -Math.min(rx, ry, rz)
    }

    // Vertical capsule — the backbone of a sea stack
    static sdCapsule(x, y, z, height, radius)
    {
        const cy = Math.max(0, Math.min(height, y))
        return Math.sqrt(x * x + (y - cy) ** 2 + z * z) - radius
    }

    // Torus lying in the XY plane, giving the opening of an arch
    static sdTorus(x, y, z, major, minor)
    {
        const q = Math.sqrt(x * x + y * y) - major
        return Math.sqrt(q * q + z * z) - minor
    }

    // Build one formation's distance field, then polygonise it
    buildGeometry(shape)
    {
        const { field, bounds, resolution } = shape

        const positions = marchingCubes(field, bounds, resolution)

        if(positions.length === 0)
            return null

        let geometry = new THREE.BufferGeometry()
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))

        // Marching cubes emits a soup of independent triangles; welding the
        // coincident vertices is what allows smooth shading across faces
        geometry = mergeVertices(geometry, 1e-4)
        geometry.computeVertexNormals()

        return geometry
    }

    // ─── Formation shapes ─────────────────────────────────────────

    // A sea arch: two legs joined by a span, with the opening cut by a torus
    createArch(scale, seed)
    {
        const height = 96 * scale
        const span = 40 * scale
        const legRadius = 12.5 * scale
        const extent = span + legRadius * 2 + 26 * scale

        // Erosion has to stay well under the leg radius, or the noise closes
        // the opening back up and the arch reads as a lump
        const erosion = 3.4 * scale
        const frequency = 0.05 / scale

        const field = (x, y, z) =>
        {
            // Two legs, splayed slightly outward at the foot
            const splay = (1.0 - Math.min(Math.max(y / height, 0), 1)) * 9 * scale
            const legA = Islands.sdCapsule(x - span - splay, y, z, height * 0.66, legRadius)
            const legB = Islands.sdCapsule(x + span + splay, y, z, height * 0.66, legRadius)

            // The span across the top
            const bridge = Islands.sdEllipsoid(
                x, y - height * 0.72, z,
                span + legRadius * 1.3, 14 * scale, legRadius * 1.05
            )

            let d = Islands.smoothMin(legA, legB, 22 * scale)
            d = Islands.smoothMin(d, bridge, 15 * scale)

            // Carve the opening. An ellipsoid gives a taller, more gothic
            // void than a torus, and reads as an arch from further away.
            const hole = Islands.sdEllipsoid(
                x, y - height * 0.34, z,
                span * 0.80, height * 0.34, legRadius * 4.0
            )
            d = Math.max(d, -hole)

            // A broad base so it sits in the sea rather than balancing on it
            const base = Islands.sdEllipsoid(x, y + 6 * scale, z, span * 1.30, 22 * scale, span * 0.62)
            d = Islands.smoothMin(d, base, 16 * scale)

            // Erode: subtracting noise eats into the surface everywhere at
            // once, which cannot tear the mesh the way vertex displacement does
            d += this.fbm3(x * frequency + seed, y * frequency * 0.8, z * frequency, 4) * erosion
            d += this.fbm3(x * frequency * 3.1 + seed, y * frequency * 2.6, z * frequency * 3.1, 3)
                * erosion * 0.35

            return d
        }

        return {
            field,
            bounds: {
                min: [-extent, -34 * scale, -extent * 0.7],
                max: [ extent, height * 1.15, extent * 0.7]
            },
            resolution: this.parameters.resolution
        }
    }

    // A tapered stack of stacked lumps — the classic sea stack
    createStack(scale, seed)
    {
        const height = 105 * scale
        const radius = 15 * scale
        const extent = radius * 3.6

        const erosion = 4.0 * scale
        const frequency = 0.046 / scale

        // A few offset lumps up the column, so the profile bulges and pinches
        const lumps = []
        for(let i = 0; i < 4; i++)
        {
            const t = i / 3
            lumps.push({
                y: height * (0.10 + t * 0.80),
                // Taper hard toward the top, which is what makes a stack read
                // as a spire rather than a mushroom
                r: radius * (1.25 - t * 0.80),
                ox: (this.random() - 0.5) * radius * 0.55,
                oz: (this.random() - 0.5) * radius * 0.55
            })
        }

        const field = (x, y, z) =>
        {
            // Taper the core column with height
            const taper = 1.0 - Math.min(Math.max(y / height, 0), 1) * 0.55
            let d = Islands.sdCapsule(x, y, z, height * 0.88, radius * 0.62 * taper)

            for(const lump of lumps)
            {
                const lumpD = Islands.sdEllipsoid(
                    x - lump.ox, y - lump.y, z - lump.oz,
                    lump.r, lump.r * 1.15, lump.r
                )
                d = Islands.smoothMin(d, lumpD, 9 * scale)
            }

            const base = Islands.sdEllipsoid(x, y + 6 * scale, z, radius * 2.1, 20 * scale, radius * 2.0)
            d = Islands.smoothMin(d, base, 15 * scale)

            d += this.fbm3(x * frequency + seed, y * frequency * 0.75, z * frequency, 4) * erosion
            d += this.fbm3(x * frequency * 3.3 + seed, y * frequency * 2.8, z * frequency * 3.3, 3)
                * erosion * 0.32

            return d
        }

        return {
            field,
            bounds: {
                min: [-extent, -30 * scale, -extent],
                max: [ extent, height * 1.15, extent]
            },
            resolution: this.parameters.resolution
        }
    }

    // A low, broad, wave-cut platform
    createMesa(scale, seed)
    {
        const height = 30 * scale
        const radius = 34 * scale
        const extent = radius * 1.9

        const erosion = 4.2 * scale
        const frequency = 0.042 / scale

        const field = (x, y, z) =>
        {
            let d = Islands.sdEllipsoid(x, y - height * 0.30, z, radius, height * 0.85, radius * 0.82)

            // A second offset mass, so it is not a clean dome
            const shoulder = Islands.sdEllipsoid(
                x - radius * 0.45, y - height * 0.12, z + radius * 0.3,
                radius * 0.62, height * 0.55, radius * 0.55
            )
            d = Islands.smoothMin(d, shoulder, 16 * scale)

            d += this.fbm3(x * frequency + seed, y * frequency * 1.1, z * frequency, 4) * erosion
            d += this.fbm3(x * frequency * 3.0 + seed, y * frequency * 2.4, z * frequency * 3.0, 3)
                * erosion * 0.30

            return d
        }

        return {
            field,
            bounds: {
                min: [-extent, -28 * scale, -extent],
                max: [ extent, height * 1.5, extent]
            },
            resolution: Math.round(this.parameters.resolution * 0.85)
        }
    }

    setFormations()
    {
        this.group = new THREE.Group()
        this.geometries = []

        const cameraPosition = cameraConfig.position

        const {
            count, minRadius, maxRadius, distanceBias,
            heroCount, heroRadiusMin, heroRadiusMax, heroScaleMin, heroScaleMax,
            cameraClearance
        } = this.parameters

        for(let i = 0; i < count + heroCount; i++)
        {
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
                const t = Math.pow(this.random(), distanceBias)
                distance = minRadius + (maxRadius - minRadius) * t
                scale = 0.6 + this.random() * 1.05
            }

            const x = Math.cos(angle) * distance
            const z = Math.sin(angle) * distance

            // Keep a clear bubble around the camera. Distance from the origin
            // is not sufficient — the camera sits well off-centre, so an
            // "inner" formation can still land on the lens.
            const dx = x - cameraPosition.x
            const dz = z - cameraPosition.z

            if(Math.sqrt(dx * dx + dz * dz) < cameraClearance)
                continue

            const seed = this.random() * 400

            let shape
            const kind = this.random()

            if(kind < 0.34)
                shape = this.createArch(scale, seed)
            else if(kind < 0.74)
                shape = this.createStack(scale, seed)
            else
                shape = this.createMesa(scale, seed)

            const geometry = this.buildGeometry(shape)
            if(!geometry) continue

            this.geometries.push(geometry)

            const mesh = new THREE.Mesh(geometry, this.material)

            // Anchor against the geometry's own measured base rather than a
            // fixed offset. The marching-cubes surface does not reach the
            // bottom of the sampling volume, so an assumed depth leaves the
            // smaller formations hanging above the waterline.
            geometry.computeBoundingBox()
            const base = geometry.boundingBox.min.y

            // Drop the base below the trough of the waves so the waterline
            // always cuts into solid rock
            const submerge = 6 + this.random() * 10 * scale
            mesh.position.set(x, -base - submerge, z)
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
        this.debugFolder.add({ formations: this.group.children.length }, 'formations').disable()
        this.debugFolder.addColor(colors, 'rock')
    }

    update()
    {
        this.material.uniforms.uFlash.value = this.world.sky.flash
        this.material.uniforms.uTime.value = this.time.elapsed * 0.001
    }

    destroy()
    {
        this.geometries.forEach((geometry) => geometry.dispose())
        this.material.dispose()
    }
}
