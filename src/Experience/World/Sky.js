import * as THREE from 'three'
import Experience from '../Experience.js'
import { renderPass } from '../Utils/FullscreenPass.js'
import { sunDirection, moonDirection, celestialMatrix, transmittance, mood } from './atmosphere.js'
import skyVertexShader from '../Shaders/sky/vertex.glsl'
import skyFragmentShader from '../Shaders/sky/fragment.glsl'
import starsVertexShader from '../Shaders/sky/starsVertex.glsl'
import starsFragmentShader from '../Shaders/sky/starsFragment.glsl'
import mapVertexShader from '../Shaders/bake/vertex.glsl'
import mapFragmentShader from '../Shaders/sky/map.glsl'
import { sky as config, wash as washConfig } from '../config.js'

const COLUMNS = 8
const ROWS = 12

// Owns the sun, the moon and the stars, the light they give, and the sky.
//
// Ray marching clouds for every pixel of every frame would cost more than
// the rest of the scene together. They change slowly, so the sky is drawn
// into a map a few tiles per frame, and the finished maps are cross-faded.
// The dome, the reflections and the haze over the sea all read that map.
export default class Sky
{
    constructor()
    {
        this.experience = new Experience()
        this.renderer = this.experience.renderer
        this.scene = this.experience.scene
        this.time = this.experience.time
        this.debug = this.experience.debug
        this.textures = this.experience.world.textures

        this.clock = this.experience.clock
        this.sparkle = { value: 0 }
        this.pole = new THREE.Vector3()
        this.dated = -Infinity
        this.sunDirection = new THREE.Vector3()
        this.moonDirection = new THREE.Vector3()
        this.keyDirection = new THREE.Vector3(0, 1, 0)
        this.keyRadiance = new THREE.Color()
        this.skyIrradiance = new THREE.Color()
        this.sunLight = new THREE.Color()
        this.moonLight = new THREE.Color()
        this.neutral = new THREE.Color()
        this.celestial = new THREE.Matrix3()
        this.ready = false

        this.lightUniforms = {
            uKeyDirection: { value: this.keyDirection },
            uKeyRadiance: { value: this.keyRadiance },
            uSkyIrradiance: { value: this.skyIrradiance }
        }

        const { milkyWay } = this.experience.resources.items
        if(milkyWay)
        {
            milkyWay.wrapS = THREE.RepeatWrapping
            milkyWay.generateMipmaps = true
            milkyWay.minFilter = THREE.LinearMipmapLinearFilter
        }
        this.starUniforms = {
            uMilkyWay: { value: milkyWay ?? null },
            uCelestial: { value: this.celestial },
            uStars: { value: milkyWay ? config.milkyWay : 0 }
        }

        this.weather = this.experience.weather
        this.weatherUniforms = {
            uVisibility: { value: 16000 },
            uRain: { value: 0 },
            uFlash: { value: new THREE.Vector4(0, 0, 0, 0) }
        }
        this.flash = this.weatherUniforms.uFlash
        this.bolt = { value: new THREE.Vector2(3000, 0) }
        this.sinceFlash = Infinity
        this.nextFlash = 5
        this.drift = new THREE.Vector2(0, 5200)
        this.steadyIrradiance = new THREE.Color()

        this.setMap()
        this.setMesh()
        this.setStars()
        this.setDate(this.clock.now())
        this.setDebug()
    }

