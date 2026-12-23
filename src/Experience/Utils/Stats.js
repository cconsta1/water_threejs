import Experience from '../Experience.js'

// Frame rate counter, only shown with #debug
export default class Stats
{
    constructor()
    {
        this.experience = new Experience()
        if(!this.experience.debug.active)
            return

        this.element = document.createElement('div')
        this.element.className = 'fps'
        document.body.append(this.element)

        this.frames = 0
        this.lastSample = performance.now()
    }

    update()
    {
        if(!this.element)
            return

        this.frames++

        const now = performance.now()
        if(now - this.lastSample >= 1000)
        {
            this.element.textContent = `${this.frames} fps`
            this.frames = 0
            this.lastSample = now
        }
    }
}
