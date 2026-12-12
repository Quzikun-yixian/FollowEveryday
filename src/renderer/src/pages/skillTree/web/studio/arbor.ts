import {
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  Vector3,
  type Texture
} from 'three'
import { seeded } from '../../../../mock/data'
import { ACTIVE_DAYS } from '../../../../mock/skillDiscovery'
import type { Index, Item } from '../projection'
import { leafCloud, type Blades } from './botany'
import { species, type Species } from './styles'

const vec = (x: number, y: number, z: number) => new Vector3(x, y, z)
const radial = (a: number, r: number, y: number) => vec(Math.cos(a) * r, y, Math.sin(a) * r)
const tau = 2 * Math.PI
const byAge = (a: Item, b: Item) => a.node.emerged.localeCompare(b.node.emerged) || a.id.localeCompare(b.id)
type Assets = { bark: Texture; leaves: Blades; time: { value: number }; skin: Species }

// Curved tapered tubes share an indexed mesh per selectable branch. Extra ribs at
// the root flare and arc-length UVs keep the grooves continuous at each bend.
class Wood {
  private pos: number[] = []
  private uv: number[] = []
  private indices: number[] = []
  private tint: number[] = []
  private random: () => number
  constructor(
    private id: string,
    private assets: Assets
  ) {
    this.random = seeded('wood:' + id)
  }
  grow(path: Vector3[], radius: number, end: number, sides = 10) {
    const curve = new CatmullRomCurve3(path)
    const steps = path.length * (sides > 14 ? 4 : 2)
    const frames = curve.computeFrenetFrames(steps, false)
    const v = this.random(),
      twist = this.random() * 1.6 - 0.45
    const length = curve.getLength()
    for (let i = 0; i <= steps; i++) {
      const t = i / steps,
        p = curve.getPointAt(t)
      const thick = radius * (1 - t) ** 1.05 + end * t
      const flare = sides > 32 ? 0.74 * Math.exp(-t * 16) : 0.12 * Math.exp(-t * 15)
      for (let j = 0; j <= sides; j++) {
        const a = (j * tau) / sides + t * twist + Math.sin(t * 9) * 0.06
        const rib = Math.cos(a * 7 + v + t * 4)
        const r = thick * (1 + flare * (1 + 0.48 * rib) + 0.045 * rib + 0.045 * Math.sin(a * 3 + t * 9))
        const q = p
          .clone()
          .addScaledVector(frames.normals[i], r * Math.cos(a))
          .addScaledVector(frames.binormals[i], r * Math.sin(a))
        const k = this.pos.length / 3
        this.pos.push(q.x, q.y, q.z)
        this.uv.push(j / sides, v + (t * length) / (1 + radius * 5))
        const light =
          (0.84 + rib * 0.105 + 0.09 * Math.cos(3 * a) + 0.09 * t) *
          (0.58 + 0.42 * Math.min(1, Math.max(0, q.y * 0.9)))
        this.tint.push(light, light, light)
        if (j && i) {
          const b = k - sides - 1
          this.indices.push(b - 1, b, k, b - 1, k, k - 1)
        }
      }
    }
    return curve
  }

  // Short terminal twigs connecting each rosette to its parent spray.
  sprig(p: Vector3, q: Vector3) {
    const tangent = q.clone().sub(p).normalize()
    const width = tangent
      .clone()
      .cross(vec(0, 1, 0))
      .normalize()
      .multiplyScalar(0.012)
    const k = this.pos.length / 3
    for (const t of [-1, 1]) this.pos.push(p.x + t * width.x, p.y, p.z + t * width.z)
    this.pos.push(q.x, q.y, q.z)
    this.indices.push(k, k + 1, k + 2)
    this.uv.push(0, 0, 0.02, 0, 0, 0.12)
    this.tint.push(0.7, 0.8, 0.7, 0.7, 0.8, 0.7, 1, 1, 1)
  }
  mesh() {
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute(this.pos, 3))
    g.setAttribute('uv', new Float32BufferAttribute(this.uv, 2))
    g.setAttribute('color', new Float32BufferAttribute(this.tint, 3))
    g.setIndex(this.indices)
    g.computeVertexNormals()
    const mesh = new Mesh(
      g,
      new MeshStandardMaterial({
        vertexColors: true,
        side: DoubleSide,
        color: species[this.assets.skin].bark,
        roughness: 0.93,
        map: this.assets.bark,
        bumpMap: this.assets.bark,
        bumpScale: this.id ? 0.042 : 0.085
      })
    )
    mesh.name = this.id
    mesh.castShadow = mesh.receiveShadow = true
    return mesh
  }
}

