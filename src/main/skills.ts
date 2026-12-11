// 技能树培育：每篇日报落地后，让 AI 在已有的树上做一组"栽培操作"
// 设计要点：
// - 节点 id 稳定。AI 只能引用已有 id 或发新芽，不能随手重排，所以树不会每天变一张脸
// - 去重靠三道闸：名字归一化匹配 → 别名表 → AI 裁决；宁可并入已有节点，也不要重复节点
// - 串（基础/前置）与并（并行/协同）是跨分支的边，单独存，不参与树的层级
// - AI 的输出一律当作"建议"：经过校验（存在性、层数、成环、数量上限）才落到树上
import { randomUUID } from 'crypto'
import { promises as fs } from 'fs'
import * as path from 'path'
import { ipcMain, type WebContents } from 'electron'
import type {
  GrowthEntry,
  Report,
  SkillGrowthEvent,
  SkillLinkKind,
  SkillNode,
  SkillOps,
  SkillTree
} from '../shared/types'
import { SKILL_MAX_DEPTH, skillLevel } from '../shared/types'
import { streamChat } from './ai/client'
import { state } from './state'
import { JsonStore } from './store'
import { clip, fmtDate } from './util'

type Notify = (e: SkillGrowthEvent) => void
interface ApplyResult {
  sprouted: string[]
  grown: string[]
  linked: number
}

const MAX_SPROUT = 6
const MAX_LINK = 2
const MAX_ROOTS = 8
/** 重新培育 / 补种时，一次 AI 调用处理的日报数 */
const BATCH = 5

// ---------------------------------------------------------------- 存储

function emptyTree(): SkillTree {
  return { nodes: [], links: [], log: [], appliedReportIds: [], updatedAt: 0 }
}

let store: JsonStore<SkillTree> | null = null
function getStore(): JsonStore<SkillTree> {
  if (!store) store = new JsonStore(state.dataDir, 'skills', emptyTree())
  return store
}

let chain: Promise<unknown> = Promise.resolve()
/** 所有会改树的操作排队执行，日报触发的生长与手动"重新培育"不会互相踩 */
function exclusive<T>(fn: () => Promise<T>): Promise<T> {
  const next = chain.then(fn, fn)
  chain = next.then(
    () => undefined,
    () => undefined
  )
  return next
}

async function save(tree: SkillTree): Promise<void> {
  tree.updatedAt = Date.now()
  await getStore().save(tree)
}

// ---------------------------------------------------------------- 树的工具

/** 读出来的树先体检：补齐字段、断开成环的父子关系、丢掉指向不存在节点的关系 */
export function sanitizeTree(raw: SkillTree): SkillTree {
  const tree: SkillTree = {
    nodes: Array.isArray(raw?.nodes)
      ? raw.nodes.filter((n) => n && typeof n.id === 'string' && typeof n.name === 'string')
      : [],
    links: [],
    log: Array.isArray(raw?.log) ? raw.log.slice(0, 200) : [],
    appliedReportIds: Array.isArray(raw?.appliedReportIds) ? raw.appliedReportIds : [],
    updatedAt: raw?.updatedAt ?? 0
  }
  const byId = new Map(tree.nodes.map((n) => [n.id, n]))
  for (const n of tree.nodes) {
    n.evidence = Array.isArray(n.evidence) ? n.evidence : []
    n.xp = Number.isFinite(n.xp) && n.xp > 0 ? Math.floor(n.xp) : 1
    n.born = typeof n.born === 'string' ? n.born : ''
    // 沿 parentId 往上走：走不到根（父节点缺失或成环）的，提升为根，免得布局时死循环
    if (n.parentId === null) continue
    const seen = new Set<string>([n.id])
    let cur: string | null = n.parentId
    let reachesRoot = false
    while (cur !== null && byId.has(cur)) {
      if (seen.has(cur)) break
      seen.add(cur)
      cur = byId.get(cur)!.parentId
    }
    if (cur === null) reachesRoot = true
    if (!reachesRoot) n.parentId = null
  }
  for (const l of Array.isArray(raw?.links) ? raw.links : []) {
    if (!l || !byId.has(l.from) || !byId.has(l.to) || l.from === l.to) continue
    if (l.kind !== 'series' && l.kind !== 'parallel') continue
    tree.links.push({ id: typeof l.id === 'string' ? l.id : randomUUID(), from: l.from, to: l.to, kind: l.kind, note: l.note, createdAt: l.createdAt ?? 0 })
  }
  recomputeBranchXp(tree)
  return tree
}

