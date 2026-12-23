import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import EventEmitter from './EventEmitter.js'

export default class Resources extends EventEmitter
{
    constructor(sources)
    {
        super()

        this.items = {}
        this.loaders = { gltfModel: new GLTFLoader() }

        // A file that fails to load is left out rather than holding up the
        // rest of the scene
        const loads = sources.map(({ name, type, path }) =>
            this.loaders[type].loadAsync(path)
                .then((file) => { this.items[name] = file })
                .catch((error) => { console.warn(`Could not load ${path}`, error) })
        )
        Promise.all(loads).then(() => this.trigger('ready'))
    }
}
