import Experience from './Experience/Experience.js'

const canvas = document.querySelector('canvas.webgl')

if(document.createElement('canvas').getContext('webgl2'))
{
    new Experience(canvas)
}
else
{
    canvas.remove()
    document.querySelector('.unsupported').hidden = false
    document.documentElement.classList.add('is-ready')
}