/** 父节点 id → 子节点；根节点挂在 null 下 */
function childrenMap(tree: SkillTree): Map<string | null, SkillNode[]> {
  const m = new Map<string | null, SkillNode[]>()
  for (const n of tree.nodes) m.set(n.parentId, [...(m.get(n.parentId) ?? []), n])
  return m
}

/** 叶子的熟练度 = 证据条数；上级 = 所有叶子之和（树干越粗，说明底下练得越多） */
function recomputeBranchXp(tree: SkillTree): void {
  const kids = childrenMap(tree)
  const byId = new Map(tree.nodes.map((n) => [n.id, n]))
  for (const n of tree.nodes) if (!kids.has(n.id)) n.xp = Math.max(1, n.evidence.length)
  const sum = (id: string): number => {
    const children = kids.get(id)
    return children?.length ? children.reduce((n, c) => n + sum(c.id), 0) : byId.get(id)!.xp
  }
  for (const n of tree.nodes) if (kids.has(n.id)) n.xp = sum(n.id)
}

function depthOf(tree: SkillNode[], id: string): number {
  const byId = new Map(tree.map((n) => [n.id, n]))
  let depth = 1
  let cur = byId.get(id)
  const seen = new Set<string>()
  while (cur && cur.parentId !== null && !seen.has(cur.id)) {
    seen.add(cur.id)
    cur = byId.get(cur.parentId)
    if (cur) depth++
  }
  return depth
}

/** 这个节点到自己最深叶子的层数（自己算 1 层） */
function heightOf(tree: SkillTree, id: string): number {
  const kids = childrenMap(tree)
  const walk = (cur: string): number => {
    const children = kids.get(cur)
    return children?.length ? 1 + Math.max(...children.map((c) => walk(c.id))) : 1
  }
  return walk(id)
}

function isDescendant(tree: SkillNode[], id: string, ancestorId: string): boolean {
  const byId = new Map(tree.map((n) => [n.id, n]))
  let cur = byId.get(id)
  const seen = new Set<string>()
  while (cur && cur.parentId !== null && !seen.has(cur.id)) {
    seen.add(cur.id)
    if (cur.parentId === ancestorId) return true
    cur = byId.get(cur.parentId)
  }
  return false
}

function normalizeName(s: string): string {
  return s.toLowerCase().replace(/[\s·・、，,。.!！?？:：""''“”()（）\-_/]+/g, '')
}

/** 名字或别名对得上，就认为是同一个技能 */
function findByName(tree: SkillTree, name: string): SkillNode | undefined {
  const key = normalizeName(name)
  if (!key) return undefined
  return tree.nodes.find(
    (n) => !n.archived && [n.name, ...(n.aliases ?? [])].some((x) => normalizeName(x) === key)
  )
}

