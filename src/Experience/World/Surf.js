import Experience from '../Experience.js'
import EventEmitter from '../Utils/EventEmitter.js'

// Watches the waves at the places that matter: where the viewer floats and
// where the swell runs into the rock. Everything that has to happen in
// time with the sea (camera, spray, sound) listens here, so they agree.
//
// Triggers 'break' with { point, energy } when a crest hits the rock.
export default class Surf extends EventEmitter
{
    constructor(spectrum, breakPoints)
    {
        super()

        this.spectrum = spectrum
        this.deviation = spectrum.deviation

        this.viewer = spectrum.place(0, 0, { height: 0, speed: 0 })
        this.points = breakPoints.map((point) =>
            spectrum.place(point.x, point.z, { ...point, height: 0, speed: 0, risen: true, rest: 0 }))
    }

    update(seconds, x, z)
    {
        this.spectrum.advance(seconds)
        this.spectrum.read(this.spectrum.place(x, z, this.viewer))

        for(const point of this.points)
        {
            this.spectrum.read(point)

            const level = point.height / this.deviation
            if(level < -0.1)
                point.risen = false

            if(!point.risen && level > 0.55 && seconds > point.rest)
            {
                point.risen = true
                point.rest = seconds + 1.2

                // A fast rise is a steep crest, and that is what slams
                const energy = Math.min(Math.max(point.speed / (this.deviation * 1.35), 0), 1.6) * point.exposure
                if(energy > 0.2)
                    this.trigger('break', [ { point, energy } ])
            }
        }
    }
}
