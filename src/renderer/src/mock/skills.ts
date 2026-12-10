// Web 演示模式的技能树
// 规则是确定的：日报标签 → 技能。所以无论内置示例还是评审现场生成的日报，都会立刻让对应的叶子长大。
// 真实的桌面版由 AI 做归类、去重和串并联（见主进程 skills.ts），这里只是把同一套数据"种"出来。
import type {
  GrowthEntry,
  Report,
  SkillGrowthEvent,
  SkillLink,
  SkillLinkKind,
  SkillNode,
  SkillTree
} from '../../../shared/types'
import { parseDate } from '../util'

interface SkillDef {
  key: string
  name: string
  parent: string | null
}

const DEFS: SkillDef[] = [
  { key: 'dev', name: '软件开发', parent: null },
  { key: 'mech', name: '机械设计', parent: null },
  { key: 'research', name: '科研能力', parent: null },
  { key: 'method', name: '工作方法', parent: null },

  { key: 'app', name: '桌面应用开发', parent: 'dev' },
  { key: 'aiapp', name: 'AI 应用开发', parent: 'dev' },
  { key: 'eng', name: '工程化', parent: 'dev' },
  { key: 'collect', name: '数据采集', parent: 'dev' },
  { key: 'ui', name: '界面开发', parent: 'dev' },

  { key: 'electron', name: 'Electron 开发', parent: 'app' },
  { key: 'aitool', name: 'AI 编程工具', parent: 'aiapp' },
  { key: 'prompt', name: '提示词工程', parent: 'aiapp' },
  { key: 'antihall', name: '防幻觉设计', parent: 'prompt' },
  { key: 'extract', name: '结构化提取', parent: 'aiapp' },
  { key: 'stream', name: '流式输出', parent: 'aiapp' },
  { key: 'reportgen', name: '日报生成', parent: 'aiapp' },
  { key: 'pack', name: '打包部署', parent: 'eng' },
  { key: 'perf', name: '性能优化', parent: 'eng' },
  { key: 'ux', name: '可用性测试', parent: 'eng' },
  { key: 'git', name: '版本控制', parent: 'eng' },
  { key: 'debug', name: '问题排查', parent: 'eng' },
  { key: 'demo', name: '演示原型', parent: 'eng' },
  { key: 'conv', name: '会话采集', parent: 'collect' },
  { key: 'file', name: '文件采集', parent: 'collect' },
  { key: 'react', name: 'React 界面', parent: 'ui' },
  { key: 'viz', name: '数据可视化', parent: 'ui' },

  { key: 'solid', name: 'SolidWorks 建模', parent: 'mech' },
  { key: 'asm', name: '装配与干涉检查', parent: 'mech' },
  { key: 'course', name: '机器人课程设计', parent: 'mech' },

  { key: 'lit', name: '文献阅读', parent: 'research' },
  { key: 'control', name: '控制理论', parent: 'research' },
  { key: 'present', name: '表达与汇报', parent: 'research' },
  { key: 'labnote', name: '实验记录', parent: 'research' },

  { key: 'pm', name: '项目管理', parent: 'method' }
]

const NOTES: Record<string, string> = {
  dev: '从界面到打包，把想法做成能跑的软件',
  mech: '零件、装配与课程设计',
  research: '读文献、做记录、把事情讲清楚',
  method: '把一堆事情推进下去的办法',
  prompt: '把"不许编"写成 AI 能执行的尺子',
  antihall: '有收尾才说做完，只是聊过就说讨论了',
  conv: '各家 AI 工具留在本机的对话记录',
  file: '文件夹里新增、修改与提交'
}

/** 日报标签 → 技能 */
const TAG_TO_SKILL: Record<string, string> = {
  Electron: 'electron',
  Trae: 'aitool',
  提示词工程: 'prompt',
  防幻觉: 'prompt',
  模板设计: 'prompt',
  自定义提示词: 'prompt',
  知识提取: 'extract',
  目标跟进: 'extract',
  流式输出: 'stream',
  周报: 'reportgen',
  日报头条: 'reportgen',
  日报: 'reportgen',
  打包: 'pack',
  安装包: 'pack',
  'electron-builder': 'pack',
  部署: 'pack',
  性能优化: 'perf',
  时间预算: 'perf',
  可用性测试: 'ux',
  体验打磨: 'ux',
  响应式: 'react',
  Git: 'git',
  'Bug 修复': 'debug',
  调试: 'debug',
  'Web 演示版': 'demo',
  示例数据: 'demo',
  采集器: 'conv',
  数据源: 'conv',
  文件采集: 'file',
  热力图: 'viz',
  设置页: 'react',
  导出: 'react',
  提醒: 'react',
  SolidWorks: 'solid',
  装配体: 'asm',
  干涉检查: 'asm',
  机器人课程设计: 'course',
  文献阅读: 'lit',
  文献: 'lit',
  力控: 'control',
  答辩: 'present',
  导师反馈: 'present',
  社区帖子: 'present',
  演示视频: 'present',
  提交材料: 'present',
  实验记录: 'labnote',
  项目启动: 'pm',
  比赛: 'pm',
  比赛细则: 'pm',
  产品决策: 'pm'
}