function cleanName(s: string): string {
  return s
    .replace(/^[##\-\s·、，,。.]+|[#\-·、，,。.!！?？:：]+$/g, '')
    .replace(/\s+/g, '')
    .slice(0, 12)
}

function newId(): string {
  return `s-${randomUUID().replace(/-/g, '').slice(0, 10)}`
}

// ---------------------------------------------------------------- 给 AI 看的材料

function sortNodes(list: SkillNode[]): SkillNode[] {
  return [...list].sort((a, b) => a.born.localeCompare(b.born) || a.id.localeCompare(b.id))
}

/** 树的缩进提纲：id 名称（等级/次数，别名） */
export function treeOutline(tree: SkillTree): string {
  const kids = childrenMap(tree)
  const lines: string[] = []
  const walk = (parent: string | null, indent: string): void => {
    for (const n of sortNodes(kids.get(parent) ?? [])) {
      if (n.archived) continue
      const alias = n.aliases?.length ? `，也叫${n.aliases.join('、')}` : ''
      lines.push(`${indent}- ${n.id} ${n.name}（${skillLevel(n.xp)}级·${n.xp}次${alias}）`)
      walk(n.id, indent + '  ')
    }
  }
  walk(null, '')
  return lines.length ? lines.join('\n') : '（还是空的，这是第一次栽种）'
}

function linksOutline(tree: SkillTree): string {
  const byId = new Map(tree.nodes.map((n) => [n.id, n]))
  const lines = tree.links
    .filter((l) => byId.has(l.from) && byId.has(l.to) && !byId.get(l.from)!.archived && !byId.get(l.to)!.archived)
    .map((l) => `- ${byId.get(l.from)!.name} ${l.kind === 'series' ? '→（串：基础）' : '↔（并：协同）'} ${byId.get(l.to)!.name}${l.note ? `：${l.note}` : ''}`)
  return lines.length ? lines.join('\n') : '（还没有连线）'
}

function reportMaterial(r: Report, withBody: boolean): string {
  const k = r.knowledge
  const lines = [`## ${r.date} 的日报`]
  if (k?.projects?.length) lines.push(`- 涉及项目：${k.projects.join('、')}`)
  if (k?.tags?.length) lines.push(`- 标签：${k.tags.join('、')}`)
  if (k?.accomplishments?.length) lines.push(`- 做成了什么：\n${k.accomplishments.map((a) => `  - ${clip(a, 160)}`).join('\n')}`)
  if (k?.problems?.length) lines.push(`- 遇到的问题：${k.problems.map((p) => clip(p, 80)).join('；')}`)
  if (withBody) lines.push(`- 日报节选：\n"""\n${clip(r.content, 1200)}\n"""`)
  else lines.push(`- 标题：${clip(r.title, 60)}`)
  return lines.join('\n')
}

function material(reports: Report[], withBody: boolean): string {
  const head =
    reports.length === 1
      ? '# 今天的新材料（只有这一篇）'
      : `# 这一批要补种的日报（共 ${reports.length} 篇，按时间先后；这一批可以多长一些，最多发 10 个新芽）`
  return `${head}\n\n${reports.map((r) => reportMaterial(r, withBody)).join('\n\n')}`
}

const GARDENER_SYSTEM = `你是「每日迹」的技能园丁。用户每天做过的事已经整理成日报，你的工作是据此维护一棵属于他的技能树：该长个儿的长个儿，该发新芽的发新芽，该连关系的连关系。

树的含义：第 1 层是领域（如 软件开发、机械设计），第 2 层是方向，第 3、4 层是具体技能。上级的熟练度由下级累加，你只需要给"最具体的那一层"记一次实践。

栽培守则：
1. 只认证据。日报里确实做过、练过的事才能让树生长；只是提到、没动手的不算。拿不准就不动，宁可少长，不可编造。
2. 能归就不新建。先在现有树里找归属：意思相同的技能必须复用已有节点（grow），绝不能另起一个同义节点。
3. 新芽要有位置。sprout 必须指定 parentId：优先挂到现有的方向（第 2 层）下；只有开辟了全新领域时才允许 parentId 为 null。要挂在本次新发的芽下面时，写 "new:名称"（名称与 sprout 里的 name 一字不差）。名称是 2–8 个字的名词（如"性能优化""文献阅读"），不带动词，不带项目名和工具版本号。一次最多发 ${MAX_SPROUT} 个新芽，全树最深不超过第 ${SKILL_MAX_DEPTH} 层。
   层级要摆正：领域是稳定的大类（全树最多 ${MAX_ROOTS} 个），具体技术不是领域。例：日报写了"用 React 修了个 bug"，而树里还没有软件开发——应当发"软件开发"（parentId 为 null）和"前端开发"（parentId 写 "new:软件开发"）两个芽，再把 React 种到"前端开发"下（parentId 写 "new:前端开发"）；如果树里已经有一个单独成根的 React，就用 move 把它挪到 "new:前端开发" 下。不要让 React、软件开发、前端开发各自成为一个根。
4. 串与并是这个功能最打动人的地方，但有依据才连。A 是 B 的基础、先会 A 才做得了 B，记 series（from 是 A，to 是 B），如"认谱 → 和弦转换"、"版本控制 → 打包部署"；A 和 B 互相配合、并行推进，记 parallel，如"读文献 ↔ 建模"在同一天交替进行。只写日报里看得出的，一次最多 ${MAX_LINK} 条；父子节点之间不要再连线（那是树枝）。
5. 归错了就挪。发现现有节点挂错了地方——尤其是本该属于某个领域、却单独成根的节点——用 move 给出新的 parentId（可以是已有节点 id 或 "new:名称"；不能挪到自己的后代下面），一次可以挪多个。发现两个节点其实是一回事，用 merge 把 fromId 并入 intoId（被并入的名字会留作别名）。
6. summary 是写给用户看的一句话：这一批日报让树有了什么变化。像朋友随口一说，不超过 40 字；确实没有变化就老实说，不要硬凑。

只输出一个 JSON 对象，不要输出任何其它文字：
{"grow":[{"nodeId":"已有节点id","evidence":"日报里的原话或概括","note":"可选"}],"sprout":[{"name":"新技能","parentId":"上级id、null 或 new:名称","evidence":"日报里的依据","note":"一句话说明它是什么"}],"link":[{"from":"节点id或new:名称","to":"节点id或new:名称","kind":"series或parallel","note":"依据"}],"move":[{"nodeId":"节点id","parentId":"新的上级id或new:名称","reason":"原因"}],"merge":[{"fromId":"节点id","intoId":"节点id","reason":"原因"}],"summary":"给用户看的一句话"}
没有某类操作就给空数组。`

const PRUNER_SYSTEM = `你是「每日迹」的技能园丁，现在要做一次修剪：把这棵技能树里明显重复的技能合并、把挂错位置的挪到更合适的上级、补上确有依据的串并联关系。

修剪守则：
1. 只做三件事：merge（同义重复的节点合并）、move（归类明显不当的挪位置，不能挪到自己的后代下面）、link（有依据的串/并，一次最多 5 条）。
2. 不新增节点、不删除节点、不改名、不改动证据。拿不准的就不要动——稳定比"更漂亮"重要。
3. 领域（第 1 层，parentId 为 null）尽量保持不动；全树最深不超过第 ${SKILL_MAX_DEPTH} 层。

只输出一个 JSON 对象，不要输出任何其它文字：
{"move":[{"nodeId":"…","parentId":"…","reason":"…"}],"merge":[{"fromId":"…","intoId":"…","reason":"…"}],"link":[{"from":"…","to":"…","kind":"series或parallel","note":"…"}],"summary":"一句话说明这次修剪做了什么"}`

// ---------------------------------------------------------------- 解析与落地

function normalizeOps(raw: Record<string, unknown>): SkillOps {
  const arr = (v: unknown): Record<string, unknown>[] =>
    Array.isArray(v) ? (v.filter((x) => x && typeof x === 'object') as Record<string, unknown>[]) : []
  const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : '')
  const ops: SkillOps = { grow: [], sprout: [], link: [], move: [], merge: [], summary: str(raw.summary, 80) }
  for (const g of arr(raw.grow)) {
    const nodeId = str(g.nodeId, 40)
    const evidence = str(g.evidence, 200)
    if (nodeId && evidence) ops.grow.push({ nodeId, evidence, note: str(g.note, 120) || undefined })
  }
  for (const s of arr(raw.sprout)) {
    const name = cleanName(str(s.name, 24))
    const evidence = str(s.evidence, 200)
    if (name.length >= 2 && evidence) {
      ops.sprout.push({
        name,
        parentId: typeof s.parentId === 'string' && s.parentId.trim() ? s.parentId.trim().slice(0, 40) : null,
        evidence,
        note: str(s.note, 120) || undefined
      })
    }
  }
  for (const l of arr(raw.link)) {
    const kind: SkillLinkKind | null = l.kind === 'series' || l.kind === 'parallel' ? l.kind : null
    const from = str(l.from, 40)
    const to = str(l.to, 40)
    if (kind && from && to) ops.link.push({ from, to, kind, note: str(l.note, 120) || undefined })
  }
  for (const m of arr(raw.move)) {
    const nodeId = str(m.nodeId, 40)
    const parentId = str(m.parentId, 40)
    if (nodeId && parentId) ops.move.push({ nodeId, parentId, reason: str(m.reason, 120) || undefined })
  }
  for (const m of arr(raw.merge)) {
    const fromId = str(m.fromId, 40)
    const intoId = str(m.intoId, 40)
    if (fromId && intoId) ops.merge.push({ fromId, intoId, reason: str(m.reason, 120) || undefined })
  }
  return ops
}

/** 从模型输出里抠出第一个能解析的 JSON 对象：容忍前后的思考文字、代码围栏和尾随说明 */
function parseOps(text: string): SkillOps | null {
  const t = text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim()
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i)
  const fromFence = fence ? tryParse(fence[1]) : null
  return fromFence ?? tryParse(t)
}

