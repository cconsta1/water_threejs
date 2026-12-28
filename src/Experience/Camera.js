import * as THREE from 'three'
import Experience from './Experience.js'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { camera as cameraConfig } from './config.js'

export default class Camera
{
    constructor()
    {
        this.experience = new Experience()
        this.sizes = this.experience.sizes
        this.scene = this.experience.scene
        this.canvas = this.experience.canvas

        this.heave = 0
        this.lift = 0
        this.stillness = window.matchMedia('(prefers-reduced-motion: reduce)')

        this.setInstance()
        this.setControls()
    }

    // The rocks have to fit an upright phone
    fittingFov()
    {
        const { fov, minHorizontalFov, maxFov } = cameraConfig
        const across = Math.tan(THREE.MathUtils.degToRad(minHorizontalFov / 2))
        const needed = 2 * THREE.MathUtils.radToDeg(Math.atan(across * this.sizes.height / this.sizes.width))
        return THREE.MathUtils.clamp(needed, fov, maxFov)
    }

    setInstance()
    {
        this.instance = new THREE.PerspectiveCamera(
            this.fittingFov(),
            this.sizes.width / this.sizes.height,
            cameraConfig.near,
            cameraConfig.far
        )
        this.instance.position.copy(cameraConfig.position)
        this.scene.add(this.instance)
    }

    setControls()
    {
        this.controls = new OrbitControls(this.instance, this.canvas)

        // Damping is per frame. Much below this and the camera keeps coasting
        // after the mouse stops, which feels like lag.
        this.controls.enableDamping = true
        this.controls.dampingFactor = 0.14
        // A finger also stirs the water, so it turns the view less
        this.controls.rotateSpeed = window.matchMedia('(pointer: coarse)').matches ? 0.42 : 0.6
        this.controls.zoomSpeed = 1.1

        // The sea mesh is centred here; panning away would leave its detail
        this.controls.enablePan = false

        this.controls.minDistance = cameraConfig.minDistance
        this.controls.maxDistance = cameraConfig.maxDistance

        this.controls.minPolarAngle = cameraConfig.minPolarAngle
        this.controls.maxPolarAngle = cameraConfig.maxPolarAngle
        this.controls.target.copy(cameraConfig.target)
        this.controls.update()
    }

    resize()
    {
        this.instance.aspect = this.sizes.width / this.sizes.height
        this.instance.fov = this.fittingFov()
        this.instance.updateProjectionMatrix()
    }

    update()
    {
        // The controls must not see these offsets, or they would accumulate
        this.instance.position.y -= this.heave + this.lift
        this.controls.update()

        const { surf, rocks, built } = this.experience.world
        const ease = 1 - Math.exp(-this.experience.time.delta * 0.006)
        if(!built)
            return

        if(!this.stillness.matches)
        {
            // Up close the viewer floats; from far away they are flying
            const distance = this.controls.getDistance()
            const afloat = 1 - THREE.MathUtils.smoothstep(distance, 40, 70)
            // In a high sea only as much of it as is comfortable to watch
            const calm = Math.min(cameraConfig.steadiness / surf.deviation, 1)
            const target = surf.viewer.height * cameraConfig.heave * afloat * calm
            this.heave += (target - this.heave) * ease
        }

        // Stay above the water, crests included, and climb over the rocks
        // rather than pass through them
        const { x, y, z } = this.instance.position
        const lowest = Math.max(rocks.clearance(x, z), cameraConfig.clearance + Math.max(surf.viewer.height, 0) - this.heave)
        const target = Math.max(lowest - y, 0)
        this.lift = Math.max(this.lift + (target - this.lift) * ease, target * 0.96)
        this.instance.position.y += this.lift
        if(this.lift > 0.001)
            this.instance.lookAt(this.controls.target)
        this.instance.position.y += this.heave
        this.instance.updateMatrixWorld()
    }
}
