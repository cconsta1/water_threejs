import * as THREE from 'three'
import Experience from '../Experience.js'
import rockVertexHead from '../Shaders/rocks/vertexHead.glsl'
import rockFragmentHead from '../Shaders/rocks/fragmentHead.glsl'
import rockGrade from '../Shaders/rocks/grade.glsl'
import rockWet from '../Shaders/rocks/wet.glsl'
import { rocks as config, waves as wavesConfig } from '../config.js'

const MIRROR_LAYER = 1

// Limestone stacks standing in the water, instances of one scanned boulder.
//
// Also gives the sea what it needs to react to them: a map of their height
// and of the distance to their waterline, a mirrored render for reflections,
// and the points along the waterline where the swell breaks.
export default class Rocks
{
    constructor()
    {
        this.experience = new Experience()
        this.scene = this.experience.scene
        this.renderer = this.experience.renderer.instance
        this.sizes = this.experience.sizes
        this.quality = this.experience.quality
        this.camera = this.experience.camera.instance
        this.sky = this.experience.world.sky
        this.waveField = this.experience.world.waveField

        this.breakPoints = []
        this.clip = { value: -1000 }
        this.uniforms = {
            uRockMap: { value: null },
            uRockArea: { value: new THREE.Vector4(...config.mapCentre, config.mapSize, 0) },
            uRockMirror: { value: null },
            uRockMirrorMatrix: { value: new THREE.Matrix4() }
        }

        this.setModels()
        this.setMap()
        this.setMirror()
        this.setLights()
        this.setLight()
    }

    setModels()
    {
        this.group = new THREE.Group()
        const model = this.experience.resources.items.seaStack
        if(!model)
            return

        this.material = this.createMaterial(model)

        for(const [ x, z, base, scale, turn, tilt ] of config.placements)
        {
            const stack = model.scene.clone()
            stack.position.set(x, base, z)
            stack.rotation.set(tilt, turn, tilt * 0.6)
            stack.scale.set(scale, scale * 1.22, scale)

            // The file holds two versions. Small stacks and the reflection
            // make do with the lighter one.
            const near = stack.getObjectByName('near')
            const far = stack.getObjectByName('far')
            const seen = scale > 6 ? near : far
            const mirrored = far

            for(const child of [ near, far ])
            {
                child.material = this.material
                child.castShadow = child === seen
                child.receiveShadow = true
                child.layers.disableAll()
            }
            seen.layers.enable(0)
            mirrored.layers.enable(MIRROR_LAYER)
            this.group.add(stack)
        }

        this.group.updateMatrixWorld(true)
        this.scene.add(this.group)
    }

    createMaterial(model)
    {
        let source = null
        model.scene.traverse((child) => { source ??= child.material })

        const anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy())
        source.map.anisotropy = anisotropy
        source.normalMap.anisotropy = anisotropy

        const material = new THREE.MeshStandardMaterial({
            map: source.map,
            normalMap: source.normalMap,
            normalScale: new THREE.Vector2(1.25, 1.25),
            roughness: 0.92,
            metalness: 0,
            // The scan is an open shell: light must not get in from behind
            shadowSide: THREE.DoubleSide
        })

