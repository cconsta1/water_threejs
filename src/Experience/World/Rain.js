import * as THREE from 'three'
import Experience from '../Experience.js'
import rainVertexShader from '../Shaders/rain/vertex.glsl'
import rainFragmentShader from '../Shaders/rain/fragment.glsl'
import impactVertexShader from '../Shaders/rain/impactVertex.glsl'
import impactFragmentShader from '../Shaders/rain/impactFragment.glsl'

const FALL = 8.5

// Rain around the viewer: the drops in the air, and the small crowns they
// throw up from the sea and off the tops of the rocks. The rings on the
// water are in the ocean shader, the grey it draws over the distance there
// and in the rocks.
//
// The same box of drops goes along with the viewer, and a drop that leaves
// it on one side comes back in on the other.
export default class Rain
{
    constructor()
    {
        this.experience = new Experience()
        this.weather = this.experience.weather
        this.world = this.experience.world
        this.travel = new THREE.Vector3()
        this.velocity = new THREE.Vector3()

        this.uniforms = {
            ...this.world.sky.lightUniforms,
            uTravel: { value: this.travel },
            uVelocity: { value: this.velocity },
            uRain: this.world.sky.weatherUniforms.uRain,
            uTime: { value: 0 },
            uPixelsPerMetre: { value: 1 }
        }
        this.setDrops()
        this.setImpacts()
    }

    addMesh(name, attribute, uniforms, vertexShader, fragmentShader)
    {
        const geometry = new THREE.InstancedBufferGeometry()
        geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([ -1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0 ]), 3))
        geometry.setIndex([ 0, 1, 2, 0, 2, 3 ])
        geometry.setAttribute(name, new THREE.InstancedBufferAttribute(attribute, 4))
        geometry.instanceCount = attribute.length / 4

        const material = new THREE.ShaderMaterial({
            vertexShader,
            fragmentShader,
            uniforms,
            transparent: true,
            premultipliedAlpha: true,
            depthWrite: false,
            side: THREE.DoubleSide
        })
        const mesh = new THREE.Mesh(geometry, material)
        mesh.frustumCulled = false
        mesh.renderOrder = 20
        mesh.visible = false
        this.experience.scene.add(mesh)
        return mesh
    }

    setDrops()
    {
        const count = this.experience.quality.settings.spray * 22
        const seeds = Float32Array.from({ length: count * 4 }, Math.random)
        this.drops = this.addMesh('seed', seeds, this.uniforms, rainVertexShader, rainFragmentShader)
    }

    setImpacts()
    {
        const { spray } = this.experience.quality.settings
        const onRock = this.findLedges(spray * 3)
        const onSea = spray * 5
        const places = new Float32Array((onSea + onRock.length) * 4)
        for(let i = 0; i < onSea; i++)
            places.set([ Math.random(), 0, Math.random(), 0 ], i * 4)
        onRock.forEach(({ x, y, z }, i) => places.set([ x, y, z, 1 ], (onSea + i) * 4))

        const { rocks, waveField } = this.world
        this.impacts = this.addMesh('place', places, {
            ...this.uniforms,
            ...waveField.uniforms,
            ...rocks.uniforms
        }, impactVertexShader, impactFragmentShader)
    }

    // Spots on the rocks that lie open to the sky
    findLedges(count)
    {
        const found = []
        this.world.rocks.group.traverse((child) =>
        {
            // The light copy is only there for the reflection
            if(!child.isMesh || !child.layers.isEnabled(0))
                return
            child.updateWorldMatrix(true, false)
            const { position, normal } = child.geometry.attributes
            const point = new THREE.Vector3()
            const facing = new THREE.Vector3()
            for(let i = 0; i < position.count; i++)
            {
                facing.fromBufferAttribute(normal, i).transformDirection(child.matrixWorld)
                if(facing.y < 0.35)
                    continue
                point.fromBufferAttribute(position, i).applyMatrix4(child.matrixWorld)
                if(point.y > 0.5)
                    found.push(point.clone())
            }
        })
        return Array.from({ length: found.length ? count : 0 }, () => found[Math.floor(Math.random() * found.length)])
    }

    update()
    {
        const { rain, wind } = this.weather.now
        this.drops.visible = this.impacts.visible = rain > 0.01
        if(rain <= 0.01)
            return

        const { sizes, renderer, camera, time } = this.experience
        this.velocity.set(wind[0] * 0.5, -FALL, wind[1] * 0.5)
        this.travel.addScaledVector(this.velocity, time.delta * 0.001)
        this.uniforms.uTime.value = this.world.waveField.seconds
        this.uniforms.uPixelsPerMetre.value = sizes.height * renderer.instance.getPixelRatio()
            * 0.5 * camera.instance.projectionMatrix.elements[5]
    }

    destroy()
    {
        for(const mesh of [ this.drops, this.impacts ])
        {
            mesh.geometry.dispose()
            mesh.material.dispose()
        }
    }
}