function tryParse(s: string): SkillOps | null {
  for (let start = s.indexOf('{'); start !== -1; start = s.indexOf('{', start + 1)) {
    const end = matchBrace(s, start)
    if (end === -1) continue
    try {
      return normalizeOps(JSON.parse(s.slice(start, end + 1)) as Record<string, unknown>)
    } catch {
      /* 这个左括号不是起点，试下一个 */
    }
  }
  return null
}

/** 找到与 start 处左括号配对的右括号（跳过字符串里的括号） */
function matchBrace(s: string, start: number): number {
  let depth = 0
  let inStr = false
  let esc = false
  for (let i = start; i < s.length; i++) {
    const c = s[i]
    if (inStr) {
      if (esc) esc = false
      else if (c === '\\') esc = true
      else if (c === '"') inStr = false
      continue
    }
    if (c === '"') inStr = true
    else if (c === '{') depth++
    else if (c === '}') {
      depth--
      if (depth === 0) return i
    }
  }
  return -1
}

async function askGardener(system: string, user: string): Promise<SkillOps | null> {
  const settings = await state.getSettings()
  if (!settings.ai.apiKey) return null
  // 带思考的慢模型一次要两三分钟，超时给足；失败就抛出去，由调用方交代
  const text = await streamChat({
    ai: { ...settings.ai, temperature: 0.3 },
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user }
    ],
    timeoutMs: 300_000
  })
  return parseOps(text)
}