    setMap()
    {
        const width = this.experience.quality.settings.skyWidth
        const height = width / 4

        const target = () => new THREE.WebGLRenderTarget(width, height, {
            type: THREE.HalfFloatType,
            wrapS: THREE.RepeatWrapping,
            wrapT: THREE.ClampToEdgeWrapping,
            minFilter: THREE.LinearMipmapLinearFilter,
            magFilter: THREE.LinearFilter,
            generateMipmaps: false,
            depthBuffer: false
        })
        this.maps = [ target(), target(), target() ]
        this.tile = 0
        this.pendingCycles = 2
        this.hurry = 0

        this.mapUniforms = {
            uSkyFrom: { value: this.maps[0].texture },
            uSkyTo: { value: this.maps[1].texture },
            uSkyBlend: { value: 0 }
        }

        this.mapMaterial = new THREE.ShaderMaterial({
            vertexShader: mapVertexShader,
            fragmentShader: mapFragmentShader,
            defines: { CLOUD_STEPS: this.experience.quality.settings.cloudSteps },
            uniforms:
            {
                uSunDirection: { value: new THREE.Vector3() },
                uMoonDirection: { value: new THREE.Vector3() },
                uKeyDirection: { value: new THREE.Vector3() },
                uKeyRadiance: { value: new THREE.Color() },
                uSkyIrradiance: { value: new THREE.Color() },
                uNoiseMap: { value: this.textures.noise },
                uCloudNoise: { value: this.textures.cloudNoise },
                uSunIrradiance: { value: config.sunIrradiance },
                uMoonIrradiance: { value: config.moonIrradiance },
                uCoverage: { value: config.cloudCoverage },
                uWind: { value: new THREE.Vector2() },
                uJitter: { value: 0 },
                uOvercast: { value: 0 },
                uDark: { value: 0 }
            },
            depthTest: false,
            depthWrite: false
        })
    }

    setMesh()
    {
        this.geometry = new THREE.SphereGeometry(1, 32, 16)
        this.material = new THREE.ShaderMaterial({
            vertexShader: skyVertexShader,
            fragmentShader: skyFragmentShader,
            side: THREE.BackSide,
            depthWrite: false,
            uniforms:
            {
                ...this.mapUniforms,
                ...this.starUniforms,
                uSunDirection: { value: this.sunDirection },
                uSunLight: { value: this.sunLight },
                uMoonDirection: { value: this.moonDirection },
                uMoonLight: { value: this.moonLight },
                uPole: { value: this.pole },
                uMoonRadius: { value: config.moonRadius },
                uMoonMap: { value: this.experience.resources.items.moon ?? null },
                uFlash: this.flash,
                uBolt: this.bolt,
                uMeteor: { value: new THREE.Vector4(0, 1, 0, 0) },
                uMeteorHeading: { value: new THREE.Vector3(1, 0, 0) }
            }
        })

        this.mesh = new THREE.Mesh(this.geometry, this.material)
        this.mesh.frustumCulled = false
        // After the opaque scene, so covered pixels are never shaded
        this.mesh.renderOrder = 10
        this.scene.add(this.mesh)
    }

    // Four numbers a star: right ascension, declination, magnitude, colour
    setStars()
    {
        const { stars } = this.experience.resources.items
        const data = new Uint16Array(stars ?? 0)
        const count = data.length / 4
        const position = new Float32Array(count * 3)
        const look = new Float32Array(count * 3)

        for(let i = 0; i < count; i++)
        {
            const ascension = data[i * 4] / 65535 * Math.PI * 2
            const declination = data[i * 4 + 1] / 65535 * Math.PI - Math.PI / 2
            const magnitude = data[i * 4 + 2] / 1000 - 2

            position[i * 3] = Math.cos(declination) * Math.cos(ascension)
            position[i * 3 + 1] = Math.cos(declination) * Math.sin(ascension)
            position[i * 3 + 2] = Math.sin(declination)

            // Eyes compress the range between bright and faint stars
            look[i * 3] = 10 ** (-0.31 * magnitude)
            look[i * 3 + 1] = data[i * 4 + 3] / 1000 - 0.4
            look[i * 3 + 2] = (i * 0.618) % 1
        }

        this.starGeometry = new THREE.BufferGeometry()
        this.starGeometry.setAttribute('position', new THREE.BufferAttribute(position, 3))
        this.starGeometry.setAttribute('look', new THREE.BufferAttribute(look, 3))
        this.starMaterial = new THREE.ShaderMaterial({
            vertexShader: starsVertexShader,
            fragmentShader: starsFragmentShader,
            blending: THREE.CustomBlending,
            blendSrc: THREE.OneFactor,
            blendDst: THREE.OneFactor,
            depthWrite: false,
            uniforms:
            {
                ...this.mapUniforms,
                uCelestial: this.starUniforms.uCelestial,
                uStars: { value: config.starlight },
                uTime: { value: 0 },
                uPixelRatio: { value: 1 }
            }
        })
        this.stars = new THREE.Points(this.starGeometry, this.starMaterial)
        this.stars.frustumCulled = false
        this.stars.renderOrder = 11
        this.scene.add(this.stars)
        this.nextMeteor = 40
    }

