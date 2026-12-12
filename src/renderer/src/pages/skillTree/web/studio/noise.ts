import { CanvasTexture, RepeatWrapping } from 'three'
import { seeded } from '../../../../mock/data'

const random = seeded('grove-terrain')
const tile = Float32Array.from({ length: 256 * 256 }, () => random())
const at = (x: number, y: number) => tile[(x & 255) + ((y & 255) << 8)]
export function noise(x: number, y: number) {
  const i = Math.floor(x),
    j = Math.floor(y)
  let u = x - i,
    v = y - j
  u *= u * (3 - 2 * u)
  v *= v * (3 - 2 * v)
  return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v
}

export function fbm(x: number, y: number, octaves = 5) {
  let value = 0,
    amplitude = 0.53
  for (let i = 0; i < octaves; i++) {
    value += noise(x, y) * amplitude
    x = x * 2.03 + 17
    y = y * 2.01 - 7
    amplitude *= 0.49
  }
  return value
}
export function canvas2D(w: number, h: number) {
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  return el.getContext('2d')!
}

export function noiseMap() {
  const c = canvas2D(256, 256)
  const data = c.createImageData(256, 256)
  for (let i = 0; i < tile.length; i++) {
    data.data.set([tile[i] * 255, tile[(i + 1689) & 65535] * 255, tile[(i + 5843) & 65535] * 255, 255], i * 4)
  }
  c.putImageData(data, 0, 0)
  const t = new CanvasTexture(c.canvas)
  t.wrapS = t.wrapT = RepeatWrapping
  return t
}
