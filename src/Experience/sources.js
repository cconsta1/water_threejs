// Files to load, given the settings for this device
export default (settings) => [
    { name: 'rocksModel', type: 'model', path: settings.rocks },
    { name: 'rocksFar', type: 'model', path: 'rock/rocks-far.glb' },
    { name: 'rockField', type: 'bytes', path: 'rock/field.bin' },
    { name: 'rockColor', type: 'texture', path: settings.rockColor },
    { name: 'rockNormal', type: 'texture', path: settings.rockNormal },
    { name: 'pebbles', type: 'texture', path: 'sea/pebbles.webp' },
    { name: 'foam', type: 'texture', path: 'sea/foam.webp' },
    { name: 'splash', type: 'texture', path: 'sea/splash.webp' },
    { name: 'milkyWay', type: 'texture', path: settings.milkyWay },
    { name: 'moon', type: 'texture', path: 'sky/moon.webp' },
    { name: 'stars', type: 'bytes', path: 'sky/stars.bin' }
]
