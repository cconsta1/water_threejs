import * as THREE from 'three'
import Experience from '../Experience.js'
import rocksVertexShader from '../Shaders/rocks/vertex.glsl'
import rocksFragmentShader from '../Shaders/rocks/fragment.glsl'
import { rocks as config } from '../config.js'

const MIRROR_LAYER = 1

// Petra tou Romiou: the stack, the great rock beside it, and the low ones
// the swell runs over.
//
// Next to the model there is a small volume holding the distance to the rock
// at every point around it. Reflections, the foam at the waterline and the
// places where the swell breaks are all read from that.
export default class Rocks
{
    constructor()
    {
        this.experience = new Experience()
        this.scene = this.experience.scene
        this.renderer = this.experience.renderer.instance
        this.quality = this.experience.quality
        this.camera = this.experience.camera.instance
        this.world = this.experience.world
        this.resources = this.experience.resources

        this.breakPoints = []
        this.origin = new THREE.Vector3(...config.fieldMin)
        this.size = new THREE.Vector3(...config.fieldSize)
        this.bounds = new THREE.Sphere(new THREE.Vector3(...config.centre), config.radius)

        this.setField()
        this.setClimb()
        this.findBreakPoints()
        this.setMirror()
        this.setShadow()
    }

    setField()
    {
        const [ X, Y, Z ] = config.fieldCells
        const file = this.resources.items.rockField
        // Without the file the sea is simply empty: far from rock everywhere
        this.cells = file ? new Uint8Array(file) : new Uint8Array(X * Y * Z).fill(255)

        this.field = new THREE.Data3DTexture(this.cells, X, Y, Z)
        this.field.format = THREE.RedFormat
        this.field.type = THREE.UnsignedByteType
        this.field.minFilter = this.field.magFilter = THREE.LinearFilter
        this.field.unpackAlignment = 1
        this.field.needsUpdate = true

        this.uniforms = {
            uRockField: { value: this.field },
            uRockMin: { value: this.origin },
            uRockSize: { value: this.size }
        }
    }

    distance(i, j, k)
    {
        const [ X, Y ] = config.fieldCells
        return (this.cells[(k * Y + j) * X + i] - 128) / 20
    }

    // The lowest a viewer may be over each spot: a steep tent draped over the
    // rock, so the camera rides up and over it instead of through it
    setClimb()
    {
        const [ X, Y, Z ] = config.fieldCells
        const cell = config.fieldSize[0] / X
        const tops = []
        for(let k = 0; k < Z; k += 2)
            for(let i = 0; i < X; i += 2)
                for(let j = Y - 1; j >= 0; j--)
                    if(this.distance(i, j, k) < 0)
                    {
                        const y = config.fieldMin[1] + (j + 0.5) * cell
                        if(y > 0)
                            tops.push([ (i + 0.5) * cell, y, (k + 0.5) * cell ])
                        break
                    }

        this.climbMargin = 9
        this.climbCell = 1
        this.climbWidth = Math.ceil((config.fieldSize[0] + this.climbMargin * 2) / this.climbCell)
        this.climbDepth = Math.ceil((config.fieldSize[2] + this.climbMargin * 2) / this.climbCell)
        this.climb = new Float32Array(this.climbWidth * this.climbDepth).fill(-100)
        for(let b = 0; b < this.climbDepth; b++)
            for(let a = 0; a < this.climbWidth; a++)
            {
                const x = a * this.climbCell - this.climbMargin
                const z = b * this.climbCell - this.climbMargin
                let highest = -100
                for(const [ tx, ty, tz ] of tops)
                    highest = Math.max(highest, ty + 3.2 - 2.6 * Math.hypot(tx - x, tz - z))
                this.climb[b * this.climbWidth + a] = highest
            }
    }

    clearance(x, z)
    {
        const a = (x - this.origin.x + this.climbMargin) / this.climbCell
        const b = (z - this.origin.z + this.climbMargin) / this.climbCell
        if(a < 0 || b < 0 || a >= this.climbWidth - 1 || b >= this.climbDepth - 1)
            return -100

        const i = Math.floor(a)
        const j = Math.floor(b)
        const at = (p, q) => this.climb[(j + q) * this.climbWidth + i + p]
        return THREE.MathUtils.lerp(
            THREE.MathUtils.lerp(at(0, 0), at(1, 0), a - i),
            THREE.MathUtils.lerp(at(0, 1), at(1, 1), a - i),
            b - j
        )
    }

