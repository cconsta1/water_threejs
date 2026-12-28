import { colors, sky, waves } from '../config.js'

const HOUR = 3600000
const REFRESH = 15 * 60000
const PATIENCE = 2500

const clamp = (value, low = 0, high = 1) => Math.min(Math.max(value, low), high)
const smooth = (value, low, high) =>
{
    const t = clamp((value - low) / (high - low))
    return t * t * (3 - 2 * t)
}

const AIR = 'temperature_2m,cloud_cover_low,cloud_cover_mid,cloud_cover_high,precipitation,weather_code,visibility,wind_speed_10m,wind_direction_10m'
const SEA = 'wave_height,swell_wave_height,swell_wave_direction,swell_wave_period'

// To see other weather than today's: `?weather=storm`
const samples = {
    clear:    { temperature_2m: 27, cloud_cover_low: 0, cloud_cover_mid: 0, cloud_cover_high: 5, precipitation: 0, weather_code: 0, visibility: 40000, wind_speed_10m: 2.5, wind_direction_10m: 240, swell_wave_height: 0.3, swell_wave_direction: 230, swell_wave_period: 5 },
    overcast: { temperature_2m: 17, cloud_cover_low: 95, cloud_cover_mid: 80, cloud_cover_high: 60, precipitation: 0, weather_code: 3, visibility: 18000, wind_speed_10m: 5, wind_direction_10m: 220, swell_wave_height: 0.8, swell_wave_direction: 225, swell_wave_period: 6 },
    rain:     { temperature_2m: 15, cloud_cover_low: 100, cloud_cover_mid: 100, cloud_cover_high: 90, precipitation: 2.5, weather_code: 63, visibility: 6000, wind_speed_10m: 6, wind_direction_10m: 230, swell_wave_height: 1, swell_wave_direction: 230, swell_wave_period: 6.5 },
    storm:    { temperature_2m: 14, cloud_cover_low: 100, cloud_cover_mid: 100, cloud_cover_high: 100, precipitation: 6, weather_code: 95, visibility: 3500, wind_speed_10m: 12, wind_direction_10m: 250, swell_wave_height: 2.6, swell_wave_direction: 235, swell_wave_period: 7.5 }
}

function describe(code)
{
    if(code >= 95) return 'thunderstorm'
    if(code >= 85) return 'snow showers'
    if(code >= 80) return 'showers'
    if(code >= 71 && code <= 77) return 'snow'
    if(code >= 61) return 'rain'
    if(code >= 51) return 'drizzle'
    if(code >= 45) return 'fog'
    return [ 'clear', 'mostly clear', 'partly cloudy', 'overcast' ][code] ?? ''
}

// The weather over Petra tou Romiou, from Open-Meteo, for the hour the scene
// shows. It turns readings into the few numbers the sky, the sea and the rain
// are drawn from. If there is no answer, the scene keeps its usual fair day.
export default class Weather
{
    constructor(clock)
    {
        this.clock = clock
        this.now = { overcast: 0, dark: 0, rain: 0, thunder: 0, coverage: sky.cloudCoverage, visibility: 60000, wind: [ -3.2, -1.1 ] }
        this.goal = { ...this.now }
        this.label = ''
        this.ready = this.begin()
    }

    async begin()
    {
        this.controller = new AbortController()
        const load = this.load()
        // The page does not wait for a slow answer. The sky takes it when it
        // comes; the sea keeps the waves it started with.
        await Promise.race([ load, new Promise((resolve) => setTimeout(resolve, PATIENCE)) ])
        this.seaSet = true
        Object.assign(this.now, this.goal)
        this.timer = setInterval(() => this.load(), REFRESH)
    }

    async load()
    {
        try
        {
            this.take(await this.read())
        }
        catch(error)
        {
            if(error.name !== 'AbortError')
                console.warn('Could not read the weather', error)
        }
    }

