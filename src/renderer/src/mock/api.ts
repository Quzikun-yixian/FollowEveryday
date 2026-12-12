// Web 演示模式：与桌面端 preload 同名同参的一套浏览器实现
// 数据来自内置示例（./data），"生成"是本地按字模拟的流式输出，不调用任何 AI 接口
import type {
  AgentId,
  AgentScan,
  AppState,
  BuiltinAgentId,
  CommitInfo,
  ConversationSlice,
  CustomAgentSetting,
  DayScan,
  FileInfo,
  Goal,
  KnowledgeIndex,
  MemoryEntry,
  Project,
  ProjectFileStats,
  Report,
  Settings,
  SkillGrowthEvent,
  StreakInfo,
  TemplateId,
  Turn
} from '../../../shared/types'
import { AGENT_LABELS, TEMPLATE_LABELS } from '../../../shared/types'
import { SYSTEM_PROMPT, TEMPLATE_INSTRUCTIONS } from '../../../shared/prompts'
import type { StreamEvent } from '../api'
import { addDays, fmtDate, parseDate } from '../util'
import * as skills from './skills.web'
import type { PracticeInput, SkillUpdatePatch, WebTree } from '../../../shared/skills/hierarchy'
import {
  AGENT_NAMES,
  DEMO_GOALS,
  DEMO_PROJECTS,
  briefOf,
  buildDemo,
  composeWeekly,
  contentFor,
  dayStats,
  dateAgo,
  extractTitle,
  projectFiles,
  seeded,
  sumStats,
  type DemoDay
} from './data'

const demo = buildDemo()

/** 导出后的 Trae 聊天记录所在文件夹（演示机上直接填在 Trae 栏） */
const TRAE_EXPORT_DIR = 'E:\\科研\\Trae 导出记录'

/** 演示机上"装了"的 AI 工具及其会话目录（必须在 demoSettings 首次调用前初始化）。
 *  与主进程 agents.ts 保持一致：Trae 的对话库加密，用户在 Trae 栏填入手动导出目录；Codex、Claude 可直接读。 */
const SOURCES: Partial<Record<Exclude<BuiltinAgentId, 'custom'>, { paths: string[]; about: number }>> = {
  trae: { paths: [TRAE_EXPORT_DIR], about: 18 },
  codex: { paths: ['C:\\Users\\me\\.codex\\sessions'], about: 23 },
  claude: { paths: ['C:\\Users\\me\\.claude\\projects'], about: 9 }
}

/** 与主进程 agents.ts 里 Trae 的提示文案保持一致 */
const TRAE_ENCRYPTED_NOTICE =
  'Trae 的聊天数据库是加密的，每日迹无法直接读取。请在 Trae 中手动导出聊天记录（另存为 .md / .txt / .jsonl 均可）放入一个新建文件夹，然后将该文件夹的地址填入上方。'

let settings: Settings = demoSettings()
let projects: Project[] = DEMO_PROJECTS.map((p) => ({ ...p }))
let goals: Goal[] = DEMO_GOALS.map((g) => ({ ...g }))
let reports: Report[] = [...demo.reports]
skills.setReportSource(() => reports)

// ---------------------------------------------------------------- 基础工具

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
/** 模拟本地采集/读盘的耗时，让加载态看得见但不觉慢 */
const latency = (min = 160, span = 260): Promise<void> => sleep(min + Math.random() * span)

function newReqId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function rangeOf(date: string): { start: number; end: number } {
  const start = parseDate(date).getTime()
  return { start, end: start + 86_400_000 }
}

function sortedReports(): Report[] {
  return [...reports].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
}

// ---------------------------------------------------------------- 数据源与设置

function demoSettings(): Settings {
  const agents = {} as Record<BuiltinAgentId, { enabled: boolean; paths: string[] }>
  for (const id of Object.keys(AGENT_LABELS) as BuiltinAgentId[]) {
    if (id === 'custom') {
      agents[id] = { enabled: false, paths: [] }
    } else if (id === 'trae') {
      agents[id] = { enabled: true, paths: [TRAE_EXPORT_DIR] }
    } else {
      agents[id] = { enabled: !!SOURCES[id], paths: [] }
    }
  }
  return {
    ai: {
      baseUrl: 'https://open.bigmodel.cn/api/coding/paas/v4',
      apiKey: 'demo-mode-not-a-real-key',
      model: 'glm-4.6',
      temperature: 0.7
    },
    agents,
    customAgents: [],
    dayStartHour: 0,
    reminder: { enabled: true, time: '21:30' },
    seededFromEnv: true
  }
}

