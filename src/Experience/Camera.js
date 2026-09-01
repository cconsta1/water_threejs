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
        this.controls.enableDamping = true
        this.controls.dampingFactor = 0.05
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