    async read()
    {
        const sample = samples[new URLSearchParams(window.location.search).get('weather')]
        if(sample)
            return sample

        const place = `latitude=${sky.latitude}&longitude=${sky.longitude}&timezone=GMT`
        const live = Math.abs(this.clock.offset) < HOUR / 2
        const hour = new Date(Math.round(this.clock.now() / HOUR) * HOUR).toISOString().slice(0, 16)
        const when = (fields) => live ? `current=${fields}` : `hourly=${fields}&start_hour=${hour}&end_hour=${hour}`
        const get = async (url) =>
        {
            const response = await fetch(url, { signal: this.controller.signal })
            if(!response.ok)
                throw new Error(`${response.status}`)
            const body = await response.json()
            return live ? body.current : Object.fromEntries(Object.entries(body.hourly).map(([ key, values ]) => [ key, values[0] ]))
        }

        // Half an answer will do: the sea service covers fewer days
        const [ air, sea ] = await Promise.all([
            get(`https://api.open-meteo.com/v1/forecast?${place}&wind_speed_unit=ms&${when(AIR)}`),
            get(`https://marine-api.open-meteo.com/v1/marine?${place}&${when(SEA)}`).catch(() => ({}))
        ])
        return { ...air, ...sea }
    }

    take(reading)
    {
        if(reading.cloud_cover_low == null)
            return

        const low = reading.cloud_cover_low / 100
        const mid = reading.cloud_cover_mid / 100
        const high = reading.cloud_cover_high / 100
        const code = reading.weather_code ?? 0
        // High cloud only veils the sun
        const closed = 1 - (1 - low) * (1 - mid * 0.85) * (1 - high * 0.25)
        const raining = reading.precipitation > 0 || code >= 51
        const thunder = code >= 95 ? 1 : 0

        Object.assign(this.goal, {
            overcast: Math.max(smooth(closed, 0.62, 0.95), raining ? 0.85 : 0),
            dark: clamp(reading.precipitation / 8 + thunder * 0.65),
            rain: raining ? clamp(0.25 + reading.precipitation / 6) : 0,
            thunder,
            coverage: 0.04 + 0.52 * Math.max(low, mid * 0.7),
            visibility: clamp(reading.visibility ?? 30000, 800, 60000)
        })
        this.setWind(reading)
        if(!this.seaSet)
            this.setSea(reading)

        this.label = [ `${Math.round(reading.temperature_2m)}°`, describe(code) ].filter(Boolean).join(', ')
    }

    // Readings say where wind and waves come from; the scene, where they go
    setWind({ wind_speed_10m: speed = 0, wind_direction_10m: from = 0 })
    {
        const towards = (from + 180 - sky.viewBearing) * Math.PI / 180
        this.goal.wind = [ Math.sin(towards) * speed, -Math.cos(towards) * speed ]
    }

    // The readings are for open water. Here, close in, the sea is lower, and
    // the model of the rocks does not go down far enough for a full storm.
    setSea(reading)
    {
        const rough = smooth(Math.max(reading.wind_speed_10m ?? 0, (reading.swell_wave_height ?? 0) * 4), 5, 11)
        // Whitecaps form sooner, and stirred up sand and air cloud the water
        waves.foamThreshold = waves.foamThreshold.map((value, i) => i < 2 ? value + rough * 0.10 : value)
        waves.foamLife += rough * 2
        colors.absorption.multiplyScalar(1 + rough * 1.6)
        colors.deep.lerp(colors.deep.clone().setRGB(0.0110, 0.0230, 0.0250), rough * 0.8)

        waves.windSpeed = clamp(reading.wind_speed_10m ?? waves.windSpeed, 1.5, 8.5)
        waves.windHeading = ((reading.wind_direction_10m ?? waves.windHeading - 180) + 180) % 360
        if(reading.swell_wave_height == null)
            return
        waves.swellHeight = Math.min(reading.swell_wave_height, 0.55 + reading.swell_wave_height * 0.34)
        waves.swellPeriod = clamp(reading.swell_wave_period, 3.5, 10)
        waves.swellHeading = (reading.swell_wave_direction + 180) % 360
    }

    // Weather that changes while someone watches does it slowly
    update(delta)
    {
        const ease = 1 - Math.exp(-delta / 20)
        const { now, goal } = this
        for(const key of [ 'overcast', 'dark', 'rain', 'thunder', 'coverage', 'visibility' ])
            now[key] += (goal[key] - now[key]) * ease
        now.wind = now.wind.map((value, i) => value + (goal.wind[i] - value) * ease)
    }

    destroy()
    {
        clearInterval(this.timer)
        this.controller?.abort()
    }
}
