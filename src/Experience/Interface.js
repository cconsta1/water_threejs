import Experience from './Experience.js'
import { sky as skyConfig } from './config.js'

const IDLE_AFTER = 4000

// The sound button and the time of day. Both step back when the visitor is
// just watching, and return with any movement or key.
export default class Interface
{
    constructor()
    {
        this.experience = new Experience()
        this.sound = this.experience.sound
        this.sky = this.experience.world.sky
        this.controller = new AbortController()

        this.element = document.querySelector('.scene-controls')
        this.soundButton = document.querySelector('.sound')
        this.slider = document.querySelector('.hour input')
        this.readout = document.querySelector('.hour output')

        this.setSound()
        this.setHour()
        this.setIdle()
        this.element.hidden = false
    }

    listen(target, name, callback)
    {
        target.addEventListener(name, callback, { signal: this.controller.signal })
    }

    setSound()
    {
        const show = () =>
        {
            this.soundButton.setAttribute('aria-pressed', this.sound.enabled)
            this.soundButton.classList.toggle('is-on', this.sound.enabled)
        }
        this.listen(this.soundButton, 'click', () => this.sound.toggle())
        this.listen(window, 'keydown', (event) =>
        {
            if(event.key.toLowerCase() === 'm' && !event.metaKey && !event.ctrlKey && !event.altKey && !event.repeat)
                this.sound.toggle()
        })
        this.sound.on('change', show)
        show()
    }

    setHour()
    {
        const show = () =>
        {
            const minutes = Math.round(this.slider.value * 60)
            const text = `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`
            this.readout.textContent = text
            this.slider.setAttribute('aria-valuetext', text)
        }

        this.slider.min = skyConfig.minHour
        this.slider.max = skyConfig.maxHour
        this.slider.value = this.sky.hour
        this.listen(this.slider, 'input', () =>
        {
            this.sky.setHour(Number(this.slider.value))
            show()
        })
        show()
    }

    setIdle()
    {
        const wake = () =>
        {
            this.element.classList.remove('is-idle')
            clearTimeout(this.timer)
            this.timer = setTimeout(() =>
            {
                if(!this.element.matches(':hover, :focus-within'))
                    this.element.classList.add('is-idle')
            }, IDLE_AFTER)
        }
        for(const name of [ 'pointermove', 'pointerdown', 'keydown', 'focusin' ])
            this.listen(window, name, wake)

        // Stay put until the visitor has found their way in
        this.listen(window, 'pointerdown', wake)
    }

    destroy()
    {
        clearTimeout(this.timer)
        this.controller.abort()
    }
}