/** 把 AI 的"栽培操作"落到树上。所有非法操作都会被静默丢弃，不会弄坏树。 */
export function applyOps(
  tree: SkillTree,
  ops: SkillOps,
  ctx: { reportId: string; date: string; maxSprout?: number }
): ApplyResult {
  const out: ApplyResult = { sprouted: [], grown: [], linked: 0 }
  const fresh: SkillNode[] = []
  const byId = () => new Map(tree.nodes.map((n) => [n.id, n]))
  const remap = new Map<string, string>()
  const resolve = (ref: string): SkillNode | undefined => {
    if (ref.startsWith('new:')) {
      // 约定写法是 "new:名称"（名称与 sprout 里的 name 一致）；AI 偶尔写成序号时按"第几个"理解，从 1 开始
      const key = ref.slice(4).trim()
      if (/^\d+$/.test(key)) return fresh[Number(key) - 1]
      return fresh.find((n) => n && cleanName(n.name) === cleanName(key))
    }
    let cur = ref
    for (let i = 0; i < 4 && remap.has(cur); i++) cur = remap.get(cur)!
    return byId().get(cur)
  }
  const activeRoots = (): SkillNode[] => tree.nodes.filter((n) => n.parentId === null && !n.archived)
  const addEvidence = (node: SkillNode, evidence: string): boolean => {
    const text = clip(evidence, 160)
    if (!text || node.evidence.some((e) => e.reportId === ctx.reportId && e.text === text)) return false
    node.evidence.push({ reportId: ctx.reportId, date: ctx.date, text })
    return true
  }

  // 1) 先并重复：后面的操作引用到被并入的节点时，自动改指向保留下来的那个
  for (const m of ops.merge) {
    const from = resolve(m.fromId)
    const into = resolve(m.intoId)
    if (!from || !into || from === into || from.archived || into.archived) continue
    if (isDescendant(tree.nodes, into.id, from.id)) continue
    for (const child of tree.nodes) if (child.parentId === from.id) child.parentId = into.id
    for (const l of tree.links) {
      if (l.from === from.id) l.from = into.id
      if (l.to === from.id) l.to = into.id
    }
    tree.links = tree.links.filter(
      (l, i, a) =>
        l.from !== l.to &&
        a.findIndex(
          (x) =>
            x.kind === l.kind &&
            ((x.from === l.from && x.to === l.to) || (l.kind === 'parallel' && x.from === l.to && x.to === l.from))
        ) === i
    )
    into.aliases = [...new Set([...(into.aliases ?? []), from.name, ...(from.aliases ?? [])])].slice(0, 8)
    into.evidence.push(...from.evidence)
    from.evidence = []
    from.archived = true
    from.parentId = into.id
    remap.set(from.id, into.id)
  }

  // 2) 挪位置：不能成环，挪过去以后子树也不能超过最大层数
  //    目标是"本次新发的芽"的挪动，要等发完芽再补做一次（见 2b）
  const applyMove = (mv: SkillOps['move'][number]): void => {
    const node = resolve(mv.nodeId)
    if (!node || node.archived) return
    let target = resolve(mv.parentId)
    if (target && target.archived) target = undefined
    if (target && (target.id === node.id || isDescendant(tree.nodes, target.id, node.id))) return
    if (target) {
      // 放不下就往上找一级放得下的祖先
      const map = byId()
      while (target && depthOf(tree.nodes, target.id) + heightOf(tree, node.id) > SKILL_MAX_DEPTH) {
        target = target.parentId ? map.get(target.parentId) : undefined
      }
    }
    if (!target && node.parentId !== null && activeRoots().length >= MAX_ROOTS) return
    if (target && target.id === node.parentId) return
    node.parentId = target ? target.id : null
  }
  for (const mv of ops.move) applyMove(mv)

  // 3) 长个儿
  for (const g of ops.grow) {
    const node = resolve(g.nodeId)
    if (!node || node.archived) continue
    if (addEvidence(node, g.evidence)) {
      if (g.note) node.note = g.note
      out.grown.push(node.id)
    }
  }

  // 4) 发新芽：名字撞上已有技能的，当作长个儿处理
  //    fresh 的下标必须与 sprout 数组对齐，AI 用 new:序号 引用时才不会错位
  const buds = ops.sprout.slice(0, ctx.maxSprout ?? MAX_SPROUT)
  for (let i = 0; i < buds.length; i++) {
    const s = buds[i]
    const existing = findByName(tree, s.name)
    if (existing) {
      if (addEvidence(existing, s.evidence)) out.grown.push(existing.id)
      fresh[i] = existing
      continue
    }
    let parent = s.parentId ? resolve(s.parentId) : undefined
    if (parent && parent.archived) parent = undefined
    const map = byId()
    while (parent && depthOf(tree.nodes, parent.id) + 1 > SKILL_MAX_DEPTH) {
      parent = parent.parentId ? map.get(parent.parentId) : undefined
    }
    // 没给上级、领域又已经够多时，挂到最兴旺的那个领域下，别让树散成一丛灌木
    if (!parent && activeRoots().length >= MAX_ROOTS) {
      parent = activeRoots().sort((a, b) => b.xp - a.xp)[0]
    }
    const node: SkillNode = {
      id: newId(),
      name: s.name,
      parentId: parent ? parent.id : null,
      xp: 1,
      note: s.note,
      born: ctx.date,
      evidence: []
    }
    addEvidence(node, s.evidence)
    tree.nodes.push(node)
    fresh[i] = node
    out.sprouted.push(node.id)
  }
  // 2b) 刚才引用了新芽的挪动，现在补做：比如"先开出'软件开发'这个领域，再把已有的 React 挪进去"
  for (const mv of ops.move) {
    if (mv.parentId.startsWith('new:') || mv.nodeId.startsWith('new:')) applyMove(mv)
  }

  // 5) 连关系：不连父子，不连重复
  for (const l of ops.link.slice(0, MAX_LINK)) {
    const from = resolve(l.from)
    const to = resolve(l.to)
    if (!from || !to || from === to || from.archived || to.archived) continue
    if (from.parentId === to.id || to.parentId === from.id) continue
    const dup = tree.links.some(
      (x) =>
        x.kind === l.kind &&
        ((x.from === from.id && x.to === to.id) || (l.kind === 'parallel' && x.from === to.id && x.to === from.id))
    )
    if (dup) continue
    tree.links.push({ id: `l-${randomUUID().slice(0, 8)}`, from: from.id, to: to.id, kind: l.kind, note: l.note, createdAt: Date.now() })
    out.linked++
  }

  for (const n of tree.nodes) n.evidence = n.evidence.slice(-50)
  recomputeBranchXp(tree)
  return out
}

