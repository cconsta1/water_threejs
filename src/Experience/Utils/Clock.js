import { sky as config } from '../config.js'

const format = new Intl.DateTimeFormat('en-GB', {
    timeZone: config.timeZone,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
})

// The time in Cyprus, wherever the visitor is.
//
// `?at=18:30` in the address shows the sea at that hour of today, and
// `?at=2026-06-21T18:30` at that hour of another day, both Cyprus time.
export default class Clock
{
    constructor(search = window.location.search)
    {
        this.offset = 0      // milliseconds ahead of the real time
        const at = new URLSearchParams(search).get('at')
        const wanted = at && this.parse(at)
        if(wanted)
            this.offset = wanted - Date.now()
    }

    now()
    {
        return new Date(Date.now() + this.offset)
    }

    parts(date)
    {
        return Object.fromEntries(format.formatToParts(date).map(({ type, value }) => [ type, value ]))
    }

    // 'HH:MM' on the clocks of Cyprus
    label(date = this.now())
    {
        const { hour, minute } = this.parts(date)
        return `${hour}:${minute}`
    }

    parse(text)
    {
        const match = text.match(/^(?:(\d{4})-(\d\d)-(\d\d)[T ])?(\d{1,2}):(\d\d)$/)
        if(!match)
            return null

        const today = this.parts(new Date())
        const [ , year = today.year, month = today.month, day = today.day, hour, minute ] = match
        const wall = Date.UTC(year, month - 1, day, hour, minute)
        // Read as if it were universal time, then taken back by however far
        // the clocks of Cyprus are ahead on that day
        const there = this.parts(new Date(wall))
        const ahead = Date.UTC(there.year, there.month - 1, there.day, there.hour, there.minute) - wall
        return Number.isNaN(wall) ? null : wall - ahead
    }
}
