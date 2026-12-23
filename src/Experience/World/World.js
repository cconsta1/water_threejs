import Experience from '../Experience.js'
import Textures from './Textures.js'
import WaveField from './WaveField.js'
import Sky from './Sky.js'
import Rocks from './Rocks.js'
import Ocean from './Ocean.js'
import Surf from './Surf.js'
import Spray from './Spray.js'

export default class World
{
    constructor()
    {
        this.experience = new Experience()
        this.resources = this.experience.resources

        this.resources.on('ready', () =>
        {
            // Each of these is built from the ones before it
            this.textures = new Textures()
            this.waveField = new WaveField()
            this.sky = new Sky()
            this.rocks = new Rocks()
            this.ocean = new Ocean()
            this.surf = new Surf(this.waveField.spectrum, this.rocks.breakPoints)
            this.spray = new Spray()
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
        this.rocks.update()
        this.ocean.update()
        this.spray.update()
    }

    // Views that depend on where the camera ended up this frame
    prepareRender()
    {
        if(this.built)
            this.rocks.renderMirror()
    }

    destroy()
    {
        if(!this.built)
            return

        for(const part of [ this.spray, this.ocean, this.rocks, this.sky, this.waveField, this.textures ])
            part.destroy()
    }
}
