import Experience from './Experience.js'

const IDLE_AFTER = 5000

// All there is between the visitor and the sea: the time it is in Cyprus,
// and a switch for the sound. Both fade away when nobody is using them.
export default class Interface
{
    constructor()
    {
        this.experience = new Experience()
        this.sound = this.experience.sound
        this.clock = this.experience.clock
        this.controller = new AbortController()

        this.element = document.querySelector('.controls')
        this.time = document.querySelector('.time')
        this.weather = document.querySelector('.weather')
        this.soundButton = document.querySelector('.sound')
        this.soundState = this.soundButton.querySelector('span')

        this.element.hidden = false
        this.setSound()
        this.setIdle()
        this.update()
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
            this.soundState.textContent = this.sound.enabled ? 'on' : 'off'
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

    setIdle()
    {
        const wake = () =>
        {
            this.element.classList.remove('is-idle')
            clearTimeout(this.timer)
            this.timer = setTimeout(() =>
            {
                if(!this.element.querySelector(':hover, :focus-visible'))
                    this.element.classList.add('is-idle')
            }, IDLE_AFTER)
        }
        for(const name of [ 'pointermove', 'pointerdown', 'keydown', 'focusin' ])
            this.listen(window, name, wake)
        wake()
    }

    update()
    {
        const { label: weather } = this.experience.weather
        if(weather !== this.shownWeather)
        {
            this.shownWeather = weather
            this.weather.textContent = weather && `, ${weather}`
        }

        // Formatting a date is slow, and the minute rarely changes
        const minute = Math.floor(this.clock.now() / 60000)
        if(minute === this.minute)
            return
        this.minute = minute
        const label = this.clock.label()
        this.time.textContent = label
        this.time.setAttribute('datetime', label)
    }

    destroy()
    {
        clearTimeout(this.timer)
        this.controller.abort()
    }
}
