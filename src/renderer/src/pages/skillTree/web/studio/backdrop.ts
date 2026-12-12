import {
  CanvasTexture,
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  ShaderMaterial,
  Vector2,
  type Texture
} from 'three'
import { seeded } from '../../../../mock/data'
import { settings, type Setting } from './styles'
import { bamboo } from './bamboo'
import { canvas2D, fbm, noise } from './noise'

// Generate two continuous mountain ranges. The near forest can move independently
// of the distant peaks when orbiting. Fog is added at the foot of each ridge.
function landscape(key: Setting, near: boolean) {
  if (key === 'bamboo') return bamboo(near)
  const w = 2048,
    h = 1024
  const backdrop = canvas2D(w, h)
  let c = backdrop
  const theme = settings[key]
  const rnd = seeded(key + near)
  const grad = (y0: number, y1: number) => c.createLinearGradient(0, y0 * h, 0, y1 * h)
  const snow = key === 'snow'
  if (!near) {
    const sky = grad(-0.04, 0.73)
    sky.addColorStop(0, theme.sky[0])
    sky.addColorStop(0.64, theme.sky[1])
    sky.addColorStop(1, theme.sky[2])
    c.fillStyle = sky
    c.fillRect(0, 0, w, h)
    // Multi-scale cloud banks with bright edges on the side facing the horizon.
    const data = c.getImageData(0, 0, w, h)
    const rgba = data.data
    const cloud = theme.night ? [118, 148, 197] : key === 'lake' ? [255, 188, 144] : [255, 255, 244]
    for (let y = 0; y < h * 0.68; y++) {
      for (let x = 0; x < w; x++) {
        const a = x / 230,
          b = y / 88
        const n = fbm(a + 0.35 * noise(a, b), b + (y * y) / 48000 + 0.7 * noise(a, b), 6)
        const alpha = Math.min(1, Math.max(0, (n - 0.45) * 3.7)) * (theme.night ? 0.15 : 0.72)
        const i = 4 * (x + y * w)
        for (let j = 0; j < 3; j++) rgba[i + j] += (cloud[j] - rgba[i + j]) * alpha
      }
    }
    c.putImageData(data, 0, 0)
    if (theme.night) {
      for (let i = 0; i < 3300; i++) {
        const x = rnd() * w,
          y = rnd() * h * 0.6,
          s = 0.44 + rnd() ** 6 * 1.5
        c.globalAlpha = (0.2 + rnd() * 0.8) * (1 - y / h)
        c.fillStyle = '#dffbff'
        c.beginPath()
        c.arc(x, y, s * 0.62, 0, Math.PI * 2)
        c.fill()
        if (s > 1.8) {
          c.fillRect(x - s * 2, y - 0.4, s * 4, 0.8)
          c.fillRect(x - 0.4, y - s * 2, 0.8, s * 4)
        }
      }
    }
  }
  const start = near ? 3 : 0
  for (let layer = start; layer < (near ? 5 : 3); layer++) {
    c = canvas2D(w, h)
    const seed = rnd() * 88
    const peaks: number[] = []
    const rugged = snow || key === 'dawn'
    for (let x = 0; x < w; x++) {
      const t = x / w
      const slopes = Math.pow(Math.abs(t * 2 - 1), 1.6)
      const n = fbm(t * (rugged ? 12 : 8), seed, 8)
      const detail = noise(t * 180, seed) * 0.02 + rnd() * 0.006
      const altitude =
        (key === 'lake' ? 0.285 : 0.178) +
        slopes * (near ? 0.31 : 0.25) +
        (4 - layer) * (key === 'lake' ? 0.024 : 0.051) +
        (n - 0.35) * (key === 'lake' ? 0.145 : rugged && !near ? 0.385 : 0.218) +
        detail
      peaks.push(h * (1 - altitude))
    }
    c.globalAlpha = 1
    c.fillStyle = theme.ridge
    c.beginPath()
    c.moveTo(0, h)
    for (let x = 0; x < w; x++) c.lineTo(x, peaks[x])
    c.lineTo(w, h)
    c.fill()
    if (!near) {
      // Raking light, gullies, and a broken snowline.
      for (let x = 2; x < w - 2; x++) {
        const slope = (peaks[x + 2] - peaks[x - 2]) * (theme.orb[0] < 0.5 ? -1 : 1)
        const len = (0.4 + 0.6 * noise(x / 55, seed)) * (0.73 * h - peaks[x])
        c.globalAlpha = Math.min(0.62, Math.max(0.01, 0.11 + slope * 0.035)) * (snow ? 0.92 : 0.42)
        c.fillStyle = snow && layer < 2 ? '#e5f1ff' : theme.haze
        c.beginPath()
        const end = peaks[x] + len * (0.3 + rnd() * 0.7)
        const dx = (noise(x / 92, seed) - 0.5) * 185
        c.moveTo(x, peaks[x])
        c.lineTo(x + 3, peaks[x] + 3)
        for (let j = 1; j < 12; j++) {
          const t = j / 11
          const cliff = (noise((x + dx * t) / 22, seed + t * 12) - 0.5) * 38
          c.lineTo(x + dx * t + cliff * t, peaks[x] * (1 - t) + end * t)
        }
        c.closePath()
        c.fill()
      }
    } else {
      c.fillStyle = theme.ridge
      c.beginPath()
      for (let x = 0; x < w; x += 4 + Math.floor(rnd() * 9)) {
        const y = peaks[x] + 3
        const tall = (layer === 3 ? 32 : 66) * (0.2 + rnd()) * (0.47 + Math.abs(x / w - 0.5) * 2.3)
        c.moveTo(x, y - tall)
        for (const sign of [1, -1]) {
          for (let k = 0; k <= 9; k++) {
            const f = k / 9
            const width = sign * tall * (0.022 + f * 0.23)
            c.lineTo(x + width * (0.5 + rnd() * 0.55), y - tall * (1 - f))
            c.lineTo(x + width * 0.46, y - tall * (1.09 - f))
          }
          c.lineTo(x, y + 1)
          c.closePath()
          c.moveTo(x, y - tall)
        }
      }
      c.fill()
    }
    c.globalAlpha = 1
    const fog = grad(0.32, 0.78)
    fog.addColorStop(0, theme.haze + (near ? '00' : layer === 0 ? '8c' : '3a'))
    fog.addColorStop(1, theme.haze + (near ? (layer === 3 ? 'b0' : '46') : 'ed'))
    c.globalCompositeOperation = 'source-atop'
    c.fillStyle = fog
    c.fillRect(0, 0, w, h)
    backdrop.globalAlpha = 1
    backdrop.drawImage(c.canvas, 0, 0)
  }
  return new CanvasTexture(backdrop.canvas)
}

