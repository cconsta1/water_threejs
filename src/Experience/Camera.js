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

        this.setInstance()
        this.setControls()
    }

    setInstance()
    {
        this.instance = new THREE.PerspectiveCamera(
            cameraConfig.fov,
            this.sizes.width / this.sizes.height,
            cameraConfig.near,
            cameraConfig.far
        )
        this.instance.position.copy(cameraConfig.position)
        this.instance.lookAt(cameraConfig.target)
        this.scene.add(this.instance)
    }

    setControls()
    {
        this.controls = new OrbitControls(this.instance, this.canvas)

        // Damping is applied per frame, not per second. The old 0.05 left
        // the camera coasting for over a second after the mouse stopped,
        // and longer still at low frame rates — it read as input lag.
        this.controls.enableDamping = true
        this.controls.dampingFactor = 0.14
        this.controls.rotateSpeed = 0.75
        this.controls.zoomSpeed = 1.1

        // The sea mesh is centred here; panning away would leave its detail
        this.controls.enablePan = false

        this.controls.minDistance = cameraConfig.minDistance
        this.controls.maxDistance = cameraConfig.maxDistance

        // Stop the camera dipping below the waterline
        this.controls.maxPolarAngle = cameraConfig.maxPolarAngle
        this.controls.target.copy(cameraConfig.target)
    }

    resize()
    {
        this.instance.aspect = this.sizes.width / this.sizes.height
        this.instance.updateProjectionMatrix()
    }

    update()
    {
        this.controls.update()
    }
}