    setDate(date)
    {
        const { smoothstep } = THREE.MathUtils
        const before = this.keyDirection.clone()
        const lightBefore = this.keyRadiance.g

        this.dated = date.getTime()
        sunDirection(date, this.sunDirection)
        moonDirection(date, this.moonDirection)
        celestialMatrix(date, this.celestial)
        // The last row is the direction of the pole
        const m = this.celestial.elements
        this.pole.set(m[2], m[5], m[8])

        const sun = this.sunDirection.y
        const moon = this.moonDirection.y
        const night = smoothstep(-sun, 0.10, 0.26)
        // A half moon is much less than half as bright as a full one
        const face = (1 - this.sunDirection.dot(this.moonDirection)) / 2
        const phase = 0.04 + 0.96 * face ** 2.2
        const risen = smoothstep(moon, -0.02, 0.08)

        transmittance(sun, this.sunLight).multiplyScalar(config.sunIrradiance * smoothstep(sun, -0.012, 0.012))
        // What the clouds and the haze add back whitens the last light
        this.sunLight.lerp(this.neutral.setScalar(this.sunLight.g * 1.25), 0.30 * (1 - smoothstep(sun, 0.05, 0.30)))
        transmittance(moon, this.moonLight).multiplyScalar(config.moonIrradiance * phase * risen)
        // Eyes hardly see colour in moonlight
        this.moonLight.lerp(this.neutral.setRGB(0.90, 1.0, 1.16).multiplyScalar(this.moonLight.g), 0.62)

        // The eye opens to the dark, and closes again under a bright moon
        const exposure = mood(sun, this.skyIrradiance)
        const moonlit = night * phase * risen
        this.renderer.post.composite.uniforms.uNight.value = smoothstep(-sun, 0.05, 0.22)
        this.renderer.instance.toneMappingExposure = exposure / (1 + moonlit * 0.95)
        const glow = config.moonIrradiance * phase * risen * Math.max(moon, 0) * night
        this.skyIrradiance.r += glow * 0.13
        this.skyIrradiance.g += glow * 0.19
        this.skyIrradiance.b += glow * 0.31

        // Moonlight drowns the faint stars, and the plankton
        this.starUniforms.uStars.value = this.starUniforms.uMilkyWay.value
            ? config.milkyWay * smoothstep(-sun, 0.12, 0.30) * (1 - 0.80 * moonlit) : 0
        this.starMaterial.uniforms.uStars.value = config.starlight * (1 - 0.35 * moonlit)
        this.sparkle.value = washConfig.sparkle * night * (1 - 0.7 * moonlit)

        // One light at a time shapes the scene. The moon takes over while
        // both are too faint to cast a shadow.
        const day = sun > -0.012
        this.keyDirection.copy(day ? this.sunDirection : this.moonDirection)
        this.keyRadiance.copy(day ? this.sunLight : this.moonLight)
        if(!day)
            this.keyRadiance.multiplyScalar(smoothstep(-sun, 0.02, 0.12))
        this.keyDirection.y = Math.max(this.keyDirection.y, 0.004)
        this.keyDirection.normalize()

        this.applyWeather()

        // After a jump, redraw the map quickly until it has caught up
        if(before.angleTo(this.keyDirection) > 0.02 || Math.abs(this.keyRadiance.g - lightBefore) > lightBefore * 0.1)
            this.hurry = 2
    }

