import {
  BufferGeometry, CatmullRomCurve3, Color, DoubleSide, Float32BufferAttribute,
  Group, MathUtils, Mesh, MeshLambertMaterial, Vector3
} from 'three'
import { ACTIVE_DAYS } from '../../../mock/skillDiscovery'
import { seeded } from '../../../mock/data'
import { leafAssets, leafBatch } from './leaves'
import type { Index, Item } from './projection'

const vec = (x: number, y: number, z: number) => new Vector3(x, y, z)
const polar = (angle: number, radius: number, y: number) => vec(Math.cos(angle) * radius, y, Math.sin(angle) * radius)
const tau = Math.PI * 2

// 同一枝条的木质部分共用网格，地面花草合并在主干上。
class Surface {
  private positions: number[] = []
  private colors: number[] = []
  private random: () => number

  constructor(readonly id: string) {
    this.random = seeded('canopy:' + id)
  }

  between(min: number, max: number) { return min + this.random() * (max - min) }

  private face(a: Vector3, b: Vector3, c: Vector3, color: Color) {
    for (const p of [a, b, c]) {
      this.positions.push(p.x, p.y, p.z)
      this.colors.push(color.r, color.g, color.b)
    }
  }

  mesh() {
    const geo = new BufferGeometry()
    geo.setAttribute('position', new Float32BufferAttribute(this.positions, 3))
    geo.setAttribute('color', new Float32BufferAttribute(this.colors, 3))
    geo.computeVertexNormals()
    const material = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide })
    const mesh = new Mesh(geo, material)
    mesh.name = this.id
    return mesh
  }

  // 沿曲线移动截面，半径和木纹随高度变化。主干、树根、细枝使用同一种构造。
  limb(path: Vector3[], start: number, end: number, sides = 7) {
    const curve = new CatmullRomCurve3(path)
    const segments = path.length * (sides > 12 ? 5 : 2)
    const frames = curve.computeFrenetFrames(segments, false)
    const wood = new Color('#826049')
    const stripes = Array.from({ length: sides }, () => this.between(.54, 1.23))
    let ring: Vector3[] = []
    for (let i = 0; i <= segments; i++) {
      const t = i / segments
      const p = curve.getPointAt(t)
      const radius = end + (start - end) * Math.pow(1 - t, 1.05) * (sides > 30 ? .81 + .46 * Math.exp(-t * 22) : 1)
      const next = stripes.map((s, j) => {
        const a = j / sides * tau + t * .53 + .07 * Math.sin(t * 9)
        const r = radius * (.87 + s * .13 + .022 * Math.sin(a * 5 + t * 14))
        return p.clone().addScaledVector(frames.normals[i], r * Math.cos(a))
          .addScaledVector(frames.binormals[i], r * Math.sin(a))
      })
      if (i) for (let j = 0; j < sides; j++) {
        const k = (j + 1) % sides
        const color = wood.clone().multiplyScalar(stripes[j] * (.69 + .33 * t) * this.between(.91, 1.08))
        this.face(ring[j], ring[k], next[k], color)
        this.face(ring[j], next[k], next[j], color)
      }
      ring = next
    }
    return curve
  }

  grass(p: Vector3, a: number, length: number, rise: number, color: Color) {
    const tip = p.clone().add(polar(a, length, rise * length))
    const mid = p.clone().lerp(tip, .46)
    const ridge = mid.clone().add(vec(0, length * .23, 0))
    const side = polar(a + Math.PI / 2, length * .44, this.between(-.22, .22) * length)
    const left = mid.clone().sub(side)
    const right = mid.clone().add(side)
    this.face(p, ridge, left, color)
    this.face(left, ridge, tip, color)
    const light = color.clone().multiplyScalar(1.16)
    this.face(p, right, ridge, light)
    this.face(ridge, right, tip, light)
  }

  // 基座、石块和小花用不同半径与高度的多边形截面堆叠。
  stone(p: Vector3, r: number, h: number, color: string, sides = 6, roughness = .14) {
    const c = new Color(color)
    const ring = Array.from({ length: sides }, (_, i) => p.clone().add(
      polar(i * tau / sides, r * this.between(1 - roughness, 1 + roughness), h * this.between(-.25, .1))))
    const rim = ring.map((v) => v.clone().lerp(p, .32).add(vec(0, h * this.between(.48, .74), 0)))
    const top = p.clone().add(vec(0, h, 0))
    const bottom = p.clone().sub(vec(0, h, 0))
    for (let i = 0; i < sides; i++) {
      const k = (i + 1) % sides
      const shade = c.clone().multiplyScalar(this.between(.72, 1.08))
      this.face(rim[i], top, rim[k], c)
      this.face(ring[i], rim[i], ring[k], shade)
      this.face(ring[k], rim[i], rim[k], shade)
      this.face(ring[i], ring[k], bottom, shade)
    }
  }
}

