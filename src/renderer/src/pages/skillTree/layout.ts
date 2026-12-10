// 技能树的径向整洁布局
// 不做力导向：以虚拟中心为根，360° 按子树的叶子数分配角度，半径按层数递增，
// 子节点顺序固定（born 升序 → id），结构变化时只有真正变动的部分会移动。
import type { SkillLinkKind, SkillNode, SkillTree } from '../../../../shared/types'
import { skillLevel } from '../../../../shared/types'

/** 领域配色，按领域序号取 */
export const DOMAIN_COLORS = ['#b5432a', '#3d6b5e', '#8a6d2f', '#4a5d8a', '#7a4a6b', '#3f7a52']
/** 中心到第一层的距离，之后每深一层加这么多 */
const R0 = 112
const R_STEP = 108
/** 三级叶子的基准长度，乘以等级缩放得到实际长度 */
export const LEAF_LEN = 54
/** 一级「破土的芽」的小叶长度 */
export const SPROUT_LEN = 19
const LEVEL_SCALE: Record<number, number> = { 1: 0, 2: 0.72, 3: 0.8, 4: 1, 5: 1.22 }
/** 叶片的底色：向所属领域色偏一点，一眼能分清哪几枝是一家 */
const LEAF_BASE: [number, number, number] = [96, 136, 78]

export interface LabelBox {
  x0: number
  y0: number
  x1: number
  y1: number
}

export interface LabelPlacement {
  x: number
  y: number
  anchor: 'start' | 'end' | 'middle'
  w: number
  box: LabelBox
}

export interface LayoutNode {
  id: string
  node: SkillNode
  /** 1 = 领域，2 = 方向，3 起 = 技能 */
  depth: number
  x: number
  y: number
  angle: number
  ux: number
  uy: number
  domainId: string
  color: string
  level: number
  scale: number
  parentId: string | null
  children: string[]
  order: number
  /** 标签避让时向外推的距离 */
  extra: number
  label: LabelPlacement
  leaf: { fill: string; fillHi: string; fillSel: string; stroke: string }
}

export interface LayoutLink {
  id: string
  from: string
  to: string
  kind: SkillLinkKind
  note?: string
  d: string
  mx: number
  my: number
  /** 备注上下错开的距离 */
  noteDy: number
}

export interface TreeLayout {
  nodes: LayoutNode[]
  byId: Map<string, LayoutNode>
  links: LayoutLink[]
  /** 每层一圈年轮的半径 */
  rings: number[]
  paperR: number
  /** 纸面与标签一起的边界，适配容器时用它 */
  bounds: { minX: number; minY: number; maxX: number; maxY: number }
  maxDepth: number
  leafCounts: Map<string, number>
}

/** 估算文字宽度：中日韩字符按全宽，其余按半宽 */
export function estimateWidth(text: string, cjk: number, latin: number): number {
  let w = 0
  for (const ch of text) w += ch.charCodeAt(0) > 0x2e7f ? cjk : latin
  return w
}

/** 叶子形状：叶柄在 (0,0)，叶尖在 (0,-L) */
export function leafPath(L: number): string {
  const w = L * 0.32
  const f = (v: number): number => Math.round(v * 100) / 100
  return `M 0 0 C ${f(-w * 0.92)} ${f(-L * 0.2)}, ${f(-w)} ${f(-L * 0.56)}, 0 ${f(-L)} C ${f(w)} ${f(-L * 0.56)}, ${f(w * 0.92)} ${f(-L * 0.2)}, 0 0 Z`
}

const hexRgb = (hex: string): [number, number, number] => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16)
]
const mix = (a: [number, number, number], b: [number, number, number], t: number): [number, number, number] => [
  Math.round(a[0] + (b[0] - a[0]) * t),
  Math.round(a[1] + (b[1] - a[1]) * t),
  Math.round(a[2] + (b[2] - a[2]) * t)
]
const rgb = (c: [number, number, number]): string => `rgb(${c[0]},${c[1]},${c[2]})`
const BLACK: [number, number, number] = [0, 0, 0]
const WHITE: [number, number, number] = [255, 255, 255]