function crown(
  group: Group,
  assets: Assets,
  item: Item,
  base: Vector3,
  center: Vector3,
  extent: number,
  count: number,
  radius: number
) {
  const { skin, leaves, time } = assets
  const wood = new Wood(item.id, assets)
  const style = species[skin]
  const drape = skin === 'wisteria'
  const blossom = skin === 'cherry'
  const rand = seeded('crown-leaves:' + item.id)
  const cloud = leafCloud(item.id, count, leaves, time, drape ? 0.64 : skin === 'oak' ? 0.8 : 1.06)
  const dark = new Color(item.quiet ? '#985522' : style.shade)
  const light = new Color(item.quiet ? '#ffd847' : style.sun)
  const mid = new Color(item.quiet ? '#ed9a1e' : style.half)
  const joint = base
    .clone()
    .lerp(center, 0.54)
    .add(radial(rand() * tau, 0.13, -0.08))
  const stem = wood.grow([base, joint, center], radius, 0.018)
  const sprays = Math.min(count, Math.ceil(13 + extent * 6))
  const offset = rand() * tau
  for (let j = 0; j < sprays; j++) {
    const angle = offset + j * 2.39996
    const dist = Math.sqrt((j + 0.25) / sprays)
    const inner = j % 4 === 3
    const lift = inner ? 0.27 + rand() * 0.45 : 0.74 - dist * dist + (rand() - 0.5) * 0.48
    const pivot = inner ? joint : center
    const tip = pivot.clone().add(radial(angle, dist * extent * (0.82 + rand() * 0.29), lift * extent))
    const origin = stem.getPointAt(inner ? 0.32 : 0.54 + dist * 0.13)
    const elbow = origin
      .clone()
      .lerp(tip, 0.66)
      .add(radial(angle + 1.6, 0.14, -0.12))
    wood.grow([origin, elbow, tip], 0.026 * extent, 0.006, 5)
    const num = Math.ceil((count - j) / sprays)
    const branches = Math.ceil(num / 10)
    const exposure = 0.43 + lift * 0.51 + (rand() - 0.5) * 0.26 - Math.cos(angle) * 0.09 - (inner ? 0.18 : 0)
    for (let k = 0; k < branches; k++) {
      const a = k * 2.4 + angle * 0.7
      const droop = drape && !inner && dist > 0.54 && k % 3 === 1
      const d = Math.sqrt((k + 0.5) / branches)
      const rise = droop ? -0.64 - rand() * 0.57 : 0.48 - d * d * 0.63 + (rand() - 0.5) * 0.49
      const end = tip.clone().add(radial(a, (0.35 + rand() * 0.29) * extent * d, rise * extent))
      wood.sprig(tip, end)
      for (let l = k; l < num; l += branches) {
        const f = (l + rand() * 0.8) / num
        const p = tip.clone().lerp(end, droop ? f : 0.14 + 0.86 * f)
        const hue = Math.max(0, Math.min(1, exposure + (p.y - tip.y) * 0.46 + (rand() - 0.5) * 0.28))
        const color = hue < 0.55 ? dark.clone().lerp(mid, hue / 0.55) : mid.clone().lerp(light, (hue - 0.55) / 0.45)
        if (droop && !item.quiet) color.set('#ac61ff').lerp(new Color('#ffe5ff'), f)
        color.multiplyScalar(0.7 + 0.48 * rand())
        const az = a + l * 2.4
        const len = (0.14 + rand() * 0.16) * Math.min(1.36, 0.65 + extent * 0.38) * (blossom ? 0.85 : 1)
        cloud.put(
          p,
          az,
          droop ? 2.45 : 0.53 + rand() * 1.36 - 0.42 * rise,
          rand() * 1.8 - 0.9,
          droop ? len * (1.32 - f * 0.53) : len,
          color
        )
      }
    }
  }
  group.add(wood.mesh(), cloud.mesh)
}