/** 标签没覆盖到时，用成果里的关键词兜底 */
const KEYWORDS: [string, string][] = [
  ['打包', 'pack'],
  ['安装包', 'pack'],
  ['SolidWorks', 'solid'],
  ['文献', 'lit'],
  ['提示词', 'prompt'],
  ['采集', 'conv']
]

/** 串：from 是 to 的基础；并：两者互相配合 */
const LINKS: [string, string, SkillLinkKind, string][] = [
  ['conv', 'reportgen', 'series', '会话素材是日报的原材料'],
  ['file', 'reportgen', 'series', '文件变化补上另一半素材'],
  ['prompt', 'reportgen', 'series', '提示词决定日报怎么写'],
  ['prompt', 'extract', 'series', '同一套约束用到知识提取'],
  ['conv', 'file', 'parallel', '两路采集并行推进'],
  ['electron', 'pack', 'series', '先能跑起来，才谈得上打包'],
  ['git', 'pack', 'series', '版本管好了，发布才不乱'],
  ['pack', 'demo', 'parallel', '桌面版与演示版同步迭代'],
  ['pack', 'ux', 'parallel', '一边换机验证，一边打磨体验'],
  ['collect', 'debug', 'series', '采集越复杂，越要会排查'],
  ['solid', 'asm', 'series', '先有零件，才能装配'],
  ['asm', 'course', 'series', '装配过关，课程设计才推得动'],
  ['lit', 'control', 'series', '读懂文献，才分得清控制策略'],
  ['control', 'course', 'series', '控制方案最终用在课程设计里'],
  ['lit', 'solid', 'parallel', '读文献和建模交替进行'],
  ['labnote', 'present', 'parallel', '记录越勤，汇报越顺']
]

// ---------------------------------------------------------------- 派生

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

let source: () => Report[] = () => []
const overlay = { moved: new Map<string, string | null>(), renamed: new Map<string, string>(), archived: new Set<string>() }

/** 技能键 → 日报里对应的证据 */
function collect(reports: Report[]): Map<string, { report: Report; text: string }[]> {
  const hit = new Map<string, { report: Report; text: string }[]>()
  const daily = reports
    .filter((r) => r.template !== 'weekly' && r.knowledge)
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
  for (const r of daily) {
    const k = r.knowledge!
    const keys = new Set<string>()
    for (const t of k.tags) {
      const key = TAG_TO_SKILL[t]
      if (key) keys.add(key)
    }
    const text = k.accomplishments.join(' ')
    for (const [kw, key] of KEYWORDS) if (text.includes(kw)) keys.add(key)
    for (const key of keys) {
      const list = hit.get(key) ?? []
      list.push({ report: r, text: k.accomplishments[0] ?? r.title })
      hit.set(key, list)
    }
  }
  return hit
}

function derive(reports: Report[]): SkillTree {
  const hit = collect(reports)
  const nodes = new Map<string, SkillNode>()
  const parentOf = (key: string): string | null => DEFS.find((d) => d.key === key)?.parent ?? null
  const nameOf = (key: string): string => DEFS.find((d) => d.key === key)?.name ?? key

  // 叶子：有证据的技能，连同它所有的上级一起长出来
  for (const [key, list] of hit) {
    let cur: string | null = key
    while (cur) {
      if (!nodes.has(cur)) {
        const parent = parentOf(cur)
        nodes.set(cur, { id: `s-${cur}`, name: nameOf(cur), parentId: parent ? `s-${parent}` : null, xp: 0, note: NOTES[cur], born: list[0].report.date, evidence: [] })
      }
      cur = parentOf(cur)
    }
    const node = nodes.get(key)!
    node.xp = list.length
    node.evidence = list.map(({ report, text }) => ({ reportId: report.id, date: report.date, text: text.slice(0, 120) }))
    if (list.some((x) => x.report.date < node.born)) node.born = list[0].report.date
  }

  // 上级的熟练度 = 所有下级之和，树干越粗说明底下练得越多
  const weight = (key: string): number =>
    (nodes.get(key)?.evidence.length ?? 0) +
    [...nodes.values()].filter((n) => n.parentId === `s-${key}`).reduce((n, c) => n + weight(c.id.slice(2)), 0)
  for (const n of nodes.values()) if (n.evidence.length === 0) n.xp = weight(n.id.slice(2))

  const links: SkillLink[] = []
  for (const [from, to, kind, note] of LINKS) {
    const a = nodes.get(from)
    const b = nodes.get(to)
    if (!a || !b) continue
    const bornAt = a.born > b.born ? a.born : b.born
    links.push({ id: `l-${from}-${to}`, from: a.id, to: b.id, kind, note, createdAt: parseDate(bornAt).getTime() })
  }

  // 生长记录：按天汇总
  const byDate = new Map<string, { sprouted: Set<string>; grown: Set<string>; ids: string[] }>()
  for (const [key, list] of hit) {
    for (const { report } of list) {
      const entry = byDate.get(report.date) ?? { sprouted: new Set<string>(), grown: new Set<string>(), ids: [] }
      ;(nodes.get(key)!.born === report.date ? entry.sprouted : entry.grown).add(key)
      if (!entry.ids.includes(report.id)) entry.ids.push(report.id)
      byDate.set(report.date, entry)
    }
  }
  const log: GrowthEntry[] = [...byDate.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([date, e], i) => {
      const sprouted = [...e.sprouted]
      const grown = [...e.grown]
      const linked = links.filter((l) => [l.from, l.to].some((id) => sprouted.includes(id.slice(2)))).length
      return {
        id: `g-${date}-${i}`,
        date,
        reportIds: e.ids,
        sprouted: sprouted.map((k) => `s-${k}`),
        grown: grown.map((k) => `s-${k}`),
        linked,
        summary: summarize(sprouted.map(nameOf), grown.map(nameOf)),
        at: parseDate(date).getTime() + 23 * 3600_000
      }
    })

  return { nodes: [...nodes.values()], links, log, appliedReportIds: dailyIds(reports), updatedAt: Date.now() }
}