        material.onBeforeCompile = (shader) =>
        {
            shader.uniforms.uClipHeight = this.clip
            shader.uniforms.uSwell = { value: null }
            shader.uniforms.uSwellTile = { value: wavesConfig.tiles[0] }
            shader.uniforms.uNoiseMap = { value: this.experience.world.textures.noise }
            this.swellUniform = shader.uniforms.uSwell
            this.swellUniform.value = this.waveField.uniforms.uDisplacement.value[0]

            shader.vertexShader = shader.vertexShader
                .replace('#include <common>', `#include <common>\n${rockVertexHead}`)
                .replace('#include <project_vertex>', '#include <project_vertex>\nvRockPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;')
            shader.fragmentShader = shader.fragmentShader
                .replace('#include <common>', `#include <common>\n${rockFragmentHead}`)
                .replace('#include <map_fragment>', `#include <map_fragment>\n${rockGrade}`)
                .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${rockWet}`)
        }

        return material
    }

    // Lowest height at which a viewer clears the stacks at this spot
    clearance(x, z)
    {
        const N = config.mapResolution
        const i = Math.round(((x - config.mapCentre[0]) / config.mapSize + 0.5) * N)
        const j = Math.round(((z - config.mapCentre[1]) / config.mapSize + 0.5) * N)
        const margin = 5

        let highest = -Infinity
        for(let b = Math.max(j - margin, 0); b <= Math.min(j + margin, N - 1); b++)
            for(let a = Math.max(i - margin, 0); a <= Math.min(i + margin, N - 1); a++)
                highest = Math.max(highest, this.height[b * N + a])

        return highest > 0 ? highest + 1.5 : -Infinity
    }

    // Rasterises the stacks from above on the CPU, then measures how far
    // every cell is from where rock meets water
    setMap()
    {
        const N = config.mapResolution
        const cell = config.mapSize / N
        const originX = config.mapCentre[0] - config.mapSize / 2
        const originZ = config.mapCentre[1] - config.mapSize / 2
        const height = new Float32Array(N * N).fill(-50)

        const vertices = [ new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3() ]
        this.group.traverse((mesh) =>
        {
            if(!mesh.isMesh || !mesh.layers.isEnabled(0))
                return

            const { position } = mesh.geometry.attributes
            const { array } = mesh.geometry.index
            const points = new Float32Array(position.count * 3)
            for(let i = 0; i < position.count; i++)
            {
                vertices[0].fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld)
                points[i * 3] = (vertices[0].x - originX) / cell - 0.5
                points[i * 3 + 1] = vertices[0].y
                points[i * 3 + 2] = (vertices[0].z - originZ) / cell - 0.5
            }

            for(let i = 0; i < array.length; i += 3)
                rasterise(points, array[i] * 3, array[i + 1] * 3, array[i + 2] * 3, height, N)
        })

        this.height = height
        const outside = distanceTransform(height, N, (y) => y > 0)
        const inside = distanceTransform(height, N, (y) => y <= 0)

        // A softened copy for casting shadows, or the cells show in their edge
        const soft = blur(blur(height.map((y) => Math.max(y, -3)), N), N)

        this.distance = new Float32Array(N * N)
        const data = new Uint16Array(N * N * 4)
        for(let i = 0; i < N * N; i++)
        {
            this.distance[i] = (outside[i] - inside[i]) * cell
            data[i * 4] = THREE.DataUtils.toHalfFloat(height[i])
            data[i * 4 + 1] = THREE.DataUtils.toHalfFloat(THREE.MathUtils.clamp(this.distance[i], -60, 60))
            data[i * 4 + 2] = THREE.DataUtils.toHalfFloat(soft[i])
        }

        this.map = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.HalfFloatType)
        this.map.minFilter = this.map.magFilter = THREE.LinearFilter
        this.map.needsUpdate = true
        this.uniforms.uRockMap.value = this.map

        this.findBreakPoints(N, cell, originX, originZ)
    }

    // Spots on the waterline that the swell can reach: the side that faces it
    // and, more weakly, the flanks it wraps around
    findBreakPoints(N, cell, originX, originZ)
    {
        const { swellAngle } = this.waveField.spectrum
        const towardsX = -Math.cos(swellAngle)
        const towardsZ = -Math.sin(swellAngle)
        const candidates = []

        for(let j = 1; j < N - 1; j++)
        {
            for(let i = 1; i < N - 1; i++)
            {
                const d = this.distance[j * N + i]
                if(d < 0.15 || d > 0.6)
                    continue

                const nx = this.distance[j * N + i + 1] - this.distance[j * N + i - 1]
                const nz = this.distance[(j + 1) * N + i] - this.distance[(j - 1) * N + i]
                const length = Math.hypot(nx, nz) || 1
                const facing = (nx * towardsX + nz * towardsZ) / length
                if(facing > -0.35)
                    candidates.push({
                        x: originX + (i + 0.5) * cell,
                        z: originZ + (j + 0.5) * cell,
                        nx: nx / length,
                        nz: nz / length,
                        exposure: 0.62 + 0.38 * facing
                    })
            }
        }

        candidates.sort((a, b) => b.exposure - a.exposure)
        for(const point of candidates)
        {
            if(this.breakPoints.length >= 22)
                break
            if(this.breakPoints.every((other) => Math.hypot(other.x - point.x, other.z - point.z) > 2.6))
                this.breakPoints.push(point)
        }
    }

    // The stacks seen from below the surface, for the sea to reflect
    setMirror()
    {
        this.mirror = new THREE.WebGLRenderTarget(4, 4, {
            type: THREE.HalfFloatType,
            samples: this.quality.settings.antialias ? 2 : 0,
            generateMipmaps: true,
            minFilter: THREE.LinearMipmapLinearFilter
        })
        this.mirrorCamera = new THREE.PerspectiveCamera()
        this.mirrorCamera.matrixAutoUpdate = false
        this.mirrorCamera.layers.set(MIRROR_LAYER)
        this.frustum = new THREE.Frustum()
        this.viewProjection = new THREE.Matrix4()
        this.bounds = new THREE.Sphere(new THREE.Vector3(config.mapCentre[0], 0, config.mapCentre[1]), 34)
        this.uniforms.uRockMirror.value = this.mirror.texture
        this.flip = new THREE.Matrix4().makeScale(1, -1, 1)
        this.bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
        this.mirrorSize = new THREE.Vector2()
        this.clearColor = new THREE.Color()
    }

    setLights()
    {
        const [ x, z ] = config.mapCentre
        this.sun = new THREE.DirectionalLight(0xffffff, 1)
        this.sun.castShadow = true
        this.sun.shadow.mapSize.setScalar(this.quality.settings.shadowSize)
        this.sun.shadow.bias = -0.0004
        this.sun.shadow.normalBias = 0.06
        this.sun.shadow.radius = 2.5
        const { camera } = this.sun.shadow
        camera.left = camera.bottom = -30
        camera.right = camera.top = 30
        camera.near = 1
        camera.far = 200
        this.sun.target.position.set(x, 2, z)

        this.fill = new THREE.HemisphereLight(0xffffff, 0xffffff, 1)
        this.sun.layers.enable(MIRROR_LAYER)
        this.fill.layers.enable(MIRROR_LAYER)
        this.scene.add(this.sun, this.sun.target, this.fill)

        // The stacks do not move, so shadows only change with the sun
        this.renderer.shadowMap.enabled = true
        this.renderer.shadowMap.type = THREE.PCFShadowMap
        this.renderer.shadowMap.autoUpdate = false
    }

    setLight()
    {
        const { sunDirection, sunRadiance, skyIrradiance } = this.sky
        this.sun.position.copy(this.sun.target.position).addScaledVector(sunDirection, 90)
        this.sun.color.copy(sunRadiance)
        this.fill.color.copy(skyIrradiance)

        // Shallow water throws turquoise light back up at the rock
        const down = Math.max(sunDirection.y, 0)
        this.fill.groundColor.setRGB(
            (sunRadiance.r * down + skyIrradiance.r) * 0.085,
            (sunRadiance.g * down + skyIrradiance.g) * 0.125,
            (sunRadiance.b * down + skyIrradiance.b) * 0.125
        )
        this.renderer.shadowMap.needsUpdate = true
    }

    update()
    {
        if(this.swellUniform)
            this.swellUniform.value = this.waveField.uniforms.uDisplacement.value[0]
    }

    // Called once the camera has settled for the frame
    renderMirror()
    {
        const { renderer, camera, mirrorCamera } = this

        this.viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
        this.frustum.setFromProjectionMatrix(this.viewProjection)
        if(!this.frustum.intersectsSphere(this.bounds))
        {
            // Nothing to reflect. An empty matrix keeps the last image unused.
            this.uniforms.uRockMirrorMatrix.value.multiplyScalar(0)
            return
        }

        const { mirrorScale } = this.quality.settings
        renderer.getDrawingBufferSize(this.mirrorSize).multiplyScalar(mirrorScale).floor()
        if(this.mirror.width !== this.mirrorSize.x || this.mirror.height !== this.mirrorSize.y)
            this.mirror.setSize(this.mirrorSize.x, this.mirrorSize.y)

        // Reflect the camera through the mean water level. Flipping it a
        // second time in its own space keeps the triangles wound correctly.
        mirrorCamera.projectionMatrix.copy(camera.projectionMatrix)
        mirrorCamera.projectionMatrixInverse.copy(camera.projectionMatrixInverse)
        mirrorCamera.matrix.copy(this.flip).multiply(camera.matrixWorld).multiply(this.flip)
        mirrorCamera.matrix.decompose(mirrorCamera.position, mirrorCamera.quaternion, mirrorCamera.scale)
        mirrorCamera.updateMatrixWorld(true)

        this.uniforms.uRockMirrorMatrix.value.copy(this.bias)
            .multiply(mirrorCamera.projectionMatrix)
            .multiply(mirrorCamera.matrixWorldInverse)

        // Shadows are drawn with whichever camera comes first, and that has
        // to be the main one, or they are cast by the light version
        const { shadowMap } = renderer
        const shadowsPending = shadowMap.needsUpdate
        shadowMap.needsUpdate = false

        const previousAlpha = renderer.getClearAlpha()
        renderer.getClearColor(this.clearColor)
        renderer.setClearColor(0x000000, 0)
        this.clip.value = -0.4
        renderer.setRenderTarget(this.mirror)
        renderer.render(this.scene, mirrorCamera)
        renderer.setRenderTarget(null)
        this.clip.value = -1000
        renderer.setClearColor(this.clearColor, previousAlpha)
        shadowMap.needsUpdate = shadowsPending
    }

    destroy()
    {
        this.mirror.dispose()
        this.map.dispose()
        this.material?.map.dispose()
        this.material?.normalMap.dispose()
        this.material?.dispose()
        this.group.traverse((child) => child.geometry?.dispose())
        this.sun.dispose()
    }
}

// Writes the highest point of a triangle into each cell it covers
function rasterise(points, a, b, c, height, N)
{
    const ax = points[a], ay = points[a + 1], az = points[a + 2]
    const bx = points[b], by = points[b + 1], bz = points[b + 2]
    const cx = points[c], cy = points[c + 1], cz = points[c + 2]

    const area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az)
    if(Math.abs(area) < 1e-9)
        return

    const x0 = Math.max(Math.ceil(Math.min(ax, bx, cx)), 0)
    const x1 = Math.min(Math.floor(Math.max(ax, bx, cx)), N - 1)
    const z0 = Math.max(Math.ceil(Math.min(az, bz, cz)), 0)
    const z1 = Math.min(Math.floor(Math.max(az, bz, cz)), N - 1)

    for(let z = z0; z <= z1; z++)
    {
        for(let x = x0; x <= x1; x++)
        {
            const v = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / area
            const w = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / area
            if(v < 0 || w < 0 || v + w > 1)
                continue

            const y = ay + (by - ay) * v + (cy - ay) * w
            if(y > height[z * N + x])
                height[z * N + x] = y
        }
    }
}

// Average over a 5x5 neighbourhood
function blur(field, N)
{
    const result = new Float32Array(N * N)
    for(let j = 0; j < N; j++)
        for(let i = 0; i < N; i++)
        {
            let sum = 0
            for(let b = -2; b <= 2; b++)
                for(let a = -2; a <= 2; a++)
                    sum += field[Math.min(Math.max(j + b, 0), N - 1) * N + Math.min(Math.max(i + a, 0), N - 1)]
            result[j * N + i] = sum / 25
        }
    return result
}

// Two-pass chamfer distance, in cells, to the nearest cell that matches
function distanceTransform(height, N, matches)
{
    const DIAGONAL = Math.SQRT2
    const d = new Float32Array(N * N)
    for(let i = 0; i < d.length; i++)
        d[i] = matches(height[i]) ? 0 : 1e4

    const relax = (i, j, di, dj, cost) =>
    {
        const x = i + di
        const y = j + dj
        if(x >= 0 && x < N && y >= 0 && y < N)
            d[j * N + i] = Math.min(d[j * N + i], d[y * N + x] + cost)
    }

    for(let j = 0; j < N; j++)
        for(let i = 0; i < N; i++)
        {
            relax(i, j, -1, 0, 1)
            relax(i, j, 0, -1, 1)
            relax(i, j, -1, -1, DIAGONAL)
            relax(i, j, 1, -1, DIAGONAL)
        }
    for(let j = N - 1; j >= 0; j--)
        for(let i = N - 1; i >= 0; i--)
        {
            relax(i, j, 1, 0, 1)
            relax(i, j, 0, 1, 1)
            relax(i, j, 1, 1, DIAGONAL)
            relax(i, j, -1, 1, DIAGONAL)
        }
    return d
}
