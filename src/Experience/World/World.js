import Experience from '../Experience.js'
import Sky from './Sky.js'
import Environment from './Environment.js'
import Ocean from './Ocean.js'
import Islands from './Islands.js'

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
            // Order matters: the storm dome is captured into the environment
            // map, which the ocean then samples for its reflections.
            this.sky = new Sky()
            this.environment = new Environment()
            this.ocean = new Ocean()
            this.islands = new Islands()

            // Moving the sun invalidates the captured sky
            this.sky.onSunChange(() =>
            {
                this.environment.refresh()
            })
        })
    }

    update()
    {
        if(this.sky)
            this.sky.update()

        if(this.ocean)
            this.ocean.update()

        if(this.islands)
            this.islands.update()
    }
}