    // Spots on the waterline that the swell can reach: the side that faces it
    // and, more weakly, the flanks it wraps around
    findBreakPoints()
    {
        const [ X, , Z ] = config.fieldCells
        const cell = config.fieldSize[0] / X
        const level = Math.floor(-config.fieldMin[1] / cell)
        const { swellAngle } = this.world.waveField.spectrum
        const candidates = []

        for(let k = 1; k < Z - 1; k++)
            for(let i = 1; i < X - 1; i++)
            {
                const d = this.distance(i, level, k)
                if(d < 0.1 || d > 0.65)
                    continue

                const nx = this.distance(i + 1, level, k) - this.distance(i - 1, level, k)
                const nz = this.distance(i, level, k + 1) - this.distance(i, level, k - 1)
                const length = Math.hypot(nx, nz) || 1
                const facing = -(nx * Math.cos(swellAngle) + nz * Math.sin(swellAngle)) / length
                if(facing > -0.35)
                    candidates.push({
                        x: this.origin.x + (i + 0.5) * cell,
                        z: this.origin.z + (k + 0.5) * cell,
                        nx: nx / length,
                        nz: nz / length,
                        exposure: 0.62 + 0.38 * facing,
                        // A wall throws the water up, a low rock lets it over
                        wall: this.distance(i, level + 4, k) < 1.2 ? 1 : 0.55
                    })
            }

        candidates.sort((a, b) => b.exposure - a.exposure)
        for(const point of candidates)
        {
            if(this.breakPoints.length >= 28)
                break
            if(this.breakPoints.every((other) => Math.hypot(other.x - point.x, other.z - point.z) > 2.2))
                this.breakPoints.push(point)
        }
    }

    // Built last, once everything that lights the rock exists
    setModel()
    {
        const { rocksModel, rocksFar, rockColor, rockNormal } = this.resources.items
        this.group = new THREE.Group()
        if(!rocksModel)
            return

        for(const texture of [ rockColor, rockNormal ])
        {
            if(!texture)
                continue
            texture.flipY = false
            texture.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy())
        }
        if(rockColor)
            rockColor.colorSpace = THREE.SRGBColorSpace