function detectAgents(counts: Record<string, number> = {}): AgentScan[] {
  const builtinIds = (Object.keys(AGENT_LABELS) as BuiltinAgentId[]).filter((id) => id !== 'custom')
  const builtins: AgentScan[] = builtinIds.map((id) => {
    const saved = settings.agents[id]
    const auto = id === 'trae' ? [] : (SOURCES[id]?.paths ?? [])
    const paths = saved?.paths?.length ? saved.paths : auto
    const found = paths.length > 0
    return {
      id,
      label: AGENT_LABELS[id],
      enabled: saved?.enabled ?? found,
      paths,
      found,
      conversations: found ? (counts[id] ?? 0) : 0,
      ...(id === 'trae' ? { encrypted: true, notice: TRAE_ENCRYPTED_NOTICE } : {})
    }
  })
  const customs: AgentScan[] = (settings.customAgents ?? []).map((c: CustomAgentSetting) => {
    const found = c.paths.length > 0
    return {
      id: c.id,
      label: c.name || '未命名 AI 工具',
      enabled: c.enabled,
      paths: c.paths,
      found,
      conversations: found ? (counts[c.id] ?? 0) : 0,
      isCustom: true
    }
  })
  return [...builtins, ...customs]
}

// ---------------------------------------------------------------- 采集（示例）

const FOLLOWUPS = ['可以，顺便把边界情况也处理一下', '再解释一下这里为什么要这样写', '跑一下类型检查确认没问题', '好，就这样，继续下一步']
const REPLIES = [
  '好的，已处理。改完跑过类型检查，没有报错。',
  '边界情况也覆盖到了，相关文件已经更新。',
  '这样写可以避免扫描时把界面卡住，我把注释补上了。',
  '检查通过，这一步完成。'
]

function buildConversations(day: DemoDay, date: string): ConversationSlice[] {
  const rand = seeded(`scan-${date}`)
  const base = parseDate(date).getTime()
  const n = day.sessions.length
  const per = Math.floor(day.memories / n)
  const remainder = day.memories - per * n
  return day.sessions.map((s, i) => {
    const start = base + (9.5 + i * 1.7 + rand() * 0.6) * 3600_000
    const turns: Turn[] = []
    for (let t = 0; t < s.turns; t++) {
      const user = t % 2 === 0
      turns.push({
        role: user ? 'user' : 'assistant',
        text: user ? (t === 0 ? s.title : FOLLOWUPS[(i + t) % FOLLOWUPS.length]) : REPLIES[(i + t) % REPLIES.length],
        at: start + t * 3 * 60_000
      })
    }
    const memoryCount = per + (i < remainder ? 1 : 0)
    const memory: MemoryEntry[] = Array.from({ length: memoryCount }, () => ({
      intent: s.title,
      actions: [`查看并修改 ${projectFiles('FollowEveryday')[i % 4]}`],
      outcome: REPLIES[i % REPLIES.length]
    }))
    const mappedAgent: Exclude<BuiltinAgentId, 'custom'> = s.agent === 'custom' ? 'trae' : s.agent
    return {
      agent: mappedAgent,
      agentLabel: AGENT_NAMES[s.agent],
      id: `demo/${date}/${i}`,
      title: s.title,
      project: s.agent === 'custom' && /SolidWorks|干涉/.test(s.title) ? '机器人课程设计' : 'FollowEveryday',
      start,
      end: start + s.turns * 3 * 60_000,
      turns,
      memory,
      source:
        s.agent === 'custom'
          ? `${TRAE_EXPORT_DIR}\\${date}-${i + 1}.md`
          : `${SOURCES[mappedAgent]?.paths[0] ?? ''}\\${date}-${i + 1}.jsonl`
    }
  })
}

