import * as THREE from 'three'

const camera = new THREE.Camera()
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2))
quad.frustumCulled = false

// Runs one shader over every texel of a render target
export function renderPass(renderer, material, target, layer = 0)
{
    const previousTarget = renderer.getRenderTarget()
    const previousAutoClear = renderer.autoClear

    quad.material = material
    renderer.autoClear = false
    renderer.setRenderTarget(target, layer)
    renderer.render(quad, camera)
    renderer.setRenderTarget(previousTarget)
    renderer.autoClear = previousAutoClear
}
