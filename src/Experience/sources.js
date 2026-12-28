// Files to load, given the settings for this device
export default (settings) => [
    { name: 'rocksModel', type: 'model', path: settings.rocks },
    { name: 'rocksFar', type: 'model', path: 'rock/rocks-far.glb' },
    { name: 'rockField', type: 'bytes', path: 'rock/field.bin' },
    { name: 'rockColor', type: 'texture', path: settings.rockColor },
    { name: 'rockNormal', type: 'texture', path: settings.rockNormal },
    { name: 'stone', type: 'texture', path: 'rock/limestone.webp' },
    { name: 'stoneRelief', type: 'texture', path: 'rock/limestone-relief.webp' },
    { name: 'stoneCracks', type: 'texture', path: 'rock/limestone-cracks.webp' },
    { name: 'pebbles', type: 'texture', path: 'sea/pebbles.webp' },
    { name: 'foam', type: 'texture', path: 'sea/foam.webp' },
    { name: 'milkyWay', type: 'texture', path: settings.milkyWay },
    { name: 'moon', type: 'texture', path: 'sky/moon.webp' },
    { name: 'stars', type: 'bytes', path: 'sky/stars.bin' }
]