function fileStats(project: Project, def: DemoDay['files'][number] | undefined, date: string): ProjectFileStats {
  const rand = seeded(`files-${project.id}-${date}`)
  const base = parseDate(date).getTime()
  const created = def?.created ?? 0
  const modified = def?.modified ?? 0
  const pool = projectFiles(project.name)
  const files: FileInfo[] = []
  const push = (rel: string, change: 'created' | 'modified'): number => {
    const dot = rel.lastIndexOf('.')
    files.push({
      path: rel,
      ext: dot >= 0 ? rel.slice(dot + 1) : '',
      mtime: base + (9 + rand() * 11) * 3600_000,
      size: 800 + Math.floor(rand() * 48_000),
      change
    })
    return files[files.length - 1].mtime
  }
  // 让最新一次提交的时间落在最后一次文件修改上，看起来像"改完就提交"
  let last = base
  for (let i = 0; i < created; i++) last = Math.max(last, push(pool[i % pool.length], 'created'))
  for (let i = 0; i < modified; i++) last = Math.max(last, push(pool[(i + 3) % pool.length], 'modified'))
  files.sort((a, b) => b.mtime - a.mtime)
  const commits: CommitInfo[] = (def?.commits ?? []).map((c, i) => ({
    hash: Math.floor(seeded(`hash-${project.id}-${date}-${i}`)() * 0xfffffff)
      .toString(16)
      .padStart(7, '0'),
    time: i === (def?.commits?.length ?? 0) - 1 ? last + 4 * 60_000 : base + (10 + i * 1.4) * 3600_000,
    message: c.msg,
    files: c.files
  }))
  const byExt = new Map<string, number>()
  for (const f of files) byExt.set(f.ext, (byExt.get(f.ext) ?? 0) + 1)
  return {
    projectId: project.id,
    name: project.name,
    path: project.path,
    isGit: project.isGit,
    created,
    modified,
    deleted: def?.deleted ?? 0,
    uncommitted: def?.uncommitted ?? 0,
    commits,
    files,
    byExt: [...byExt.entries()]
      .map(([ext, count]) => ({ ext, count }))
      .sort((a, b) => b.count - a.count)
  }
}

function buildScan(day: DemoDay | undefined, date: string): DayScan {
  const counts: Record<string, number> = {}
  const conversations = day ? buildConversations(day, date) : []
  for (const c of conversations) counts[c.agent] = (counts[c.agent] ?? 0) + 1
  const stats = projects.map((p) => fileStats(p, day?.files.find((f) => f.project === p.name), date))
  return {
    date,
    range: rangeOf(date),
    agents: detectAgents(counts),
    conversations,
    projects: stats.map((p) => ({ ...p, files: p.files.slice(0, 5), commits: p.commits.slice(0, 5) })),
    totals: {
      conversations: conversations.length,
      turns: conversations.reduce((n, c) => n + c.turns.length, 0),
      memories: conversations.reduce((n, c) => n + c.memory.length, 0),
      files: stats.reduce((n, p) => n + p.created + p.modified, 0),
      commits: stats.reduce((n, p) => n + p.commits.length, 0),
      agentsActive: new Set(conversations.map((c) => c.agent)).size
    }
  }
}

/** 热力图：工作日更活跃，越近越忙，有日报的日子至少 3 级 */
function buildActivity(days: number): Record<string, number> {
  const reportDays = new Set(reports.map((r) => r.date))
  const out: Record<string, number> = {}
  for (let i = days - 1; i >= 0; i--) {
    const cur = addDays(new Date(), -i)
    const key = fmtDate(cur)
    const dow = (cur.getDay() + 6) % 7
    const rand = seeded(`heat-${key}`)()
    let level = dow < 5 ? 2 : dow === 5 ? 1 : 0
    if (i > 45) level = Math.max(0, level - 1) // 更早的时候还没开始用每日迹，活动少一些
    if (rand > 0.62) level += 1
    if (rand < 0.12 && dow >= 5) level = 0
    if (reportDays.has(key)) level = Math.max(level, 3)
    out[key] = Math.min(4, level)
  }
  return out
}

// ---------------------------------------------------------------- 流式事件

