// 技能树的径向整洁布局
// 不做力导向：以虚拟中心为根，360° 按子树的叶子数分配角度，半径按层数递增，
// 子节点顺序固定（born 升序 → id），结构变化时只有真正变动的部分会移动。
import type { SkillNode, SkillTree } from '../../../../shared/types'
import { skillLevel } from '../../../../shared/types'

/** 领域配色，按领域序号取（12 色，避免 8–12 个领域时撞色） */
const DOMAIN_COLORS = ['#4a7457', '#a3624e', '#967135', '#4c7485', '#7f6080', '#747848', '#3c7a7c', '#9c5a74',
  '#5f6f2e', '#2f6b8f', '#b07a2a', '#6b4f8a']
/** 中心到第一层的距离，之后每深一层加这么多 */
const R0 = 102
const R_STEP = 91
/** 三级叶子的基准长度，乘以等级缩放得到实际长度 */
export const LEAF_LEN = 39
/** 一级「破土的芽」的小叶长度 */
export const SPROUT_LEN = 17
const LEVEL_SCALE: Record<number, number> = { 1: 0, 2: 0.72, 3: 0.8, 4: 1, 5: 1.22 }
/** 叶片的底色：向所属领域色偏一点，一眼能分清哪几枝是一家 */
const LEAF_BASE: [number, number, number] = [120, 153, 99]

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

export interface TreeLayout {
  nodes: LayoutNode[]
  byId: Map<string, LayoutNode>
  /** 层级参考环 */
  rings: number[]
  /** 树与标签的可见边界 */
  bounds: { minX: number; minY: number; maxX: number; maxY: number }
  leafCounts: Map<string, number>
}

/** 估算文字宽度：中日韩字符按全宽，其余按半宽 */
function estimateWidth(text: string, cjk: number, latin: number): number {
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
  const fill = mix(LEAF_BASE, hexRgb(domainColor), 0.62)
  return {
    fill: rgb(fill),
    fillHi: rgb(mix(fill, WHITE, 0.18)),
    fillSel: rgb(mix(fill, BLACK, 0.12)),
    stroke: rgb(mix(fill, BLACK, 0.36))
  }
}

function labelGap(n: LayoutNode): number {
  if (n.depth === 1) return 28
  if (n.children.length) return 15
  if (n.level === 1) return SPROUT_LEN + 11
  return LEAF_LEN * n.scale + 8
}

/** 叶子（或芽）是斜着长的：用一个圆把它占的范围框住，center 是圆心到节点的距离 */
function leafReach(n: LayoutNode): { center: number; r: number } | null {
  if (n.depth === 1 || n.children.length) return null
  const len = n.level === 1 ? SPROUT_LEN : LEAF_LEN * n.scale
  return { center: len * 0.5, r: len * 0.5 + 3 }
}

function placeLabel(n: LayoutNode): void {
  const isDomain = n.depth === 1
  const w = estimateWidth(n.node.name, isDomain ? 17 : 15, isDomain ? 9.4 : 8.5) + 6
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
    y = py + (n.children.length && !isDomain ? (n.uy < 0 ? -7 : 15) : 4)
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
    box: { x0: n.x + x0, y0: n.y + y - 16, x1: n.x + x0 + w, y1: n.y + y + 5 }
  }
}

function boxHitsCircle(b: LabelBox, cx: number, cy: number, r: number): boolean {
  const nx = Math.max(b.x0, Math.min(cx, b.x1))
  const ny = Math.max(b.y0, Math.min(cy, b.y1))
  const dx = cx - nx
  const dy = cy - ny
  return dx * dx + dy * dy < r * r
}

function boxHitsBox(a: LabelBox, b: LabelBox, pad = 2): boolean {
  return a.x0 - pad < b.x1 && b.x0 - pad < a.x1 && a.y0 - pad < b.y1 && b.y0 - pad < a.y1
}

function nodeClearRadius(n: LayoutNode): number {
  if (n.depth === 1) return 22
  if (n.children.length) return 11
  return 10
}

