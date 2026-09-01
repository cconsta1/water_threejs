import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import gradeVertexShader from '../Shaders/grade/vertex.glsl'
import gradeFragmentShader from '../Shaders/grade/fragment.glsl'
import { grade as gradeConfig } from '../config.js'

// Final colour grade. Kept as its own pass so the look can be tuned
// without touching the ocean shader.
export default class GradePass extends ShaderPass
{
    constructor()
    {
        super({
            uniforms:
            {
                tDiffuse: { value: null },
                tDepth: { value: null },
                uSaturation: { value: gradeConfig.saturation },
                uContrast: { value: gradeConfig.contrast },
                uSkyTint: { value: gradeConfig.skyTint },
                uSkyTintStrength: { value: gradeConfig.skyTintStrength },
                uVignette: { value: gradeConfig.vignette }
            },
            vertexShader: gradeVertexShader,
            fragmentShader: gradeFragmentShader
        })

        this.parameters = { ...gradeConfig }
    }

    setDebug(debug)
    {
        if(!debug.active)
            return

        const folder = debug.ui.addFolder('grade')

        const bindUniform = (key, uniform, min, max, step) =>
        {
            folder
                .add(this.parameters, key)
                .min(min).max(max).step(step)
                .onChange((value) => { this.uniforms[uniform].value = value })
        }

        bindUniform('saturation', 'uSaturation', 0, 3, 0.01)
        bindUniform('contrast', 'uContrast', 0.5, 2, 0.01)
        bindUniform('skyTintStrength', 'uSkyTintStrength', 0, 1, 0.01)
        bindUniform('vignette', 'uVignette', 0, 1.5, 0.01)

        folder
            .addColor(this.parameters, 'skyTint')
            .onChange((value) => { this.uniforms.uSkyTint.value.set(value) })
    }
}
