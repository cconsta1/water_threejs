import * as THREE from 'three'
import Experience from '../Experience.js'
import EventEmitter from '../Utils/EventEmitter.js'
import SeaSound from './SeaSound.js'

const STORAGE_KEY = 'cyprus-sea:sound'

// Turns the sea sound on and off, and feeds it the waves every frame.
//
// Browsers only allow audio after a gesture, and nobody likes a page that
// starts making noise by itself, so it waits for the button. A visitor who
// had it on last time gets it back with their first click or key press.
export default class Sound extends EventEmitter
{
    constructor()
    {
        super()

        this.experience = new Experience()
        this.camera = this.experience.camera.instance
        this.surf = this.experience.world.surf
        this.enabled = false
        this.forward = new THREE.Vector3()

        this.surf.on('break', (hit) =>
        {
            if(this.enabled && this.context.state === 'running')
                this.sea.crash(hit)
        })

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

        this.restore()
    }

    remember(value)
    {
        try { localStorage.setItem(STORAGE_KEY, value) }
        catch { /* storage is blocked: the choice just is not kept */ }
    }

    restore()
    {
        let saved = null
        try { saved = localStorage.getItem(STORAGE_KEY) }
        catch { return }
        if(saved !== 'on')
            return

        this.onFirstGesture = (event) =>
        {
            this.forgetGesture()
            // The button and its shortcut do their own toggling
            if(!event.target.closest?.('.sound') && event.key?.toLowerCase() !== 'm')
                this.toggle(true)
        }
        window.addEventListener('pointerup', this.onFirstGesture)
        window.addEventListener('keydown', this.onFirstGesture)
    }

    forgetGesture()
    {
        window.removeEventListener('pointerup', this.onFirstGesture)
        window.removeEventListener('keydown', this.onFirstGesture)
    }

    toggle(enabled = !this.enabled)
    {
        if(enabled === this.enabled)
            return

        if(enabled && !this.context)
        {
            this.context = new AudioContext()
            this.sea = new SeaSound(this.context)
        }

        this.enabled = enabled
        clearTimeout(this.sleep)

        // Without this an iPhone with its ring switch on silent stays mute
        if(navigator.audioSession)
            navigator.audioSession.type = enabled ? 'playback' : 'auto'

        if(enabled)
        {
            this.context.resume()
            this.sea.fade(0.9, 1.8)
        }
        else
        {
            this.sea.fade(0, 0.5)
            this.sleep = setTimeout(() => this.context.suspend(), 900)
        }

        this.remember(enabled ? 'on' : 'off')
        this.trigger('change')
    }

    update()
    {
        if(!this.enabled || this.context.state !== 'running')
            return

        this.camera.getWorldDirection(this.forward)
        this.sea.setListener(this.camera.position, this.forward)
        this.sea.update(this.surf)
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