type Handler = (e: StreamEvent) => void
const bus: Record<'token' | 'done' | 'error', Set<Handler>> = { token: new Set(), done: new Set(), error: new Set() }
const timers = new Map<string, ReturnType<typeof setTimeout>>()
const cancelled = new Set<string>()

function emit(kind: 'token' | 'done' | 'error', e: StreamEvent): void {
  for (const h of bus[kind]) h(e)
}

function on(kind: 'token' | 'done' | 'error', cb: Handler): () => void {
  bus[kind].add(cb)
  return () => {
    bus[kind].delete(cb)
  }
}

/** 按字吐出正文，写完后保存并广播 done。进度按"已过时间"计算：标签页被节流后，下一次 tick 会把落下的字一次补齐 */
function stream(reqId: string, content: string, onDone: () => Report): void {
  cancelled.delete(reqId)
  let i = 0
  const t0 = Date.now() + 650
  const msPerChar = 9
  const step = (): void => {
    timers.delete(reqId)
    if (cancelled.has(reqId)) return
    const target = Math.max(i, Math.min(content.length, Math.floor((Date.now() - t0) / msPerChar)))
    if (target > i) {
      emit('token', { reqId, token: content.slice(i, target) })
      i = target
    }
    if (i >= content.length) {
      emit('done', { reqId, report: onDone() })
      return
    }
    timers.set(reqId, setTimeout(step, 18 + Math.random() * 30))
  }
  timers.set(reqId, setTimeout(step, 650))
}

/** 自定义模板：演示模式给一份固定版式，顺带把当天的对话和文件变化列出来 */
function customContent(day: DemoDay, date: string, prompt: string): string {
  const sessions = day.sessions.slice(0, 4).map((s) => `- ${AGENT_NAMES[s.agent]}：${s.title}`)
  const files = day.files.map((f) => `- ${f.project}：新增 ${f.created ?? 0} 个，修改 ${f.modified ?? 0} 个`)
  const asked = prompt.replace(/\s+/g, ' ').trim().slice(0, 200)
  return [
    `# ${date} · 按我的要求写的记录`,
    asked ? `> 你的要求：${asked}` : '',
    '> 演示模式用固定版式展示；桌面版会按这条要求来写。',
    briefOf(day),
    '## 当天聊过的',
    ...sessions,
    '## 文件变化',
    ...files
  ]
    .filter(Boolean)
    .join('\n\n')
}

// ---------------------------------------------------------------- 导出与统计