function island(ground: Surface) {
  const rand = (a: number, b: number) => ground.between(a, b)
  ground.stone(vec(0, -.22, 0), 2.12, .32, '#7e7160', 19, .075)
  ground.stone(vec(0, -.11, 0), 2.26, .36, '#94b15c', 23, .055)
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4
    ground.limb([vec(0, rand(.6, 1.1), 0), polar(a, .5, .34), polar(a + .21, .98, .16), polar(a + .43, rand(1.2, 1.94), .01)],
      rand(.23, .34), .012, 12)
  }
  for (let i = 0; i < 48; i++) {
    const a = i * 2.4
    const r = rand(1.42, 2.12)
    const size = rand(.07, .26)
    ground.stone(polar(a, r, -.04), size, size * rand(.58, 1.35), i % 4 ? '#738746' : '#959585')
  }
  for (let i = 0; i < 320; i++) {
    const a = rand(0, tau)
    const r = rand(.95, 2.19)
    const p = polar(a, r, .2 - r * .1)
    const tint = new Color(i % 3 === 0 ? '#c4d656' : '#5b913e')
    for (let j = 0; j < 4; j++) ground.grass(p, a + j * 1.5, rand(.04, .115), rand(.7, 2), tint)
    if (i % 6 === 0) ground.stone(p.add(vec(0, rand(.1, .23), 0)), .055, .06, i % 12 ? '#ffe6a0' : '#fffbe6', 5)
  }
}

// 陶土盆栽盆：底座、收腰盆体、卷边盆口、泥土、苔藓与地表根，全部合并在一个网格里。
function bonsaiPot(ground: Surface) {
  const rand = (a: number, b: number) => ground.between(a, b)
  ground.stone(vec(0, -0.58, 0), 1.38, 0.14, '#7d442a', 12, 0.02)
  // 盆体从下到上逐层放宽，形成收腰的浅盆轮廓。
  ground.stone(vec(0, -0.42, 0), 1.55, 0.13, '#a35d3b', 20, 0.015)
  ground.stone(vec(0, -0.28, 0), 1.63, 0.14, '#ab6440', 20, 0.015)
  ground.stone(vec(0, -0.13, 0), 1.73, 0.14, '#b56944', 20, 0.015)
  ground.stone(vec(0, 0.01, 0), 1.82, 0.14, '#b56944', 20, 0.015)
  // 加厚的卷边盆口
  ground.stone(vec(0, 0.16, 0), 1.96, 0.14, '#c87c54', 24, 0.012)
  // 盆土
  ground.stone(vec(0, 0.16, 0), 1.72, 0.10, '#4f3d2d', 16, 0.04)
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4
    const r = rand(0.65, 1.58)
    const p = polar(a, r, 0.20)
    const size = rand(0.11, 0.3)
    ground.stone(p, size, size * rand(.3, .5), i % 3 ? '#6f8f3c' : i % 2 ? '#86a548' : '#5c7d33', 7, .18)
  }
  for (let i = 0; i < 14; i++) {
    const a = i * 2.4 + .7
    const p = polar(a, rand(.8, 1.55), 0.21)
    const size = rand(.05, .1)
    ground.stone(p, size, size * .6, i % 2 ? '#a39c8c' : '#c9c3b2', 6, .16)
  }
  for (let i = 0; i < 90; i++) {
    const a = rand(0, tau)
    const r = rand(.7, 1.6)
    const p = polar(a, r, .2)
    const tint = new Color(i % 3 === 0 ? '#b9d45a' : '#4f8a3b')
    for (let j = 0; j < 3; j++) ground.grass(p, a + j * 1.6, rand(.05, .13), rand(.8, 2.1), tint)
  }
  // 抱土的盘根
  for (let i = 0; i < 8; i++) {
    const a = i * (tau / 8) + rand(-.2, .2)
    const r = rand(.9, 1.25)
    ground.limb([vec(0, .26, 0), polar(a + .12, .42, .2), polar(a + .2, r * .7, .13), polar(a + .3, r, .02)],
      rand(.1, .16), .012, 8)
  }
}