// The lake reflects the actual ridges, light disc and aurora. Distort only the
// reflection, keeping the land silhouettes sharp and the horizon stationary.
const skyFragment = `
varying vec2 vUv;
uniform sampler2D peaks, forest, grain;
uniform vec2 orb, pan;
uniform vec3 sunlight;
uniform float aspect, time, night, polar, sunset, magnify, rain;

float n(vec2 p) { return texture2D(grain,p/256.).r; }
vec3 sky(vec2 p) {
  vec2 uv = (p-.5)*vec2(min(.82,.46*aspect),.98)*magnify+.5;
  vec3 skyColor = texture2D(peaks, uv+pan*.45).rgb;
  vec4 woods = texture2D(forest, uv+pan);
  vec2 d = (p-orb)*vec2(aspect,1.);
  float r = length(d);
  if(polar > .5){
    float k = uv.x*9. + sin(uv.y*4.)*.52;
    float height = uv.y-.61-.077*sin(k*2.+time*.15)-.051*sin(k*4.);
    float rays = n(vec2(k*35.,time*.05))*.24 + .55;
    float halo = exp(-abs(height)*6.) * smoothstep(-.05,.08,height) * rays;
    skyColor += mix(vec3(.04,.91,.6),vec3(.39,.19,.83),smoothstep(.05,.24,height))*halo;
  }
  if (rain>.5) {
    float light = exp(-abs(d.x+d.y*.52)*5.);
    float beams = n(vec2((p.x+.33*p.y)*39.,time*.085))*.6+.42;
    return mix(skyColor,woods.rgb,woods.a)+sunlight*(.12+light*.14)*beams*smoothstep(.24,1.,p.y);
  }
  float radius = mix(.032,.045,sunset);
  float disk = 1.-smoothstep(radius-.001,radius+.001,r);
  if(night>.5 && polar<.5) disk *= .88+.12*n(d*95.);
  float theta = atan(d.y,d.x);
  float spokes = n(vec2(theta*38.,.5))*.06+n(vec2(theta*8.,.5))*.1;
  float glow = .21*exp(-r*3.4)+.43*exp(-r*11.)+.26*exp(-r*29.);
  skyColor = mix(skyColor,sunlight,clamp((glow+spokes*exp(-r*4.5))*1.15,0.,1.));
  skyColor = mix(skyColor, vec3(1.03,1.025,1.01), disk);
  skyColor = mix(skyColor, woods.rgb, woods.a*.95);
  return skyColor + sunlight*exp(-r*6.)*.068;
}
void main(){
  vec2 p = vUv;
  float waterline = rain>.5 ? -.05 : .245 + sunset*.069 - pan.y;
  float depth = waterline - p.y;
  float ripple = 0.;
  vec2 q = p;
  if(depth>0.){
    float t = time*.39;
    vec2 uv = p*vec2(32.,490.);
    ripple = n(uv + vec2(t,-t)) + .64*n(uv*vec2(.35,.63)+t*.46)-.82;
    q.y = waterline+depth*1.46 + ripple*(.007+depth*.43);
    q.x += ripple*.022;
  }
  vec3 color = sky(q);
  if(depth>0.) {
    color = mix(color,color*vec3(.64,.78,.89) + .07*ripple,smoothstep(0.,.009,depth));
    float trail = abs(q.x-orb.x)*aspect;
    color += max(0.,ripple+.08)*exp(-trail*13.)*sunlight*(sunset+.37);
  }
  color += .03*sunlight*exp(-abs(depth)*35.);
  color *= 1.-.22*dot(p-.5,p-.5);
  color += (n(vUv*vec2(1680.,970.))-.5)*.018;
  gl_FragColor = sRGBTransferEOTF(vec4(color,1.));
}`

