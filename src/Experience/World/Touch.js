import * as THREE from 'three'
import Experience from '../Experience.js'
import EventEmitter from '../Utils/EventEmitter.js'

const REACH = 48

// A hand in the water. A mouse leaves ripples wherever it moves; a finger
// does while it looks around.
//
// Triggers 'press' and 'stir' with { x, z, speed, pan } for the sound.
export default class Touch extends EventEmitter
{
    constructor()
    {
        super()

        this.experience = new Experience()
        this.camera = this.experience.camera.instance
        this.canvas = this.experience.canvas
        this.time = this.experience.time
        this.wash = this.experience.world.wash

        this.ray = new THREE.Raycaster()
        this.water = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
        this.screen = new THREE.Vector2()
        this.point = new THREE.Vector3()
        this.hands = new Map()
        this.stirred = 0

        this.controller = new AbortController()
        const { signal } = this.controller
        this.canvas.addEventListener('pointerdown', (event) => this.press(event), { signal })
        this.canvas.addEventListener('pointermove', (event) => this.move(event), { signal })
        for(const name of [ 'pointerup', 'pointercancel', 'pointerleave' ])
            window.addEventListener(name, (event) =>
            {
                if(name !== 'pointerup' || event.pointerType !== 'mouse')
                    this.hands.delete(event.pointerId)
            }, { signal })
        this.canvas.addEventListener('pointerleave', (event) => this.hands.delete(event.pointerId), { signal })
    }

    // Where on the water a point of the screen is, or null for the sky
    find(clientX, clientY)
    {
        const { width, height } = this.experience.sizes
        this.screen.set(clientX / width * 2 - 1, 1 - clientY / height * 2)
        this.ray.setFromCamera(this.screen, this.camera)
        // Meet the surface where it stands around the viewer right now
        this.water.constant = -this.experience.world.surf.viewer.height * 0.5
        const hit = this.ray.ray.intersectPlane(this.water, this.point)
        if(!hit || hit.distanceTo(this.camera.position) > REACH)
            return null
        return { x: hit.x, z: hit.z, distance: hit.distanceTo(this.camera.position), pan: this.screen.x }
    }

    press(event)
    {
        const at = this.find(event.clientX, event.clientY)
        if(at)
        {
            this.ring(at, 1)
            this.trigger('press', [ { ...at, speed: 6 } ])
        }
    }

    // Pushed down in the middle, so that a ring runs out from there
    ring({ x, z, distance }, strength)
    {
        const size = 0.34 + distance * 0.018
        this.wash.stroke(x, z, x, z, size, -4.6 * strength, 0.35)
    }

    move(event)
    {
        const at = this.find(event.clientX, event.clientY)
        if(!at)
        {
            this.hands.delete(event.pointerId)
            return
        }

        const hand = this.hands.get(event.pointerId)
        if(hand)
            hand.next = at
        else
            this.hands.set(event.pointerId, { x: at.x, z: at.z, next: at })
    }

    update()
    {
        const delta = Math.max(this.time.delta * 0.001, 0.001)
        this.stirred -= delta

        for(const hand of this.hands.values())
        {
            const { x, z, next } = hand
            const travelled = Math.hypot(next.x - x, next.z - z)
            hand.x = next.x
            hand.z = next.z
            // Standing still makes no waves, and a jump is not a stroke
            if(travelled < 0.004 || travelled > 14)
                continue

            const speed = travelled / delta
            const effort = Math.min(speed / 5, 1)
            const radius = 0.16 + next.distance * 0.011
            this.wash.stroke(x, z, next.x, next.z, radius, -8 * effort * delta, effort * effort * 5 * delta)

            if(speed > 1.5 && this.stirred < 0)
            {
                this.stirred = 0.22
                this.trigger('stir', [ { ...next, speed } ])
            }
        }
    }

    destroy()
    {
        this.controller.abort()
    }
}