// 每个二级方向从一级枝上单独长出。小枝和叶簇只负责造型，不对应额外技能。
function foliage(
  group: Group, assets: ReturnType<typeof leafAssets>, item: Item, start: Vector3,
  center: Vector3, radius: number, count: number, thickness: number
) {
  const wood = new Surface(item.id)
  const rand = (a: number, b: number) => wood.between(a, b)
  const mid = start.clone().lerp(center, .52).add(polar(rand(0, tau), .23, -.24))
  wood.limb([start, mid, center], thickness, .026, 10)
  const { mesh, add } = leafBatch(item.id, count, assets)
  const shade = new Color(item.quiet ? '#92511e' : '#104734')
  const middle = new Color(item.quiet ? '#e9a623' : '#3a8831')
  const sun = new Color(item.quiet ? '#ffe581' : '#b6d84b')
  const sprays = Math.min(count, 15 + Math.round(radius * 6))
  const offset = rand(0, tau)
  // 约三分之一的小枝从内侧伸出，填充相邻领域之间的树冠，保留枝下透光的间隙。
  const interior = Math.floor(sprays * .27)
  for (let j = 0; j < sprays; j++) {
    const a = j * 2.4 + offset
    const inner = j < interior
    const r = inner ? rand(.52, .97) : Math.sqrt((j - interior) / (sprays - interior))
    const delta = radius * (inner ? rand(.42, .99) : .56 - .8 * r * r + rand(-.35, .25))
    const base = inner ? mid.clone().lerp(center, .18) : center
    const tip = base.clone().add(polar(a, r * radius * rand(.77, 1.16), delta))
    const branch = inner ? start : mid
    const elbow = branch.clone().lerp(tip, .63).add(polar(a + 1.5, rand(-.24, .24), -.13))
    wood.limb([branch, elbow, tip], .038 * Math.min(1.5, radius), .006, 5)
    const light = .45 + (inner ? -.045 : delta * .56 / radius) - Math.cos(a) * .08 + rand(-.12, .12)
    const spread = radius * rand(.38, .65)
    for (let i = j; i < count; i += sprays) {
      const az = rand(0, tau)
      const d = Math.sqrt(rand(0, 1))
      const rise = rand(-.83, .84) * Math.sqrt(1 - d * d) - .28 * d
      const p = tip.clone().add(polar(az, spread * d, spread * rise))
      const t = MathUtils.clamp(light + rise * .42 + rand(-.16, .16), 0, 1)
      const color = (t < .55 ? shade.clone().lerp(middle, t / .55) : middle.clone().lerp(sun, (t - .55) / .45))
        .multiplyScalar(rand(.68, 1.18))
      add(p, az + rand(-.7, .7), rand(.36, 2) - .45 * rise, rand(-.92, .92),
        rand(.135, .30) * MathUtils.clamp(radius, .85, 1.34), color)
    }
  }
  group.add(wood.mesh(), mesh)
}

const byAge = (a: Item, b: Item) => a.node.emerged.localeCompare(b.node.emerged) || a.id.localeCompare(b.id)