function nameOf(tree: SkillTree, id: string): string {
  return tree.nodes.find((n) => n.id === id)?.name ?? ''
}

/** AI 没给 summary 时的兜底文案 */
function summarize(tree: SkillTree, result: ApplyResult): string {
  const parts: string[] = []
  const sprouted = result.sprouted.map((id) => nameOf(tree, id)).filter(Boolean)
  const grown = result.grown.map((id) => nameOf(tree, id)).filter(Boolean)
  if (sprouted.length) parts.push(`长出了 ${sprouted.slice(0, 3).join('、')}${sprouted.length > 3 ? ' 等' : ''}`)
  if (grown.length) parts.push(`${grown.slice(0, 3).join('、')}${grown.length > 3 ? ' 等' : ''}又熟练了一些`)
  if (result.linked) parts.push(`多了 ${result.linked} 条关系`)
  return parts.length ? parts.join('，') : '树没有变化，根扎得更深了'
}

function pushLog(tree: SkillTree, ctx: { ids: string[]; date: string }, result: ApplyResult, summary: string): void {
  if (result.sprouted.length + result.grown.length + result.linked === 0) return
  const entry: GrowthEntry = {
    id: randomUUID(),
    date: ctx.date,
    reportIds: ctx.ids,
    sprouted: result.sprouted,
    grown: result.grown,
    linked: result.linked,
    summary,
    at: Date.now()
  }
  tree.log.unshift(entry)
  tree.log = tree.log.slice(0, 200)
}

