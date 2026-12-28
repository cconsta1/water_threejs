import * as THREE from 'three'
import Experience from '../Experience.js'
import EventEmitter from '../Utils/EventEmitter.js'
import SeaSound, { LOOK_AHEAD } from './SeaSound.js'

const STORAGE_KEY = 'cyprus-sea:sound'

// Turns the sound of the sea on and off, and tells it what the waves are
// about to do.
//
// Browsers only allow audio after a gesture. Touching the water is one, so
// that is what starts it, unless the visitor turned it off last time.
export default class Sound extends EventEmitter
{
    constructor()
    {
        super()

        this.experience = new Experience()
        this.camera = this.experience.camera.instance
        this.world = this.experience.world
        this.surf = this.world.surf
        this.spectrum = this.surf.spectrum
        this.enabled = false
        this.forward = new THREE.Vector3()
        this.ahead = []
        this.lastCrest = -Infinity

        this.surf.on('break', (hit) => this.playing && this.sea.crash(hit))
        this.world.touch.on('press', (at) => this.playing && this.sea.splash(at))
        this.world.touch.on('stir', (at) => this.playing && this.sea.splash(at))

        this.onVisibility = () =>
        {
            if(!this.context)
                return
            if(document.hidden)
                this.context.suspend()
            else if(this.enabled)
                this.context.resume()
        }
        document.addEventListener('visibilitychange', this.onVisibility)

        // iOS stops audio for calls and other apps, and only a touch may
        // start it again
        this.onTouch = () =>
        {
            if(this.enabled && this.context.state !== 'running')
                this.context.resume()
        }
        window.addEventListener('pointerup', this.onTouch)

        this.awaitGesture()
    }

    get playing()
    {
        return this.enabled && this.sea && this.context.state === 'running'
    }

    remember(value)
    {
        try { localStorage.setItem(STORAGE_KEY, value) }
        catch { /* storage is blocked: the choice just is not kept */ }
    }

    awaitGesture()
    {
        try
        {
            if(localStorage.getItem(STORAGE_KEY) === 'off')
                return
        }
        catch { /* no memory of it: start as usual */ }

        this.onFirstGesture = (event) =>
        {
            // Only the water itself. The button does its own toggling.
            if(event.target !== this.experience.canvas)
                return
            this.forgetGesture()
            this.toggle(true)
        }
        window.addEventListener('pointerup', this.onFirstGesture)
    }

    forgetGesture()
    {
        window.removeEventListener('pointerup', this.onFirstGesture)
    }

    async decode(name)
    {
        const path = `sound/${name}.mp3`
        const response = await fetch(path)
        if(!response.ok)
            throw new Error(`${path}: ${response.status}`)
        const bytes = await response.arrayBuffer()
        // Older Safari only has the callback version
        return new Promise((resolve, reject) => this.context.decodeAudioData(bytes, resolve, reject))
    }

    // The recordings are only fetched once someone wants to hear them
    async load()
    {
        const [ bed, foam, waves ] = await Promise.all(
            [ 'night-sea', 'foam', 'waves' ].map((name) => this.decode(name)))
        if(this.context.state === 'closed')
            return

        this.sea = new SeaSound(this.context, { bed, foam, waves })
        if(this.enabled)
            this.sea.fade(1, 3.5)
    }

    toggle(enabled = !this.enabled)
    {
        if(enabled === this.enabled)
            return

        this.forgetGesture()
        this.enabled = enabled
        clearTimeout(this.sleep)

        // Without this an iPhone with its ring switch on silent stays mute
        if(navigator.audioSession)
            navigator.audioSession.type = enabled ? 'playback' : 'auto'

        this.context ??= new AudioContext()
        if(enabled)
        {
            this.context.resume()
            this.sea?.fade(1, 2)
            this.loading ??= this.load().catch((error) =>
            {
                console.warn('Could not load the sound of the sea', error)
                this.loading = null
                this.enabled = false
                this.trigger('change')
            })
        }
        else
        {
            this.sea?.fade(0, 0.6)
            this.sleep = setTimeout(() => this.context.suspend(), 1000)
        }

        this.remember(enabled ? 'on' : 'off')
        this.trigger('change')
    }

    // Only fetched once it rains, and only tried once
    loadRain()
    {
        this.raining ??= this.decode('rain')
            .then((recording) => this.sea.addRain(recording))
            .catch((error) => console.warn('Could not load the rain', error))
    }

    // Lightning `distance` metres away. Its recording is only fetched when
    // there is a storm; the sound is a few seconds behind the light, and
    // that is usually long enough.
    async thunder(bearing, distance)
    {
        if(!this.playing)
            return
        const seen = this.context.currentTime
        try
        {
            this.rumble ??= this.decode('thunder')
            const recording = await this.rumble
            if(this.playing)
                this.sea.thunder(recording, seen, bearing, distance)
        }
        catch(error)
        {
            this.rumble = null
            console.warn('Could not load the thunder', error)
        }
    }

    update()
    {
        if(!this.playing)
        {
            this.ahead.length = 0
            return
        }

        this.camera.getWorldDirection(this.forward)
        this.sea.setListener(this.camera.position, this.forward)
        const { rain } = this.experience.weather.now
        if(rain > 0.01)
            this.loadRain()
        this.sea.update(this.surf.viewer.height / this.surf.deviation, this.experience.time.delta * 0.001, rain)
        this.watchForCrests()
    }

    // Reads the sea where the viewer floats, a few seconds from now. When it
    // stops rising there, a crest is on its way.
    watchForCrests()
    {
        const seconds = this.world.waveField.seconds
        const height = this.spectrum.predict(this.surf.viewer, seconds + LOOK_AHEAD) / this.surf.deviation
        this.ahead.push({ seconds, height })
        if(this.ahead.length > 3)
            this.ahead.shift()
        if(this.ahead.length < 3)
            return

        const [ before, top, after ] = this.ahead
        const crested = top.height >= before.height && top.height > after.height
        if(!crested || top.height < 0.45 || seconds - this.lastCrest < 3)
            return

        this.lastCrest = seconds
        this.sea.crest(top.height, LOOK_AHEAD - (seconds - top.seconds))
    }

    destroy()
    {
        clearTimeout(this.sleep)
        this.forgetGesture()
        document.removeEventListener('visibilitychange', this.onVisibility)
        window.removeEventListener('pointerup', this.onTouch)
        this.context?.close()
    }
}