/** 防止领域/方向标签横穿压到子节点圆点或邻近叶子柄 */
function avoidNodeCircles(nodes: LayoutNode[]): void {
  const setRel = (n: LayoutNode, x: number, y: number, anchor: LabelPlacement['anchor']): LabelPlacement => {
    const w = n.label.w
    const x0 = anchor === 'start' ? x : anchor === 'end' ? x - w : x - w / 2
    return {
      x,
      y,
      anchor,
      w,
      box: { x0: n.x + x0, y0: n.y + y - 16, x1: n.x + x0 + w, y1: n.y + y + 5 }
    }
  }
  const hasCircleHit = (n: LayoutNode, box: LabelBox): boolean => {
    // 中心根圆也避开
    if (boxHitsCircle(box, 0, 0, 34)) return true
    for (const o of nodes) {
      if (o.id === n.id) continue
      if (boxHitsCircle(box, o.x, o.y, nodeClearRadius(o))) return true
    }
    return false
  }
  const hasLabelHit = (n: LayoutNode, box: LabelBox): boolean => {
    for (const o of nodes) {
      if (o.id === n.id) continue
      if (boxHitsBox(box, o.label.box, 2)) return true
    }
    return false
  }

  for (const n of nodes) {
    if (!n.children.length && n.depth > 1) continue
    if (!hasCircleHit(n, n.label.box)) continue
    const base = n.label
    const rSelf = n.depth === 1 ? 26 : 14
    const candidates: LabelPlacement[] = [
      setRel(n, base.x, base.y - 18, base.anchor),
      setRel(n, base.x, base.y + 18, base.anchor),
      setRel(n, base.x, base.y - 26, base.anchor),
      setRel(n, base.x, base.y + 26, base.anchor),
      setRel(n, 0, -rSelf - 6, 'middle'),
      setRel(n, 0, rSelf + 16, 'middle'),
      setRel(n, base.anchor === 'start' ? -rSelf : rSelf, 4, base.anchor === 'start' ? 'end' : 'start')
    ]
    const best =
      candidates.find((c) => !hasCircleHit(n, c.box) && !hasLabelHit(n, c.box)) ??
      candidates.find((c) => !hasCircleHit(n, c.box))
    if (best) n.label = best
  }
}

/** 同层相邻标签打架时，把层级更深（或更靠后）的一方沿径向向外推，直到互不压字 */
function resolveLabels(nodes: LayoutNode[]): void {
  avoidNodeCircles(nodes)
  const pad = 2
  for (let iter = 0; iter < 34; iter++) {
    let moved = false
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i]
        const b = nodes[j]
        if (!boxHitsBox(a.label.box, b.label.box, pad)) continue
        const target = a.depth === b.depth ? (a.order > b.order ? a : b) : a.depth > b.depth ? a : b
        target.extra += 9
        placeLabel(target)
        moved = true
      }
    }
    if (!moved) break
  }
  avoidNodeCircles(nodes)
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
  roots.forEach(countLeaves)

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
  // 让较小的领域也有独立空间，领域内仍按叶子数分配弧度。
  const rootWeight = (id: string): number => Math.sqrt(leafCounts.get(id)!)
  const totalWeight = roots.reduce((sum, id) => sum + rootWeight(id), 0)
  const sweep = roots.length === 1 ? Math.PI * 0.9 : Math.PI * 2
  let cursor = roots.length === 1 ? -Math.PI / 2 - sweep / 2 : -Math.PI / 2
  for (const r of roots) {
    const span = sweep * rootWeight(r) / totalWeight
    assign(r, cursor, cursor + span)
    cursor += span
  }

  // 领域或叶子多时按比例放大半径，让所有分枝同屏展示也不拥挤。
  const totalLeaves = roots.reduce((s, r) => s + (leafCounts.get(r) ?? 1), 0)
  const spread = Math.max(1, roots.length / 6, totalLeaves / 24)
  const r0 = Math.round(R0 * (1 + (spread - 1) * 0.48))
  const rStep = Math.round(R_STEP * (1 + (spread - 1) * 0.38))

  const raw: LayoutNode[] = visible.map((node) => {
    const depth = depthOf.get(node.id)!
    const angle = angleOf.get(node.id)!
    const r = r0 + (depth - 1) * rStep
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
  const rings = Array.from({ length: maxDepth }, (_, i) => r0 + i * rStep)

  // 内容边界：所有节点、叶子与标签
  let minX = -160
  let maxX = 160
  let minY = -80
  let maxY = roots.length === 1 ? 52 : 80
  for (const n of raw) {
    const b = n.label.box
    const reach = leafReach(n) ?? { center: 0, r: n.depth === 1 ? 25 : 12 }
    const cx = n.x + n.ux * reach.center
    const cy = n.y + n.uy * reach.center
    minX = Math.min(minX, b.x0, cx - reach.r)
    maxX = Math.max(maxX, b.x1, cx + reach.r)
    minY = Math.min(minY, b.y0, cy - reach.r)
    maxY = Math.max(maxY, b.y1, cy + reach.r)
  }
  const bounds = { minX, maxX, minY, maxY }
  const byId = new Map(raw.map((n) => [n.id, n]))
  return { nodes: raw, byId, rings, bounds, leafCounts }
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
