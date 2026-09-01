import * as THREE from 'three'
import { Sky as SkyMesh } from 'three/examples/jsm/objects/Sky.js'
import Experience from '../Experience.js'
import { sky as skyConfig, colors } from '../config.js'

export default class Sky
{
    constructor()
    {
        this.experience = new Experience()
        this.scene = this.experience.scene
        this.debug = this.experience.debug

        this.parameters = { ...skyConfig }

        // Shared by the ocean shader and the environment map
        this.sunDirection = new THREE.Vector3()

        this.setMesh()
        this.updateSun()
        this.setDebug()
    }

    setMesh()
    {
        this.mesh = new SkyMesh()
        this.mesh.scale.setScalar(this.parameters.scale)
        this.scene.add(this.mesh)

        this.setAtmosphere()
        this.setTint()
    }

    setAtmosphere()
    {
        const uniforms = this.mesh.material.uniforms
        uniforms['turbidity'].value = this.parameters.turbidity
        uniforms['rayleigh'].value = this.parameters.rayleigh
        uniforms['mieCoefficient'].value = this.parameters.mieCoefficient
        uniforms['mieDirectionalG'].value = this.parameters.mieDirectionalG
    }

    // The Preetham model renders a pale, low-saturation dome. Patching the
    // tint in here — rather than in a post pass — means the environment map
    // picks it up too, so the sky the water reflects matches the sky above it.
    setTint()
    {
        const material = this.mesh.material

        material.uniforms.uTint = { value: colors.skyTint }
        material.uniforms.uTintStrength = { value: this.parameters.tintStrength }

        material.onBeforeCompile = (shader) =>
        {
            shader.uniforms.uTint = material.uniforms.uTint
            shader.uniforms.uTintStrength = material.uniforms.uTintStrength

            shader.fragmentShader = shader.fragmentShader.replace(
                'void main() {',
                `uniform vec3 uTint;
                 uniform float uTintStrength;
                 void main() {`
            )

            // Recolour the final radiance, keeping the model's own gradient
            shader.fragmentShader = shader.fragmentShader.replace(
                'gl_FragColor = vec4( retColor, 1.0 );',
                `float skyLuma = dot(retColor, vec3(0.2126, 0.7152, 0.0722));

                 // Height above the horizon, 0 at the rim and 1 overhead
                 float up = clamp(normalize(vWorldPosition - cameraPosition).y, 0.0, 1.0);

                 // Deepen and saturate with altitude; keep the rim bright and hazy.
                 // The model's own luma is far too high for a clear-day sky, so
                 // it is compressed rather than used as a straight multiplier.
                 float shade = mix(0.92, 0.42, pow(up, 0.30));
                 vec3 zenith = uTint * uTint * 1.15;
                 vec3 rim = mix(uTint, vec3(1.0), 0.22);
                 vec3 tinted = mix(rim, zenith, pow(up, 0.28)) * pow(skyLuma, 0.72) * shade;

                 gl_FragColor = vec4(mix(retColor, tinted, uTintStrength), 1.0);`
            )
        }

        material.needsUpdate = true
    }

    updateSun()
    {
        const phi = THREE.MathUtils.degToRad(90 - this.parameters.elevation)
        const theta = THREE.MathUtils.degToRad(this.parameters.azimuth)

        this.sunDirection.setFromSphericalCoords(1, phi, theta)
        this.mesh.material.uniforms['sunPosition'].value.copy(this.sunDirection)

        // Let anything listening (ocean, environment) react to the new sun
        this.trigger?.()
    }

    // Assigned by World so the sky can request an environment map refresh
    onSunChange(callback)
    {
        this.trigger = callback
    }

    setDebug()
    {
        if(!this.debug.active)
            return

        this.debugFolder = this.debug.ui.addFolder('sky')

        const refreshAtmosphere = () =>
        {
            this.setAtmosphere()
            this.trigger?.()
        }

        this.debugFolder
            .add(this.parameters, 'elevation')
            .min(0).max(90).step(0.1)
            .onChange(() => { this.updateSun() })

        this.debugFolder
            .add(this.parameters, 'azimuth')
            .min(-180).max(180).step(0.1)
            .onChange(() => { this.updateSun() })

        this.debugFolder
            .add(this.parameters, 'turbidity')
            .min(0).max(20).step(0.1)
            .onChange(refreshAtmosphere)

        this.debugFolder
            .add(this.parameters, 'rayleigh')
            .min(0).max(4).step(0.01)
            .onChange(refreshAtmosphere)

        this.debugFolder
            .add(this.parameters, 'mieCoefficient')
            .min(0).max(0.1).step(0.001)
            .onChange(refreshAtmosphere)

        this.debugFolder
            .add(this.parameters, 'mieDirectionalG')
            .min(0).max(1).step(0.001)
            .onChange(refreshAtmosphere)

        this.debugFolder
            .add(this.parameters, 'tintStrength')
            .min(0).max(1).step(0.01)
            .onChange((value) =>
            {
                this.mesh.material.uniforms.uTintStrength.value = value
                this.trigger?.()
            })

        this.debugFolder
            .addColor(colors, 'skyTint')
            .onChange(() => { this.trigger?.() })
    }
}