function leafColors(domainColor: string): LayoutNode['leaf'] {
  const fill = mix(LEAF_BASE, hexRgb(domainColor), 0.26)
  return {
    fill: rgb(fill),
    fillHi: rgb(mix(fill, WHITE, 0.18)),
    fillSel: rgb(mix(fill, BLACK, 0.12)),
    stroke: rgb(mix(fill, BLACK, 0.36))
  }
}

function labelGap(n: LayoutNode): number {
  if (n.depth === 1) return 34
  if (n.depth === 2) return 15
  if (n.level === 1) return SPROUT_LEN + 11
  return LEAF_LEN * n.scale + 8
}

/** 叶子（或芽）是斜着长的：用一个圆把它占的范围框住，center 是圆心到节点的距离 */
function leafReach(n: LayoutNode): { center: number; r: number } | null {
  if (n.depth < 3) return null
  const len = n.level === 1 ? SPROUT_LEN : LEAF_LEN * n.scale
  return { center: len * 0.5, r: len * 0.5 + 3 }
}

function placeLabel(n: LayoutNode): void {
  const isDomain = n.depth === 1
  const w = estimateWidth(n.node.name, isDomain ? 14.5 : 13, isDomain ? 7.8 : 7.1) + (isDomain ? 10 : 6)
  const gap = labelGap(n)
  // 标签画在节点 <g> 里，坐标是相对节点的；box 用绝对坐标，方便算边界与避让
  const px = n.ux * (gap + n.extra)
  const py = n.uy * (gap + n.extra)
  const vertical = Math.abs(n.ux) < 0.2
  const reach = leafReach(n)
  const cx = reach ? n.ux * reach.center : 0
  const cy = reach ? n.uy * reach.center : 0
  let x: number
  let y: number
  let anchor: LabelPlacement['anchor']
  if (!vertical) {
    anchor = n.ux > 0 ? 'start' : 'end'
    x = px
    y = py + 4
    // 标签是水平摆放的，叶子却斜着长：要从叶子占据的圆外面再起笔，免得头一个字压在叶尖上
    if (reach) {
      const dy = y - cy
      if (Math.abs(dy) < reach.r) {
        const dx = Math.sqrt(reach.r * reach.r - dy * dy)
        x = anchor === 'start' ? Math.max(x, cx + dx + 4) : Math.min(x, cx - dx - 4)
      }
    }
  } else {
    anchor = 'middle'
    x = px
    y = n.uy < 0 ? py - 2 : py + 12
    if (reach) y = n.uy < 0 ? Math.min(y, cy - reach.r - 8) : Math.max(y, cy + reach.r + 12)
  }
  const x0 = anchor === 'start' ? x : anchor === 'end' ? x - w : x - w / 2
  n.label = {
    x,
    y,
    anchor,
    w,
    box: { x0: n.x + x0, y0: n.y + y - 12, x1: n.x + x0 + w, y1: n.y + y + 5 }
  }
}

/** 同层相邻标签打架时，把层级更深（或更靠后）的一方沿径向向外推，直到互不压字 */
function resolveLabels(nodes: LayoutNode[]): void {
  const pad = 2
  for (let iter = 0; iter < 34; iter++) {
    let moved = false
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i]
        const b = nodes[j]
        const A = a.label.box
        const B = b.label.box
        const hit = A.x0 - pad < B.x1 && B.x0 - pad < A.x1 && A.y0 - pad < B.y1 && B.y0 - pad < A.y1
        if (!hit) continue
        const target = a.depth === b.depth ? (a.order > b.order ? a : b) : a.depth > b.depth ? a : b
        target.extra += 9
        placeLabel(target)
        moved = true
      }
    }
    if (!moved) break
  }
}