        // Close-up stone, laid over the scan from three sides
        const { stone, stoneRelief, stoneCracks } = this.resources.items
        for(const texture of [ stone, stoneRelief, stoneCracks ])
        {
            if(!texture)
                continue
            texture.wrapS = texture.wrapT = THREE.RepeatWrapping
            texture.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy())
        }
        if(stone)
            stone.colorSpace = THREE.SRGBColorSpace

        const { sky, waveField, textures } = this.world
        this.clip = { value: -100 }
        this.material = new THREE.ShaderMaterial({
            vertexShader: rocksVertexShader,
            fragmentShader: rocksFragmentShader,
            uniforms:
            {
                ...sky.lightUniforms,
                ...sky.mapUniforms,
                ...waveField.uniforms,
                ...this.shadowUniforms,
                uRain: sky.weatherUniforms.uRain,
                uRockColor: { value: rockColor ?? null },
                uRockNormal: { value: rockNormal ?? null },
                uNoiseMap: { value: textures.noise },
                uClipHeight: this.clip,
                uStone: { value: stone ?? null },
                uStoneRelief: { value: stoneRelief ?? null },
                uStoneCracks: { value: stoneCracks ?? null }
            }
        })

        this.addModel(rocksModel.scene, 0)
        // The light version is only for the reflection
        this.addModel((rocksFar ?? rocksModel).scene.clone(), MIRROR_LAYER)
        this.scene.add(this.group)
    }

    addModel(model, layer)
    {
        model.traverse((child) =>
        {
            if(!child.isMesh)
                return
            const { attributes } = child.geometry
            if(attributes.color)
            {
                child.geometry.setAttribute('occlusion', attributes.color)
                child.geometry.deleteAttribute('color')
            }
            child.material = this.material
            // Before the sea, so water behind it is never shaded
            child.renderOrder = -1
            child.layers.set(layer)
        })
        this.group.add(model)
    }

    // What the sun or moon can see. The rocks stand still, so this is only
    // drawn again when the light has moved.
    setShadow()
    {
        const size = this.quality.settings.shadowSize
        this.shadow = new THREE.WebGLRenderTarget(size, size, {
            minFilter: THREE.NearestFilter,
            magFilter: THREE.NearestFilter
        })

        const { radius } = this.bounds
        this.shadowCamera = new THREE.OrthographicCamera(-radius, radius, radius, -radius, 1, radius * 4)
        this.shadowMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide })
        this.shadowFrom = new THREE.Vector3()
        this.clearColor = new THREE.Color()

        this.shadowUniforms = {
            uRockShadow: { value: this.shadow.texture },
            uRockShadowMatrix: { value: new THREE.Matrix4() },
            uRockShadowTexel: { value: 1 / size }
        }
    }

    renderShadow()
    {
        const { keyDirection } = this.world.sky
        if(this.shadowFrom.angleTo(keyDirection) < 0.0012)
            return
        this.shadowFrom.copy(keyDirection)

        const { renderer, shadowCamera, bounds } = this
        shadowCamera.position.copy(bounds.center).addScaledVector(keyDirection, bounds.radius * 2)
        shadowCamera.lookAt(bounds.center)
        shadowCamera.updateMatrixWorld()
        this.shadowUniforms.uRockShadowMatrix.value
            .multiplyMatrices(shadowCamera.projectionMatrix, shadowCamera.matrixWorldInverse)

        // While it is being drawn nothing may read it
        const { overrideMaterial } = this.scene
        const others = this.scene.children.filter((child) => child !== this.group && child.visible)
        for(const child of others)
            child.visible = false
        this.scene.overrideMaterial = this.shadowMaterial
        const alpha = renderer.getClearAlpha()
        renderer.getClearColor(this.clearColor)
        renderer.setClearColor(0xffffff, 1)
        renderer.setRenderTarget(this.shadow)
        renderer.clear()
        renderer.render(this.scene, shadowCamera)
        renderer.setRenderTarget(null)
        renderer.setClearColor(this.clearColor, alpha)
        this.scene.overrideMaterial = overrideMaterial
        for(const child of others)
            child.visible = true
    }

    // The rocks seen from below the surface, for the sea to reflect
    setMirror()
    {
        this.mirror = new THREE.WebGLRenderTarget(4, 4, {
            type: THREE.HalfFloatType,
            generateMipmaps: true,
            minFilter: THREE.LinearMipmapLinearFilter
        })
        this.mirrorCamera = new THREE.PerspectiveCamera()
        this.mirrorCamera.matrixAutoUpdate = false
        this.mirrorCamera.layers.set(MIRROR_LAYER)
        this.frustum = new THREE.Frustum()
        this.viewProjection = new THREE.Matrix4()
        this.flip = new THREE.Matrix4().makeScale(1, -1, 1)
        this.bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
        this.mirrorSize = new THREE.Vector2()
        this.clearColor = new THREE.Color()

        this.mirrorUniforms = {
            uRockMirror: { value: this.mirror.texture },
            uRockMirrorMatrix: { value: new THREE.Matrix4().multiplyScalar(0) }
        }
    }

    // Called once the camera has settled for the frame
    prepareRender()
    {
        this.renderShadow()
        if(this.material)
            this.renderMirror()
    }

    renderMirror()
    {
        const { renderer, camera, mirrorCamera } = this
        const matrix = this.mirrorUniforms.uRockMirrorMatrix.value

        this.viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
        this.frustum.setFromProjectionMatrix(this.viewProjection)
        if(!this.frustum.intersectsSphere(this.bounds))
        {
            // Nothing to reflect. An empty matrix keeps the last image unused.
            matrix.multiplyScalar(0)
            return
        }

        renderer.getDrawingBufferSize(this.mirrorSize).multiplyScalar(this.quality.settings.mirrorScale).floor()
        if(this.mirror.width !== this.mirrorSize.x || this.mirror.height !== this.mirrorSize.y)
            this.mirror.setSize(this.mirrorSize.x, this.mirrorSize.y)

        // Reflect the camera through the mean water level. Flipping it a
        // second time in its own space keeps the triangles wound correctly.
        mirrorCamera.projectionMatrix.copy(camera.projectionMatrix)
        mirrorCamera.projectionMatrixInverse.copy(camera.projectionMatrixInverse)
        mirrorCamera.matrix.copy(this.flip).multiply(camera.matrixWorld).multiply(this.flip)
        mirrorCamera.matrix.decompose(mirrorCamera.position, mirrorCamera.quaternion, mirrorCamera.scale)
        mirrorCamera.updateMatrixWorld(true)

        matrix.copy(this.bias)
            .multiply(mirrorCamera.projectionMatrix)
            .multiply(mirrorCamera.matrixWorldInverse)

        const previousAlpha = renderer.getClearAlpha()
        renderer.getClearColor(this.clearColor)
        renderer.setClearColor(0x000000, 0)
        this.clip.value = -0.4
        renderer.setRenderTarget(this.mirror)
        renderer.render(this.scene, mirrorCamera)
        renderer.setRenderTarget(null)
        this.clip.value = -100
        renderer.setClearColor(this.clearColor, previousAlpha)
    }

    destroy()
    {
        this.mirror.dispose()
        this.shadow.dispose()
        this.shadowMaterial.dispose()
        this.field.dispose()
        this.material?.uniforms.uRockColor.value?.dispose()
        this.material?.uniforms.uRockNormal.value?.dispose()
        this.material?.uniforms.uStone.value?.dispose()
        this.material?.uniforms.uStoneRelief.value?.dispose()
        this.material?.uniforms.uStoneCracks.value?.dispose()
        this.material?.dispose()
        this.group.traverse((child) => child.geometry?.dispose())
    }
}