// ---------------------------------------------------------------- 对外：读 / 生长 / 修剪

export async function getSkillTree(): Promise<SkillTree> {
  return sanitizeTree(await getStore().load())
}

/** 还没种到树上的日报，按时间先后排好 */
async function unappliedReports(tree: SkillTree): Promise<Report[]> {
  return (await state.listReports())
    .filter((r) => r.template !== 'weekly' && !tree.appliedReportIds.includes(r.id))
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
}

/** 出错时留一行记录：安装包里看不到控制台，排查全靠它 */
async function logFailure(scene: string, e: unknown): Promise<void> {
  const msg = e instanceof Error ? e.message : String(e)
  console.log(`[skills] ${scene}失败：`, msg)
  try {
    await fs.appendFile(path.join(state.dataDir, 'skills.log'), `${new Date().toISOString()} ${scene}失败：${msg.slice(0, 300)}\n`, 'utf8')
  } catch {
    /* 日志写不进去就算了 */
  }
}

/** 把一批还没种过的日报交给 AI，落成树上的变化。成功返回种下的篇数；失败就抛错且不标记，下次进来会重试 */
async function growBatch(reports: Report[], notify?: Notify): Promise<number> {
  const tree = sanitizeTree(await getStore().load())
  const fresh = reports.filter((r) => !tree.appliedReportIds.includes(r.id))
  if (fresh.length === 0) return 0
  const settings = await state.getSettings()
  if (!settings.ai.apiKey) return 0

  const ops = await askGardener(
    GARDENER_SYSTEM,
    `# 现在的树\n${treeOutline(tree)}\n\n# 已有的关系\n${linksOutline(tree)}\n\n${material(fresh, fresh.length === 1)}`
  )
  if (process.env.FED_SKILLS_DEBUG && ops) console.log('[skills] ops', JSON.stringify(ops))
  // 解析不出可用的操作也算失败：不能把这几篇标成"种过了"，否则它们永远长不出来
  if (!ops) throw new Error('AI 没有返回可用的栽培结果')
  const last = fresh[fresh.length - 1]
  // 第一天要立骨架、补种时一次好几篇：允许多发几个芽；平时克制一些，树才稳
  const maxSprout = fresh.length > 1 ? 10 : tree.nodes.length === 0 ? 8 : MAX_SPROUT
  const result = applyOps(tree, ops, { reportId: last.id, date: last.date, maxSprout })
  const summary = ops.summary || summarize(tree, result)
  tree.appliedReportIds.push(...fresh.map((r) => r.id))
  pushLog(tree, { ids: fresh.map((r) => r.id), date: last.date }, result, summary)
  await save(tree)
  notify?.({
    summary,
    sprouted: result.sprouted.length,
    grown: result.grown.length,
    linked: result.linked,
    pending: (await unappliedReports(tree)).length
  })
  return fresh.length
}

/** 日报落地后调用：不阻塞界面，长完再通知；没长出来也要说一声 */
export function growAfterReport(report: Report, notify?: Notify): void {
  if (report.template === 'weekly') return
  void exclusive(async () => {
    try {
      await growBatch([report], notify)
    } catch (e) {
      await logFailure('日报培育', e)
      notify?.({ summary: '', sprouted: 0, grown: 0, linked: 0, error: e instanceof Error ? e.message : String(e) })
    }
  })
}