/** Catmull-Rom 折线 → 三次贝塞尔，让关系线贴着树枝平滑地走 */
function smoothPath(pts: { x: number; y: number }[]): string {
  const f = (v: number): number => Math.round(v * 100) / 100
  if (pts.length < 2) return ''
  if (pts.length === 2) return `M ${f(pts[0].x)} ${f(pts[0].y)} L ${f(pts[1].x)} ${f(pts[1].y)}`
  const d: string[] = [`M ${f(pts[0].x)} ${f(pts[0].y)}`]
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i]
    const p1 = pts[i]
    const p2 = pts[i + 1]
    const p3 = pts[i + 2] ?? p2
    d.push(
      `C ${f(p1.x + (p2.x - p0.x) / 6)} ${f(p1.y + (p2.y - p0.y) / 6)} ${f(p2.x - (p3.x - p1.x) / 6)} ${f(p2.y - (p3.y - p1.y) / 6)} ${f(p2.x)} ${f(p2.y)}`
    )
  }
  return d.join(' ')
}

export function buildLayout(tree: SkillTree): TreeLayout {
  const all = new Map(tree.nodes.map((n) => [n.id, n]))
  const visible = tree.nodes.filter((n) => !n.archived)
  const visIds = new Set(visible.map((n) => n.id))

  // 显示用父节点：上级被修剪后，挂到最近还看得见的祖先上，避免叶子凭空消失
  const parentOf = new Map<string, string | null>()
  for (const n of visible) {
    let p = n.parentId
    while (p && !visIds.has(p)) p = all.get(p)?.parentId ?? null
    parentOf.set(n.id, p)
  }

  const kids = new Map<string, string[]>()
  const roots: string[] = []
  for (const n of visible) {
    const p = parentOf.get(n.id) ?? null
    if (p) {
      const arr = kids.get(p) ?? []
      arr.push(n.id)
      kids.set(p, arr)
    } else {
      roots.push(n.id)
    }
  }
  const sortIds = (ids: string[]): void => {
    ids.sort((a, b) => {
      const na = all.get(a)!
      const nb = all.get(b)!
      return na.born.localeCompare(nb.born) || a.localeCompare(b)
    })
  }
  sortIds(roots)
  for (const arr of kids.values()) sortIds(arr)

  // 叶子数：没有子节点的记 1，用于按比例分角度
  const leafCounts = new Map<string, number>()
  const countLeaves = (id: string): number => {
    const c = kids.get(id)
    if (!c || c.length === 0) {
      leafCounts.set(id, 1)
      return 1
    }
    let sum = 0
    for (const k of c) sum += countLeaves(k)
    leafCounts.set(id, sum)
    return sum
  }
  const totalLeaves = roots.reduce((s, r) => s + countLeaves(r), 0)

  const depthOf = new Map<string, number>()
  const domainOf = new Map<string, string>()
  const walk = (id: string, depth: number, domain: string): void => {
    depthOf.set(id, depth)
    domainOf.set(id, domain)
    for (const k of kids.get(id) ?? []) walk(k, depth + 1, domain)
  }
  roots.forEach((r) => walk(r, 1, r))

  // 角度：从正上方起顺时针，按叶子数分份，节点取自己跨度的中点
  const angleOf = new Map<string, number>()
  const assign = (id: string, a0: number, a1: number): void => {
    angleOf.set(id, (a0 + a1) / 2)
    const c = kids.get(id)
    if (!c || c.length === 0) return
    const tot = c.reduce((s, k) => s + leafCounts.get(k)!, 0)
    let cur = a0
    for (const k of c) {
      const span = ((a1 - a0) * leafCounts.get(k)!) / tot
      assign(k, cur, cur + span)
      cur += span
    }
  }
  let cursor = -Math.PI / 2
  for (const r of roots) {
    const span = (2 * Math.PI * leafCounts.get(r)!) / totalLeaves
    assign(r, cursor, cursor + span)
    cursor += span
  }

  const raw: LayoutNode[] = visible.map((node) => {
    const depth = depthOf.get(node.id)!
    const angle = angleOf.get(node.id)!
    const r = R0 + (depth - 1) * R_STEP
    const domainId = domainOf.get(node.id)!
    const level = skillLevel(node.xp)
    const color = DOMAIN_COLORS[roots.indexOf(domainId) % DOMAIN_COLORS.length]
    return {
      id: node.id,
      node,
      depth,
      x: Math.cos(angle) * r,
      y: Math.sin(angle) * r,
      angle,
      ux: Math.cos(angle),
      uy: Math.sin(angle),
      domainId,
      color,
      level,
      scale: LEVEL_SCALE[level] ?? 1,
      parentId: parentOf.get(node.id) ?? null,
      children: kids.get(node.id) ?? [],
      order: 0,
      extra: 0,
      label: { x: 0, y: 0, anchor: 'middle', w: 0, box: { x0: 0, y0: 0, x1: 0, y1: 0 } },
      leaf: leafColors(color)
    }
  })
  raw.sort((a, b) => a.depth - b.depth || a.angle - b.angle)
  raw.forEach((n, i) => {
    n.order = i
  })
  for (const n of raw) placeLabel(n)
  resolveLabels(raw)

  const maxDepth = raw.reduce((m, n) => Math.max(m, n.depth), 1)
  const rings = Array.from({ length: maxDepth }, (_, i) => R0 + i * R_STEP)

  // 内容边界：所有节点、叶子与标签
  let minX = -R0
  let maxX = R0
  let minY = -R0
  let maxY = R0
  for (const n of raw) {
    const b = n.label.box
    minX = Math.min(minX, b.x0)
    maxX = Math.max(maxX, b.x1)
    minY = Math.min(minY, b.y0)
    maxY = Math.max(maxY, b.y1)
  }
  const halfH = Math.max(-minY, maxY)
  const maxNodeR = R0 + (maxDepth - 1) * R_STEP
  // 圆形纸面：至少容下最外层枝叶，并包住上下方向的标签
  const paperR = Math.max(maxNodeR + 52, halfH + 16)
  const bounds = {
    minX: Math.min(-paperR, minX - 10),
    maxX: Math.max(paperR, maxX + 10),
    minY: Math.min(-paperR, minY - 10),
    maxY: Math.max(paperR, maxY + 10)
  }

  const byId = new Map(raw.map((n) => [n.id, n]))
  const f = (v: number): number => Math.round(v * 100) / 100

  /** 自己 → … → 根 的祖先链 */
  const chainOf = (id: string): string[] => {
    const out: string[] = []
    const guard = new Set<string>()
    let cur: string | undefined = id
    while (cur && !guard.has(cur)) {
      guard.add(cur)
      out.push(cur)
      cur = byId.get(cur)?.parentId ?? undefined
    }
    return out
  }

  const links: LayoutLink[] = []
  for (const l of tree.links) {
    const a = byId.get(l.from)
    const b = byId.get(l.to)
    if (!a || !b) continue
    const ca = chainOf(l.from)
    const cb = chainOf(l.to)
    const posB = new Map(cb.map((id, i) => [id, i]))
    let lca: string | null = null
    let ia = 0
    for (let i = 0; i < ca.length; i++) {
      if (posB.has(ca[i])) {
        lca = ca[i]
        ia = i
        break
      }
    }
    const pts: { x: number; y: number }[] = []
    if (lca) {
      for (let i = 0; i <= ia; i++) pts.push(byId.get(ca[i])!)
      const ib = posB.get(lca)!
      for (let i = ib - 1; i >= 0; i--) pts.push(byId.get(cb[i])!)
    } else {
      // 跨领域：先沿 A 的枝回到领域，再从两个领域之间穿过去，接上 B 的枝
      for (const id of ca) pts.push(byId.get(id)!)
      const ra = byId.get(ca[ca.length - 1])!
      const rb = byId.get(cb[cb.length - 1])!
      let da = rb.angle - ra.angle
      while (da > Math.PI) da -= Math.PI * 2
      while (da < -Math.PI) da += Math.PI * 2
      const mid = ra.angle + da / 2
      pts.push({ x: Math.cos(mid) * 62, y: Math.sin(mid) * 62 })
      for (const id of [...cb].reverse()) pts.push(byId.get(id)!)
    }
    // 两端收一点，别压在节点脸上
    const shrink = (p: { x: number; y: number }, q: { x: number; y: number }, d: number) => {
      const len = Math.hypot(q.x - p.x, q.y - p.y)
      if (len <= d) return { x: p.x, y: p.y }
      const t = d / len
      return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t }
    }
    if (pts.length > 2) {
      pts[0] = shrink(pts[0], pts[1], 12)
      pts[pts.length - 1] = shrink(pts[pts.length - 1], pts[pts.length - 2], 14)
    }
    const m1 = pts[Math.floor((pts.length - 1) / 2)]
    const m2 = pts[Math.ceil((pts.length - 1) / 2)]
    // 备注挂在靠目标一端：中点往往落在领域枢纽上，那里最挤
    let total = 0
    const segLen: number[] = []
    for (let i = 1; i < pts.length; i++) {
      const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y)
      segLen.push(d)
      total += d
    }
    let want = total * 0.74
    let anchor = { x: (m1.x + m2.x) / 2, y: (m1.y + m2.y) / 2 }
    for (let i = 0; i < segLen.length; i++) {
      if (want <= segLen[i]) {
        const t = segLen[i] > 0 ? want / segLen[i] : 0
        anchor = {
          x: pts[i].x + (pts[i + 1].x - pts[i].x) * t,
          y: pts[i].y + (pts[i + 1].y - pts[i].y) * t
        }
        break
      }
      want -= segLen[i]
    }
    links.push({
      id: l.id,
      from: l.from,
      to: l.to,
      kind: l.kind,
      note: l.note,
      d: smoothPath(pts),
      mx: anchor.x,
      my: anchor.y,
      noteDy: 0
    })
  }

  // 备注避让：中点挨得近的备注上下错开，免得叠成一团
  const noted = links.filter((l) => l.note)
  for (let i = 0; i < noted.length; i++) {
    for (let j = 0; j < i; j++) {
      const a = noted[j]
      const b = noted[i]
      if (Math.abs(a.mx - b.mx) < 120 && Math.abs(a.my - b.my) < 28) b.noteDy = Math.max(b.noteDy, a.noteDy + 21)
    }
  }

  return { nodes: raw, byId, links, rings, paperR, bounds, maxDepth, leafCounts }
}