function dailyIds(reports: Report[]): string[] {
  return reports.filter((r) => r.template !== 'weekly' && r.knowledge).map((r) => r.id)
}

function summarize(sprouted: string[], grown: string[]): string {
  const parts: string[] = []
  if (sprouted.length) parts.push(`长出了 ${sprouted.length} 个新枝：${sprouted.slice(0, 3).join('、')}${sprouted.length > 3 ? ' 等' : ''}`)
  if (grown.length) parts.push(`${grown.slice(0, 3).join('、')}${grown.length > 3 ? ' 等' : ''}又熟练了一些`)
  return parts.length ? parts.join('；') : '树没有变化'
}

/** 应用用户的手动调整（挪位置、改名、修剪） */
function withOverlay(tree: SkillTree): SkillTree {
  const ids = new Set(tree.nodes.map((n) => n.id))
  const parentNow = new Map(tree.nodes.map((n) => [n.id, n.parentId]))
  const descendants = (id: string): Set<string> => {
    const out = new Set<string>()
    const stack = [...tree.nodes.filter((n) => n.parentId === id).map((n) => n.id)]
    while (stack.length) {
      const cur = stack.pop()!
      out.add(cur)
      stack.push(...tree.nodes.filter((n) => n.parentId === cur).map((n) => n.id))
    }
    return out
  }
  for (const [id, parent] of overlay.moved) {
    if (!ids.has(id) || parent !== null && (!ids.has(parent) || parent === id || descendants(id).has(parent))) continue
    parentNow.set(id, parent)
  }
  return {
    ...tree,
    nodes: tree.nodes.map((n) => ({
      ...n,
      parentId: parentNow.get(n.id) ?? n.parentId,
      name: overlay.renamed.get(n.id) ?? n.name,
      archived: overlay.archived.has(n.id) ? true : undefined
    }))
  }
}

// ---------------------------------------------------------------- API

export function setReportSource(fn: () => Report[]): void {
  source = fn
}

export async function getSkillTree(): Promise<SkillTree> {
  await sleep(260)
  return withOverlay(derive(source()))
}

export async function regrowSkillTree(): Promise<SkillTree> {
  overlay.moved.clear()
  overlay.renamed.clear()
  overlay.archived.clear()
  await sleep(2200)
  return withOverlay(derive(source()))
}

export async function reorganizeSkillTree(): Promise<SkillTree> {
  await sleep(1800)
  return withOverlay(derive(source()))
}

export async function moveSkill(id: string, parentId: string | null): Promise<SkillTree> {
  overlay.moved.set(id, parentId)
  await sleep(150)
  return withOverlay(derive(source()))
}

export async function updateSkill(id: string, patch: { name?: string; archived?: boolean }): Promise<SkillTree> {
  if (typeof patch.name === 'string' && patch.name.trim()) overlay.renamed.set(id, patch.name.trim())
  if (patch.archived) overlay.archived.add(id)
  else if (patch.archived === false) overlay.archived.delete(id)
  await sleep(150)
  return withOverlay(derive(source()))
}

// ---------------------------------------------------------------- 生成后的通知

type Handler = (e: SkillGrowthEvent) => void
const handlers = new Set<Handler>()

export function onSkillsGrown(cb: Handler): () => void {
  handlers.add(cb)
  return () => {
    handlers.delete(cb)
  }
}

/** 一篇日报存下之后，算一算它让哪些叶子长了个子 */
export function growthFor(report: Report, all: Report[]): SkillGrowthEvent {
  const mine = new Set(collect([report]).keys())
  const others = collect(all.filter((r) => r.id !== report.id))
  const sprouted = [...mine].filter((k) => !others.has(k))
  const grown = [...mine].filter((k) => others.has(k))
  return {
    sprouted: sprouted.length,
    grown: grown.length,
    linked: 0,
    summary: summarize(
      sprouted.map((k) => DEFS.find((d) => d.key === k)?.name ?? k),
      grown.map((k) => DEFS.find((d) => d.key === k)?.name ?? k)
    )
  }
}

export function emitSkillsGrown(e: SkillGrowthEvent): void {
  if (e.sprouted + e.grown === 0) return
  for (const h of handlers) h(e)
}