    // Cloud takes the sun away and leaves an even, grey light. Eyes open up
    // to it, but not all the way: a dull day should look dull.
    applyWeather()
    {
        const { overcast, dark, coverage, visibility, rain } = this.weather.now
        const thin = 1 - overcast
        this.keyRadiance.multiplyScalar(0.02 + 0.98 * thin ** 1.5)

        const { r, g, b } = this.skyIrradiance
        const grey = (r * 0.25 + g * 0.55 + b * 0.20) * (1 - 0.50 * dark)
        this.skyIrradiance.lerp(this.neutral.setRGB(0.94, 1.0, 1.07).multiplyScalar(grey), overcast * 0.9)
        this.steadyIrradiance.copy(this.skyIrradiance)
        const night = THREE.MathUtils.smoothstep(-this.sunDirection.y, 0, 0.2)
        this.renderer.instance.toneMappingExposure *= 1 + overcast * (0.75 + night * 1.1)
        this.starUniforms.uStars.value *= thin
        this.starMaterial.uniforms.uStars.value *= thin

        const map = this.mapMaterial.uniforms
        map.uOvercast.value = overcast
        map.uDark.value = dark
        map.uCoverage.value = coverage
        // Usually the air is clearer than any reading goes
        this.weatherUniforms.uVisibility.value = Math.min(visibility * 0.45, 16000)
        this.weatherUniforms.uRain.value = rain
    }

    // Lightning in the cloud, or down to the sea, some kilometres away. The
    // thunder follows as late as it would there.
    //
    // One strike flickers twice, and the next is seconds away: slow enough
    // for people whom flashing light makes ill. Those who asked for less
    // motion only hear it.
    updateLightning()
    {
        const flash = this.flash.value
        this.nextFlash -= this.time.delta * 0.001
        if(this.nextFlash < 0 && this.weather.now.thunder > 0.5)
        {
            this.nextFlash = 7 + Math.random() * 16
            this.strike((Math.random() - 0.5) * 2.4, 1300 + Math.random() * 3700, Math.random() < 0.55)
        }

        this.sinceFlash += this.time.delta * 0.001
        const t = this.sinceFlash
        const stroke = (at, fade) => t < at ? 0 : Math.exp(-(t - at) / fade)
        flash.x = t > 1.6 ? 0 : 0.80 * stroke(0, 0.07) + 0.55 * stroke(0.19, 0.13) + 0.14 * stroke(0, 0.45)

        // It lights the rocks and the sea as well, most of all at night
        this.skyIrradiance.copy(this.steadyIrradiance)
        const dim = THREE.MathUtils.smoothstep(-this.sunDirection.y, 0, 0.2)
        const strength = flash.x * Math.min(1800 / this.bolt.value.x, 1)
        this.skyIrradiance.lerp(this.neutral.setRGB(0.80, 0.92, 1.15).multiplyScalar(this.steadyIrradiance.g * (1.7 + dim * 5)), strength * 0.8)
    }

    strike(bearing, distance, down)
    {
        this.experience.sound?.thunder(bearing, distance)
        if(this.experience.camera.stillness.matches)
            return
        this.sinceFlash = 0
        this.bolt.value.set(distance, Math.random())
        this.flash.value.set(0, bearing, down ? 1 : 0, Math.random())
    }

    // Everything one capture depends on is frozen for the whole of it
    beginCapture()
    {
        const uniforms = this.mapMaterial.uniforms
        uniforms.uSunDirection.value.copy(this.sunDirection)
        uniforms.uMoonDirection.value.copy(this.moonDirection)
        uniforms.uKeyDirection.value.copy(this.keyDirection)
        uniforms.uKeyRadiance.value.copy(this.keyRadiance)
        // Without any lightning that happens to be in it
        uniforms.uSkyIrradiance.value.copy(this.steadyIrradiance)

        // The clouds go where the wind goes, faster than it does down here
        const [ x, z ] = this.weather.now.wind
        const seconds = this.time.elapsed * 0.001
        const passed = seconds - (this.drifted ?? seconds)
        this.drifted = seconds
        // Too fast, and one finished map no longer fades into the next
        const pace = Math.min(1.4, 5 / Math.max(Math.hypot(x, z), 0.1))
        this.drift.x -= x * pace * passed
        this.drift.y -= z * pace * passed
        uniforms.uWind.value.copy(this.drift)
        uniforms.uJitter.value = (uniforms.uJitter.value + 0.618) % 1
    }

