import { CanvasTexture } from 'three'
import { seeded } from '../../../../mock/data'
import { canvas2D, fbm } from './noise'

// Alternate the shoots at each joint, with an opening in the mist behind the crown.
export function bamboo(near: boolean) {
  const w = 2048,
    h = 1024
  const dest = canvas2D(w, h)
  const rand = seeded('rain-' + near)
  if (!near) {
    const sky = dest.createRadialGradient(780, 190, 28, 780, 190, 1040)
    sky.addColorStop(0, '#ecffdc')
    sky.addColorStop(0.46, '#a5d9cb')
    sky.addColorStop(1, '#327067')
    dest.fillStyle = sky
    dest.fillRect(0, 0, w, h)
  }
  for (const depth of near ? [3, 4] : [0, 1, 2]) {
    const c = canvas2D(w, h)
    const opening = depth * depth * 28
    for (let i = 0; i < 160 - depth * 27; i++) {
      const side = rand() > 0.5 ? 1 : -1
      const x = w / 2 + side * (opening + rand() * (w / 2 + 95 - opening))
      const r = (4 + depth * depth * 1.12) * (0.36 + rand() * 0.72)
      const joint = (r * 7 + 42) * (0.81 + rand() * 0.46)
      c.save()
      c.translate(x, h)
      c.rotate((rand() - 0.5) * 0.29 - side * 0.08)
      const tint = c.createLinearGradient(-r, 0, r, 0)
      tint.addColorStop(0, '#102d2a')
      tint.addColorStop(0.55, '#235349')
      tint.addColorStop(0.8, '#426852')
      tint.addColorStop(1, '#192f2e')
      c.fillStyle = tint
      c.fillRect(-r, -h * 1.23, r * 2, h * 1.37)
      let flip = side
      for (let y = 0; y > -h * 1.18; y -= joint) {
        flip *= -1
        c.fillStyle = '#102a26'
        c.fillRect(-r * 1.09, y, r * 2.18, r * 0.22)
        c.fillStyle = '#698068'
        c.fillRect(-r * 1.07, y - 1, r * 2.14, r * 0.08)
        if (rand() < 0.45) continue
        c.save()
        c.translate(0, y)
        c.scale(flip, 1)
        const len = joint * (0.39 + rand() * 0.98)
        c.strokeStyle = '#14332a'
        c.lineWidth = r * 0.13
        c.beginPath()
        c.moveTo(0, 0)
        c.quadraticCurveTo(len * 0.35, -len * 0.68, len, -len * 0.53)
        c.stroke()
        for (let j = 0; j < 13; j++) {
          const f = 0.25 + 0.75 * rand()
          const d = len * (0.14 + rand() * 0.42)
          c.save()
          c.translate(f * len, -len * (1.36 * f - 0.83 * f * f))
          c.rotate(rand() * 2.67 - 1.13)
          c.fillStyle = rand() < 0.3 ? '#1d503c' : '#123830'
          c.beginPath()
          c.moveTo(0, 0)
          c.quadraticCurveTo(d * 0.57, -d * 0.18, d, d * 0.07)
          c.quadraticCurveTo(d * 0.5, d * 0.02, 0, 0)
          c.fill()
          c.restore()
        }
        c.restore()
      }
      c.restore()
    }
    c.fillStyle = '#0f342e'
    c.beginPath()
    c.moveTo(0, h)
    for (let i = 0; i <= w; i += 3)
      c.lineTo(i, h * (0.7 + depth * 0.047 - 0.16 * fbm(i * 0.006, depth) - Math.abs(i / w - 0.5) * 0.26))
    c.lineTo(w, h)
    c.fill()
    c.globalCompositeOperation = 'source-atop'
    const mist = c.createLinearGradient(0, 0, 0, h)
    mist.addColorStop(0, '#061e2045')
    mist.addColorStop(0.62, near ? '#74c1af36' : '#b8e5cd99')
    mist.addColorStop(1, near ? '#0b292bd7' : '#84c7bfd0')
    c.fillStyle = mist
    c.fillRect(0, 0, w, h)
    dest.globalAlpha = 0.26 + depth * 0.16
    dest.filter = 'blur(' + (4.5 - depth * 0.78) + 'px)'
    dest.drawImage(c.canvas, 0, 0)
  }
  return new CanvasTexture(dest.canvas)
}
