import * as THREE from 'three'

import Debug from './Utils/Debug.js'
import Sizes from './Utils/Sizes.js'
import Time from './Utils/Time.js'
import Clock from './Utils/Clock.js'
import Weather from './Utils/Weather.js'
import Stats from './Utils/Stats.js'
import Quality from './Utils/Quality.js'
import Camera from './Camera.js'
import Renderer from './Renderer.js'
import World from './World/World.js'
import Resources from './Utils/Resources.js'
import Sound from './Audio/Sound.js'
import Interface from './Interface.js'

import sources from './sources.js'

let instance = null

export default class Experience
{
    constructor(_canvas)
    {
        // Singleton
        if(instance)
        {
            return instance
        }
        instance = this

        // Options
        this.canvas = _canvas

        // Setup
        this.debug = new Debug()
        this.sizes = new Sizes()
        this.time = new Time()
        this.clock = new Clock()
        this.weather = new Weather(this.clock)
        this.quality = new Quality()
        this.scene = new THREE.Scene()
        this.resources = new Resources(sources(this.quality.settings))
        this.camera = new Camera()
        this.renderer = new Renderer()
        this.world = new World()
        this.stats = new Stats()

        // For poking at the scene from the console
        if(this.debug.active)
            window.experience = this

        // Resize event
        this.sizes.on('resize', () =>
        {
            this.resize()
        })

        // Time tick event
        this.time.on('tick', () =>
        {
            this.update()
        })
    }

    resize()
    {
        this.camera.resize()
        this.renderer.resize()
    }

    // The world waits for its files; these need the world
    onWorldBuilt()
    {
        this.sound = new Sound()
        this.interface = new Interface()
    }

    update()
    {
        // Resizing the canvas clears it, so any change of resolution has to
        // happen before the frame is drawn
        if(this.revealed)
            this.quality.update(this.time.rawDelta)

        this.weather.update(this.time.delta * 0.001)
        this.world.update()
        this.camera.update()
        this.sound?.update()
        this.interface?.update()
        // Half a world would be drawn with half its textures
        if(this.world.built)
        {
            this.world.prepareRender()
            this.renderer.update()
        }
        this.stats.update()

        if(!this.revealed && this.world.sky?.ready)
        {
            this.revealed = true
            this.renderer.settled()
            document.documentElement.classList.add('is-ready')
        }
    }

    destroy()
    {
        this.sizes.off('resize')
        this.time.off('tick')

        this.weather.destroy()
        this.interface?.destroy()
        this.sound?.destroy()
        this.world.destroy()
        this.camera.controls.dispose()
        this.renderer.destroy()

        if(this.debug.active)
            this.debug.ui.destroy()
    }
}