    drawTile()
    {
        const target = this.maps[2]
        const column = this.tile % COLUMNS
        const row = Math.floor(this.tile / COLUMNS)
        // Edges on whole texels, whatever the size of the map: a gap between
        // two tiles shows up as a line across the sky
        const left = Math.round(column * target.width / COLUMNS)
        const right = Math.round((column + 1) * target.width / COLUMNS)
        const bottom = Math.round(row * target.height / ROWS)
        const top = Math.round((row + 1) * target.height / ROWS)

        target.scissorTest = true
        target.scissor.set(left, bottom, right - left, top - bottom)

        this.tile++
        const last = this.tile === COLUMNS * ROWS
        target.texture.generateMipmaps = last
        renderPass(this.renderer.instance, this.mapMaterial, target)

        if(last)
            this.finishCapture()
    }

    finishCapture()
    {
        const [ from, to, drawn ] = this.maps
        this.maps = [ to, drawn, from ]
        this.mapUniforms.uSkyFrom.value = to.texture
        this.mapUniforms.uSkyTo.value = drawn.texture
        this.tile = 0
        this.hurry = Math.max(this.hurry - 1, 0)

        if(this.pendingCycles > 0)
            this.pendingCycles--
        this.ready = this.pendingCycles === 0
    }

    update()
    {
        // The sun crosses its own width in two minutes
        const now = this.clock.now()
        if(Math.abs(now - this.dated) > 1000)
            this.setDate(now)

        this.updateLightning()

        // Every other frame is plenty once nothing but the wind moves it
        this.odd = !this.odd
        let tiles = this.ready ? (this.hurry > 0 ? 6 : Number(this.odd)) : 8
        while(tiles-- > 0)
        {
            if(this.tile === 0)
                this.beginCapture()
            this.drawTile()
        }

        this.mapUniforms.uSkyBlend.value = this.tile / (COLUMNS * ROWS)

        this.starMaterial.uniforms.uTime.value = this.time.elapsed * 0.001
        this.starMaterial.uniforms.uPixelRatio.value = this.renderer.instance.getPixelRatio()
        this.updateMeteor()
    }

    // A shooting star, once in a few minutes, somewhere in view
    updateMeteor()
    {
        const { uMeteor, uMeteorHeading } = this.material.uniforms
        const meteor = uMeteor.value
        const delta = this.time.delta * 0.001

        if(meteor.w > 0)
        {
            meteor.w += delta / 0.9
            if(meteor.w > 1.4)
                meteor.w = 0
            return
        }

        this.nextMeteor -= delta
        if(this.nextMeteor > 0 || this.sunDirection.y > -0.2)
            return

        this.nextMeteor = 90 + Math.random() * 200
        const start = new THREE.Vector3((Math.random() - 0.5) * 1.5, 0.32 + Math.random() * 0.4, -1).normalize()
        const heading = new THREE.Vector3(Math.random() < 0.5 ? -1 : 1, -0.25 - Math.random() * 0.5, 0)
        heading.addScaledVector(start, -heading.dot(start)).normalize()
        meteor.set(start.x, start.y, start.z, 0.001)
        uMeteorHeading.value.copy(heading)
    }

    setDebug()
    {
        if(!this.debug.active)
            return

        const folder = this.debug.ui.addFolder('sky')
        const { clock } = this
        const shift = { hours: clock.offset / 3600000 }
        folder.add(shift, 'hours').min(-24).max(24).step(0.05).name('hours from now')
            .onChange((hours) => { clock.offset = hours * 3600000 })
        for(const key of [ 'coverage', 'overcast', 'dark', 'rain', 'thunder' ])
            folder.add(this.weather.now, key).min(0).max(1).step(0.01).listen()
                .onChange((value) => { this.weather.goal[key] = value })
        folder.add(this.renderer.instance, 'toneMappingExposure').min(0.02).max(20).step(0.01).listen()
    }

    destroy()
    {
        for(const map of this.maps)
            map.dispose()
        this.mapMaterial.dispose()
        this.geometry.dispose()
        this.material.dispose()
        this.starGeometry.dispose()
        this.starMaterial.dispose()
        this.experience.resources.items.milkyWay?.dispose()
        this.experience.resources.items.moon?.dispose()
    }
}