/** 从领域到自己的路径（含自己） */
export function pathToRoot(layout: TreeLayout, id: string): string[] {
  const out: string[] = []
  const guard = new Set<string>()
  let cur: string | undefined = id
  while (cur && !guard.has(cur)) {
    guard.add(cur)
    out.unshift(cur)
    cur = layout.byId.get(cur)?.parentId ?? undefined
  }
  return out
}

/** 所有后代，用于「换个上级」时排除 */
export function descendantsOf(layout: TreeLayout, id: string): Set<string> {
  const out = new Set<string>()
  const stack = [...(layout.byId.get(id)?.children ?? [])]
  while (stack.length) {
    const cur = stack.pop()!
    if (out.has(cur)) continue
    out.add(cur)
    stack.push(...(layout.byId.get(cur)?.children ?? []))
  }
  return out
}

/** 从父到子的枝条：控制点沿父节点的径向外拉 */
export function branchPath(from: { x: number; y: number }, to: { x: number; y: number }): string {
  const fromR = Math.hypot(from.x, from.y)
  const toR = Math.hypot(to.x, to.y)
  const refR = fromR > 0 ? fromR : toR
  const ux = refR > 0 ? from.x / refR : 0
  const uy = refR > 0 ? from.y / refR : 0
  const d = Math.hypot(to.x - from.x, to.y - from.y)
  const cx = from.x + ux * d * 0.5
  const cy = from.y + uy * d * 0.5
  const f = (v: number): number => Math.round(v * 100) / 100
  return `M ${f(from.x)} ${f(from.y)} Q ${f(cx)} ${f(cy)} ${f(to.x)} ${f(to.y)}`
}