export function backdrop(key: Setting, grain: Texture, time: { value: number }) {
  const theme = settings[key]
  const peaks = landscape(key, false)
  const forest = landscape(key, true)
  const uniforms = {
    peaks: { value: peaks },
    forest: { value: forest },
    grain: { value: grain },
    time,
    aspect: { value: 1 },
    night: { value: +theme.night },
    sunset: { value: +(key === 'lake') },
    rain: { value: +(key === 'bamboo') },
    polar: { value: +(key === 'snow') },
    magnify: { value: 1 },
    sunlight: { value: [1, 3, 5].map((i) => parseInt(theme.sun.slice(i, i + 2), 16) / 255) },
    orb: { value: new Vector2() },
    pan: { value: new Vector2() }
  }
  const material = new ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main() { vUv=uv; gl_Position=vec4(position.xy, .999, 1.); }',
    fragmentShader: skyFragment
  })
  const mesh = new Mesh(new PlaneGeometry(2, 2), material)
  mesh.frustumCulled = false
  mesh.renderOrder = -100
  return {
    mesh,
    sun: uniforms.orb.value,
    update(camera: OrthographicCamera) {
      const d = camera.position
      const az = Math.atan2(d.x, d.z)
      const pitch = camera.matrixWorld.elements[9]
      const shift = Math.sin(az) * 0.074
      uniforms.aspect.value = camera.right / camera.top
      uniforms.pan.value.set(shift, Math.max(-0.036, Math.min(0.12, (pitch - 0.17) * 0.32)))
      uniforms.orb.value.set(theme.orb[0] - shift, theme.orb[1] - uniforms.pan.value.y)
      uniforms.magnify.value = 1 / Math.pow(Math.max(1, camera.zoom), 0.24)
    },
    dispose() {
      peaks.dispose()
      forest.dispose()
      mesh.geometry.dispose()
      material.dispose()
    }
  }
}