/** 补种：功能上线之前就已经存在的日报，几个一批地种上去。一批失败不拖累后面的，连着失败两批就先停 */
export async function backfillSkillTree(notify?: Notify): Promise<void> {
  const pending = await unappliedReports(sanitizeTree(await getStore().load()))
  let failures = 0
  for (let i = 0; i < pending.length; i += BATCH) {
    try {
      if ((await growBatch(pending.slice(i, i + BATCH), notify)) > 0) failures = 0
    } catch (e) {
      failures++
      await logFailure('补种', e)
      notify?.({ summary: '', sprouted: 0, grown: 0, linked: 0, error: e instanceof Error ? e.message : String(e), pending: pending.length - i })
      if (failures >= 2) break
    }
  }
}

let backfillQueued = false
/** 页面来读树时顺带触发补种；正在补的时候就不用再排一次 */
function queueBackfill(notify?: Notify): void {
  if (backfillQueued) return
  backfillQueued = true
  void exclusive(async () => {
    backfillQueued = false
    try {
      await backfillSkillTree(notify)
    } catch (e) {
      await logFailure('补种', e)
    }
  })
}

async function regrow(notify?: Notify): Promise<SkillTree> {
  await getStore().save(emptyTree())
  await backfillSkillTree(notify)
  return getSkillTree()
}

async function reorganize(): Promise<SkillTree> {
  const settings = await state.getSettings()
  if (!settings.ai.apiKey) throw new Error('尚未配置 API Key，请到「设置」中填写')
  const tree = sanitizeTree(await getStore().load())
  if (tree.nodes.filter((n) => !n.archived).length < 3) return tree
  const ops = await askGardener(PRUNER_SYSTEM, `# 现在的树\n${treeOutline(tree)}\n\n# 已有的关系\n${linksOutline(tree)}`)
  if (!ops) throw new Error('AI 没有返回可用的梳理结果')
  ops.grow = []
  ops.sprout = []
  ops.link = ops.link.slice(0, 5)
  applyOps(tree, ops, { reportId: '', date: fmtDate(new Date()) })
  await save(tree)
  return tree
}

async function moveSkill(id: string, parentId: string | null): Promise<SkillTree> {
  const tree = sanitizeTree(await getStore().load())
  const node = tree.nodes.find((n) => n.id === id && !n.archived)
  if (node) {
    const parent = parentId ? tree.nodes.find((n) => n.id === parentId && !n.archived) : undefined
    const ok = parentId === null || (!!parent && parent.id !== node.id && !isDescendant(tree.nodes, parentId, node.id))
    if (ok) {
      node.parentId = parent ? parent.id : null
      recomputeBranchXp(tree)
      await save(tree)
    }
  }
  return tree
}

async function updateSkill(id: string, patch: { name?: string; archived?: boolean }): Promise<SkillTree> {
  const tree = sanitizeTree(await getStore().load())
  const node = tree.nodes.find((n) => n.id === id)
  if (node) {
    const name = patch.name !== undefined ? cleanName(patch.name) : ''
    if (name.length >= 2) node.name = name
    if (typeof patch.archived === 'boolean') node.archived = patch.archived || undefined
    if (!node.archived && node.parentId && tree.nodes.find((n) => n.id === node.parentId)?.archived) node.parentId = null
    recomputeBranchXp(tree)
    await save(tree)
  }
  return tree
}

function sendTo(sender: WebContents, event: SkillGrowthEvent): void {
  if (!sender.isDestroyed()) sender.send('skills:grown', event)
}

// ---------------------------------------------------------------- IPC

export function registerSkillIpc(): void {
  ipcMain.handle('skills:get', async (e) => {
    // 先把现有的树交出去，再在后台补种功能上线前的旧日报；每长一批就推一次，页面上能看到树一截一截长出来
    queueBackfill((event) => sendTo(e.sender, event))
    const tree = await getSkillTree()
    // 告诉页面还有多少篇在排队：树还空白时显示"正在种"，而不是让人以为坏了
    return { ...tree, pendingReports: (await unappliedReports(tree)).length }
  })
  ipcMain.handle('skills:regrow', async (e) => exclusive(() => regrow((event) => sendTo(e.sender, event))))
  ipcMain.handle('skills:reorganize', async () => exclusive(() => reorganize()))
  ipcMain.handle('skills:move', (_e, payload: { id: string; parentId: string | null }) =>
    exclusive(() => moveSkill(payload.id, payload.parentId))
  )
  ipcMain.handle('skills:update', (_e, payload: { id: string; patch: { name?: string; archived?: boolean } }) =>
    exclusive(() => updateSkill(payload.id, payload.patch))
  )
}