export function buildModel(index: Index, sharedAssets?: ReturnType<typeof leafAssets>) {
  const group = new Group()
  const anchors = new Map<string, Vector3>()
  const attachments = new Map<string, Vector3>()
  const assets = sharedAssets ?? leafAssets()
  const roots = [...index.roots].sort(byAge)
  const n = roots.length
  // 枝条朝向只由领域 id 决定，中间领域枯萎后其余领域的左右位置不会互换。
  const sides = roots.map((d) => seeded('branch-dir:' + d.id)() < 0.5 ? 0 : 1)
  if (n >= 3 && sides.every((s) => s === sides[0])) sides[n - 1] = sides[0] === 0 ? 1 : 0
  const ground = new Surface('')
  if (index.bonsai) bonsaiPot(ground)
  else island(ground)
  const extra = Math.max(0, n - 6)
  const height = n === 0 ? 2.1 : n === 1 ? 6.75 : 8.22 + Math.min(2.2, extra * 0.34)
  const reachBoost = 1 + Math.min(0.32, extra * 0.06)
  const trunk = ground.limb(index.bonsai ? [
    // 盆栽主干：S 形弯曲的矮壮小品，从盆土里长出。
    vec(0, 0.2, 0), vec(-.3, .9, .06), vec(.32, 1.7, -.14), vec(-.28, 2.5, .1),
    vec(.3, 3.2, -.08), vec(-.1, 3.9, .12), vec(.16, 4.5, 0), vec(0, 5.4, .02)
  ] : [
    vec(0, 0, 0), vec(-.085, .1 * height, .01), vec(.025, .22 * height, -.08),
    vec(-.055, .34 * height, .03), vec(.18, .49 * height, -.1),
    vec(.04, .6 * height, -.14), vec(-.22, .73 * height, .05),
    vec(-.13, .86 * height, .14), vec(.18, height, .05)
  ], index.bonsai ? .42 : n ? .63 : .22, .038, 54)
  group.add(ground.mesh())

  // 领域数不受标签页大小限制。总叶量按方向数调整，避免百日记录按天数添加网格。
  if (!n) {
    const bud = leafBatch('', 5, assets)
    for (let i = 0; i < 5; i++) bud.add(trunk.getPointAt(.91 + .02 * i), i * 2.4, 1.15, 0, .57, new Color('#83bd3d'))
    group.add(bud.mesh)
  }
  const total = roots.reduce((sum, d) => sum + Math.max(1, d.children.length), 0)
  const budget = Math.min(3600, 18500 / Math.max(1, total))
  for (const [i, domain] of roots.entries()) {
    const children = domain.children.map((id) => index.byId.get(id)!).sort(byAge)
    const k = children.length
    const activity = Math.log1p(domain.recent) / Math.log1p(ACTIVE_DAYS)
    const maturity = Math.log2(1 + domain.node.xp / ACTIVE_DAYS)
    const vigor = .36 * Math.log2(1 + k) + activity + .07 * maturity
    const t = n === 1 ? .5 : i / (n - 1)
    const jitter = (seeded('branch-jitter:' + domain.id)() - 0.5) * 1.15
    // 超过 6 个领域时在左右两侧均匀铺开方位角，避免都挤在正左正右。
    const angle = index.bonsai ? 0 : n > 6
      ? (i % 2 ? 0 : Math.PI) + ((i - (n - 1) / 2) / n) * 2.1 + jitter * .5
      : (sides[i] ? 0 : Math.PI) + jitter
    const start = trunk.getPointAt(n === 1 ? .47 : .277 + t * .54)
    attachments.set(domain.id, start)
    const reach = index.bonsai ? .3 : n === 1 ? .25 : (2.78 + .27 * vigor) * (1 - .79 * t ** 2) * reachBoost
    const center = index.bonsai ? vec(0, 4.4, 0)
      : polar(angle, reach, n === 1 ? 7.06 : 4.34 + t * (n < 3 ? 3.07 : 4.27))
    if (n === 2) center.x = i === 0 ? -2.46 : .73
    anchors.set(domain.id, center)
    const wood = new Surface(domain.id)
    const fork = start.clone().lerp(center, .64).add(polar(angle + 1.6, .17, -.52))
    const joint = start.clone().lerp(fork, .37).add(polar(angle + 1.6, -.13, .13))
    const width = (.155 + .046 * vigor) * (1 - .38 * t)
    const limb = wood.limb([start, joint, fork, center], width, .033, 18)
    group.add(wood.mesh())

    // 达到一级门槛但二级尚在积累时，保留一级枝梢上的新叶。
    const parts = k ? children : [domain]
    const fullness = index.bonsai ? 1.5 : n < 3 ? (k > 2 ? 1.27 : 1.44) : n < 5 ? 1.24 : 1.085
    const size = fullness * MathUtils.clamp(.88 + .22 * vigor, .86, 1.35)
      * (index.bonsai ? 1 : Math.min(1, Math.pow(12 / total, .27)))
    for (const [j, part] of parts.entries()) {
      if (index.bonsai) {
        // 盆栽树冠：各方向绕着树心均匀铺开，形成一个圆润饱满的小树冠。
        const k2 = Math.max(parts.length, 1)
        const a = tau * j / k2 + .4
        const radius = k2 === 1 ? 0 : 1.52
        const tip = center.clone().add(polar(a, radius, Math.cos(a * 2 + 1) * .55 + .15))
        if (k) anchors.set(part.id, tip)
        const growth = Math.log1p(part.recent) / Math.log1p(ACTIVE_DAYS)
        const count = Math.ceil(1500 * (.7 + .6 * growth) * (part.quiet ? .73 : 1))
        foliage(group, assets, part, trunk.getPointAt(.62 + .22 * j / k2), tip,
          1.62 * (.94 + .12 * growth), count, .14)
        continue
      }
      const a = angle + 2.4 * j + .28
      const radius = k <= 1 ? 0 : size * (k === 2 ? .77 : n < 3 ? 1.28 : 1.04)
      const lift = k <= 1 ? 0 : Math.cos(2.4 * j + .56 * i) * radius * .46
      const tip = center.clone().add(polar(a, radius, lift))
      if (n < 3 && k > 2) {
        // 专精树的二级分枝也沿时间向上展开，避免所有方向挤在一个平面上。
        const age = j / (k - 1)
        tip.y = center.y - 1.47 + age * 2.72
        tip.x *= 1.18 - age * .52
        tip.z *= 1.18 - age * .52
      }
      if (k) anchors.set(part.id, tip)
      const growth = Math.log1p(part.recent) / Math.log1p(ACTIVE_DAYS)
      const foliageSize = size * (k <= 1 ? 1.11 : .96) * (.9 + .18 * growth)
      const count = Math.ceil(budget * (.62 + .62 * growth + .045 * maturity) * (part.quiet ? .73 : 1))
      foliage(group, assets, part, limb.getPointAt(.39 + .31 * j / parts.length), tip, foliageSize, count, width * .47)
    }
  }
  return { group, anchors, attachments, assets }
}
