import Experience from '../Experience.js'
import Textures from './Textures.js'
import Sky from './Sky.js'
import Environment from './Environment.js'
import Ocean from './Ocean.js'

export default class World
{
    constructor()
    {
        this.experience = new Experience()
        this.scene = this.experience.scene
        this.resources = this.experience.resources

        // Wait for resources
        this.resources.on('ready', () =>
        {
            // Order matters: the bakes feed the sky, the sky is captured
            // into the environment map, and the sea samples all three.
            this.textures = new Textures()
            this.sky = new Sky()
            this.environment = new Environment()
            this.ocean = new Ocean()
        })
    }

    update()
    {
        if(!this.ocean)
            return

        this.sky.update()
        this.environment.update()
        this.ocean.update()
    }

    destroy()
    {
        this.ocean?.destroy()
        this.environment?.destroy()
        this.sky?.destroy()
        this.textures?.destroy()
    }
}
