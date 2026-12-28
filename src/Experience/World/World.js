import Experience from '../Experience.js'
import Textures from './Textures.js'
import WaveField from './WaveField.js'
import Rocks from './Rocks.js'
import Wash from './Wash.js'
import Sky from './Sky.js'
import Ocean from './Ocean.js'
import Surf from './Surf.js'
import Splash from './Splash.js'
import Touch from './Touch.js'
import Rain from './Rain.js'

export default class World
{
    constructor()
    {
        this.experience = new Experience()
        this.resources = this.experience.resources

        this.resources.on('ready', async () =>
        {
            // The waves are made for the wind that is blowing
            await this.experience.weather.ready
            if(this.destroyed)
                return
            // Each of these is built from the ones before it
            this.textures = new Textures()
            this.waveField = new WaveField()
            this.rocks = new Rocks()
            this.wash = new Wash()
            this.sky = new Sky()
            this.rocks.setModel()
            this.ocean = new Ocean()
            this.surf = new Surf(this.waveField.spectrum, this.rocks.breakPoints)
            this.splash = new Splash()
            this.touch = new Touch()
            this.rain = new Rain()

            await this.experience.renderer.prepare().catch(() => {})
            if(this.destroyed)
                return
            this.built = true
            this.experience.onWorldBuilt()
        })
    }

    // Moves the sea and sky on, before the camera reacts to them
    update()
    {
        if(!this.built)
            return

        const { x, z } = this.experience.camera.instance.position
        this.waveField.update()
        this.sky.update()
        this.surf.update(this.waveField.seconds, x, z)
        this.touch.update()
        this.wash.update()
        this.ocean.update()
        this.splash.update()
        this.rain.update()
    }

    // Views that depend on where the camera ended up this frame
    prepareRender()
    {
        this.rocks.prepareRender()
    }

    destroy()
    {
        this.destroyed = true
        if(!this.built)
            return

        for(const part of [ this.rain, this.touch, this.splash, this.ocean, this.sky, this.wash, this.rocks, this.waveField, this.textures ])
            part.destroy()
    }
}