function downloadMarkdown(report: Report): { canceled: boolean; filePath: string } {
  const name = `每日迹-${report.date}-${TEMPLATE_LABELS[report.template]}.md`
  const meta = [
    '<!-- ',
    `每日迹 FollowEveryday · ${report.date} · ${TEMPLATE_LABELS[report.template]}`,
    `生成时间：${new Date(report.createdAt).toLocaleString('zh-CN')}`,
    '示例数据',
    '-->',
    ''
  ].join('\n')
  const url = URL.createObjectURL(new Blob([meta + report.content], { type: 'text/markdown;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return { canceled: false, filePath: name }
}

function knowledgeIndex(): KnowledgeIndex {
  const tags: Record<string, string[]> = {}
  for (const r of reports) {
    for (const t of r.knowledge?.tags ?? []) {
      const key = t.trim()
      if (key) (tags[key] ||= []).push(r.id)
    }
  }
  return { tags }
}

function computeStreak(): StreakInfo {
  const list = sortedReports()
  const days = new Set(list.map((r) => r.date))
  const today = new Date()
  let current = 0
  let cursor = days.has(fmtDate(today)) ? today : addDays(today, -1)
  while (days.has(fmtDate(cursor))) {
    current++
    cursor = addDays(cursor, -1)
  }
  let best = 0
  let run = 0
  let prev: Date | null = null
  for (const d of [...days].sort()) {
    const cur = parseDate(d)
    run = prev && addDays(prev, 1).getTime() === cur.getTime() ? run + 1 : 1
    best = Math.max(best, run)
    prev = cur
  }
  const weekStart = new Date(today)
  weekStart.setHours(0, 0, 0, 0)
  weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7))
  return { current, best, weekCount: list.filter((r) => parseDate(r.date) >= weekStart).length }
}

// ---------------------------------------------------------------- API（与 preload 同名同参）

export const mockApi = {
  // 状态
  getState: async (): Promise<AppState> => {
    await latency(80, 120)
    return { settings, projects, reports: sortedReports(), goals, knowledge: knowledgeIndex(), streak: computeStreak() }
  },
  detectAgents: async (): Promise<AgentScan[]> => {
    await latency(500, 400)
    return detectAgents({
      trae: SOURCES.trae!.about,
      codex: SOURCES.codex!.about,
      claude: SOURCES.claude!.about
    })
  },
  applyDetectedAgents: async (): Promise<Settings> => settings,
  saveSettings: async (patch: Record<string, unknown>): Promise<Settings> => {
    const p = patch as Partial<Settings>
    if (p.ai) settings.ai = { ...settings.ai, ...p.ai }
    if (p.reminder) settings.reminder = { ...settings.reminder, ...p.reminder }
    settings = { ...settings, ...p, ai: settings.ai, reminder: settings.reminder }
    return settings
  },
  testAI: async (): Promise<{ ok: boolean; message: string }> => {
    await sleep(600)
    return settings.ai.apiKey.trim()
      ? { ok: true, message: '演示模式：不需要真实的 AI 接口，生成过程在本地模拟' }
      : { ok: false, message: 'API Key 还没填' }
  },
  getPromptDefaults: async (): Promise<{ system: string; templates: Record<string, string> }> => ({
    system: SYSTEM_PROMPT,
    templates: TEMPLATE_INSTRUCTIONS
  }),

  // 采集
  scanDay: async (date: string): Promise<DayScan> => {
    await latency()
    return buildScan(demo.days.get(date), date)
  },
  quickActivity: async (days = 30): Promise<Record<string, number>> => {
    await latency(300, 300)
    return buildActivity(days)
  },

  // 生成
  generateReport: async (payload: { date: string; template: string; customPrompt?: string }): Promise<string> => {
    await latency(100, 120)
    const date = payload.date
    const template = payload.template as TemplateId
    const day = demo.days.get(date)
    if (!day) throw new Error(`${date} 没有采集到任何工作痕迹（演示数据只覆盖部分日期，可回看昨天）`)
    const stats = dayStats(day)
    const content =
      template === 'custom'
        ? customContent(day, date, payload.customPrompt ?? '')
        : (reports.find((r) => r.date === date && r.template === template)?.content ?? contentFor(day, date, template))
    const reqId = newReqId()
    stream(reqId, content, () => {
      const report: Report = {
        id: `gen-${reqId}`,
        date,
        template,
        title: extractTitle(content, template === 'brief' ? `${date} · 速览进度` : `${date} · 今日记录`),
        content,
        createdAt: Date.now(),
        stats,
        knowledge: template === 'custom' ? undefined : day.knowledge,
        model: 'demo'
      }
      reports.push(report)
      // 日报落地后，技能树上对应的叶子也会长个儿——稍等一下再提示，避免和"已存入时间线"叠在一起
      const growth = skills.growthFor(report, reports)
      setTimeout(() => skills.emitSkillsGrown(growth), 900)
      return report
    })
    return reqId
  },
  generateWeekly: async (days = 7): Promise<string> => {
    await latency(100, 120)
    const end = fmtDate(addDays(new Date(), -1))
    const start = fmtDate(addDays(new Date(), -days))
    const inRange = reports
      .filter((r) => r.template !== 'weekly' && r.date >= start && r.date <= end)
      .sort((a, b) => a.date.localeCompare(b.date))
    if (inRange.length === 0) throw new Error(`最近 ${days} 天没有采集到任何工作痕迹，请检查数据源配置`)
    const content = composeWeekly(
      inRange,
      start,
      end,
      demo.summaryOf
    )
    const stats = sumStats(inRange)
    const reqId = newReqId()
    stream(reqId, content, () => {
      const report: Report = {
        id: `gen-${reqId}`,
        date: end,
        template: 'weekly',
        title: extractTitle(content, `每周回顾 ${start} ~ ${end}`),
        content,
        createdAt: Date.now(),
        stats,
        model: 'demo'
      }
      reports.push(report)
      return report
    })
    return reqId
  },
  cancelGenerate: async (reqId: string): Promise<void> => {
    cancelled.add(reqId)
    const t = timers.get(reqId)
    if (t) clearTimeout(t)
    timers.delete(reqId)
  },

  // 报告
  listReports: async (): Promise<Report[]> => sortedReports(),
  getReport: async (id: string): Promise<Report | undefined> => reports.find((r) => r.id === id),
  saveReport: async (id: string, content: string): Promise<Report> => {
    const report = reports.find((r) => r.id === id)
    if (!report) throw new Error('报告不存在')
    report.content = content
    report.title = content.match(/^#\s+(.+)$/m)?.[1]?.trim() || report.title
    return report
  },
  deleteReport: async (id: string): Promise<void> => {
    reports = reports.filter((r) => r.id !== id)
  },
  exportReport: async (id: string): Promise<{ canceled: boolean; filePath?: string }> => {
    const report = reports.find((r) => r.id === id)
    return report ? downloadMarkdown(report) : { canceled: true }
  },

  // 项目
  addProject: async (): Promise<Project | null> => {
    await latency()
    const n = projects.filter((p) => p.id.startsWith('user-')).length + 1
    const colors = ['#4a5d8a', '#7a4a6b', '#3f7a52', '#b5432a']
    const project: Project = {
      id: `user-${Date.now()}`,
      name: `示例文件夹 ${n}`,
      path: `E:\\科研\\示例文件夹 ${n}`,
      isGit: n % 2 === 1,
      color: colors[(n - 1) % colors.length],
      createdAt: Date.now()
    }
    projects.push(project)
    return project
  },
  removeProject: async (id: string): Promise<void> => {
    projects = projects.filter((p) => p.id !== id)
  },
  projectActivity: async (id: string): Promise<ProjectFileStats | null> => {
    await latency(250, 250)
    const project = projects.find((p) => p.id === id)
    if (!project) return null
    const hero = demo.days.get(dateAgo(1))
    return fileStats(project, hero?.files.find((f) => f.project === project.name), dateAgo(1))
  },

  // 目标
  addGoal: async (title: string, note: string): Promise<Goal> => {
    const goal: Goal = { id: `g-${newReqId()}`, title: title.trim(), note: note.trim(), status: 'active', createdAt: Date.now() }
    goals.push(goal)
    return goal
  },
  updateGoal: async (id: string, patch: Record<string, unknown>): Promise<void> => {
    goals = goals.map((g) => (g.id === id ? ({ ...g, ...patch } as Goal) : g))
  },
  removeGoal: async (id: string): Promise<void> => {
    goals = goals.filter((g) => g.id !== id)
  },

  // 其他（浏览器里没有本机可打开的目录，静默忽略）
  openDataDir: async (): Promise<void> => undefined,
  openPath: async (_p: string): Promise<void> => undefined,

  // 流式事件
  onReportToken: (cb: Handler): (() => void) => on('token', cb),
  onReportDone: (cb: Handler): (() => void) => on('done', cb),
  onReportError: (cb: Handler): (() => void) => on('error', cb),

  // 技能树（规则派生，见 ./skills.web）
  getSkillTree: (): Promise<WebTree> => skills.getSkillTree(),
  regrowSkillTree: (): Promise<WebTree> => skills.regrowSkillTree(),
  reorganizeSkillTree: (): Promise<WebTree> => skills.reorganizeSkillTree(),
  moveSkill: (id: string, parentId: string | null, direction?: string): Promise<WebTree> =>
    skills.moveSkill(id, parentId, direction),
  updateSkill: (id: string, patch: SkillUpdatePatch): Promise<WebTree> => skills.updateSkill(id, patch),
  recordPractice: async (input: PracticeInput): Promise<{ tree: WebTree; id: string }> =>
    skills.recordPractice(input.field, input.direction, input.name, input.text, input.date),
  onSkillsGrown: (cb: (e: SkillGrowthEvent) => void): (() => void) => skills.onSkillsGrown(cb)
}
