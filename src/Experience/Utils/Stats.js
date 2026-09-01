import Experience from '../Experience.js'

export default class Stats
{
    constructor()
    {
        this.experience = new Experience()
        this.time = this.experience.time

        this.element = document.querySelector('.fps')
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