// Branch ranks, visibility and quiet state come exclusively from the live index.
// All skins use the same identifiers and attachment order, including pots.
export function cultivate(index: Index, assets: Assets) {
  const group = new Group()
  const anchors = new Map<string, Vector3>()
  const attachments = new Map<string, Vector3>()
  const roots = [...index.roots].sort(byAge)
  const n = roots.length,
    pot = index.bonsai
  const style = species[assets.skin]
  const trunk = new Wood('', assets)
  const scale = pot ? 0.74 : 1
  const radius = (n ? 0.565 : 0.16) * style.girth * scale
  const h = !n
    ? 2.1
    : (pot ? 4.62 : n === 1 ? 6.95 : 8.45 + Math.min(1.9, Math.max(0, n - 6) * 0.23)) * style.height
  const bend = pot ? 2.15 : assets.skin === 'cherry' ? 1.45 : 1
  const spine = trunk.grow(
    [
      vec(0, -0.13, 0),
      vec(-0.13 * bend, 0.12 * h, 0.04),
      vec(0.045, 0.21 * h, -0.09),
      vec(0.19 * bend, 0.305 * h, -0.05),
      vec(-0.12 * bend, 0.43 * h, 0.135),
      vec(-0.24 * bend, 0.54 * h, 0.23),
      vec(0.025, 0.68 * h, -0.02),
      vec(0.22 * bend, 0.8 * h, 0.03),
      vec(-0.13, h, -0.02)
    ],
    radius,
    0.052,
    48
  )
  if (n)
    for (let i = 0; i < 10; i++) {
      const a = i * 2.4
      const r = (1.62 + 0.47 * Math.sin(a * 8)) * scale
      trunk.grow(
        [
          vec(-0.065, 0.76 * scale, 0),
          radial(a, 0.42 * scale, 0.36 * scale),
          radial(a + 0.13, r * 0.57, 0.18 * scale),
          radial(a - 0.085, r * 0.79, 0.095 * scale),
          radial(a + 0.2, r, -0.09)
        ],
        (0.26 + 0.063 * Math.sin(a * 3)) * scale,
        0.018,
        12
      )
    }
  group.add(trunk.mesh())
  if (!n) {
    const bud = leafCloud('', 6, assets.leaves, assets.time, 0.78)
    for (let i = 0; i < 6; i++)
      bud.put(spine.getPointAt(0.87 + i * 0.024), i * 2.4, 1.1, 0, 0.66, new Color('#abe644'))
    group.add(bud.mesh)
  }
  const total = roots.reduce((s, r) => s + Math.max(r.children.length, 1), 0)
  const leafBudget = Math.min(pot ? 4600 : 5350, 23800 / Math.max(total, 1))
  const sides = roots.map((root) => (seeded('crown:' + root.id)() > 0.5 ? -1 : 1))
  for (const [i, root] of roots.entries()) {
    const directions = root.children.map((id) => index.byId.get(id)!).sort(byAge)
    const k = directions.length
    const t = n === 1 ? 0.5 : i / (n - 1)
    const base = spine.getPointAt(pot ? 0.32 : 0.245 + t * 0.55)
    attachments.set(root.id, base)
    const depth = Math.log2(1 + root.node.xp / ACTIVE_DAYS)
    const vigor = Math.log1p(root.recent) / Math.log1p(ACTIVE_DAYS) + 0.33 * Math.log2(1 + k) + 0.065 * depth
    const angle = (sides[i] < 0 ? Math.PI : 0) + Math.sin(i * 2.05 - 0.28) * 0.86
    const length = n <= 1 ? 0.27 : (2.83 + 0.22 * vigor) * (1 - 0.78 * t ** 2) * style.width
    const center = radial(
      angle,
      length,
      pot
        ? 4.48
        : n === 1
          ? h
          : (4.2 + t * (n === 2 ? 3.25 : 4.58) + Math.min(2, Math.max(0, n - 6) * 0.25) * t) * style.height
    )
    if (n === 2) center.x = i ? 0.7 : -2.53
    if (!pot && n > 2) {
      if (assets.skin === 'cherry') center.y += 0.57 * (1 - t)
      if (assets.skin === 'ginkgo') center.x *= 1.12 - 0.42 * t
      if (assets.skin === 'maple') center.x += 0.31 * Math.sin(5 * t)
    }
    anchors.set(root.id, center)
    const wood = new Wood(root.id, assets)
    const joint = base
      .clone()
      .lerp(center, 0.69)
      .add(radial(angle + 1.6, 0.2, -0.48))
    const elbow = base
      .clone()
      .lerp(joint, 0.32)
      .add(radial(angle - 1.6, 0.17, 0.22))
    const thickness = (0.158 + 0.047 * vigor) * (1 - 0.39 * t) * style.girth
    const limb = n === 1 ? spine : wood.grow([base, elbow, joint, center], thickness, 0.034, 18)
    if (n > 1) group.add(wood.mesh())
    const parts = k ? directions : [root]
    const breadth = pot ? 1.42 : n < 3 ? (k > 2 ? 1.25 : 1.56) : n < 5 ? 1.24 : 1.2
    const size =
      breadth *
      (assets.skin === 'cherry' ? 1.075 : assets.skin === 'ginkgo' ? 0.925 : 1) *
      Math.min(1.31, 0.91 + vigor * 0.2) *
      Math.min(1, (13 / total) ** 0.27)
    for (const [j, part] of parts.entries()) {
      const a = angle + j * 2.4 + 0.32
      const rise = k > 1 ? Math.cos(2.4 * j + 0.54 * i) * size * 0.29 : 0
      const spread = k <= 1 ? 0 : (k === 2 ? 0.73 : n < 3 ? 1.25 : 0.98) * size
      const tip = center.clone().add(radial(a, spread, rise))
      if (k > 2 && n < 3) {
        const rank = j / (k - 1)
        tip.y = center.y + (rank - 0.56) * (pot ? 1.74 : 2.53)
        tip.x *= 1.19 - rank * 0.62
        tip.z *= 1.19 - rank * 0.62
      }
      if (k) anchors.set(part.id, tip)
      const activity = Math.log1p(part.recent) / Math.log1p(ACTIVE_DAYS)
      const count = Math.ceil(leafBudget * (0.66 + 0.6 * activity + 0.037 * depth) * (part.quiet ? 0.69 : 1))
      const start = limb.getPointAt(n === 1 ? 0.57 + (0.18 * j) / parts.length : 0.53 + 0.16 * Math.cos(a - angle))
      crown(
        group,
        assets,
        part,
        start,
        tip,
        size * (k <= 1 ? 1.16 : 0.985) * (0.94 + activity * 0.14),
        count,
        thickness * 0.52
      )
    }
  }
  return { group, anchors, attachments }
}
