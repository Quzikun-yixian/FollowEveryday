// 应用状态：设置/项目/报告/目标/知识索引的持久化与业务操作
import { randomUUID } from 'crypto'
import * as path from 'path'
import type {
  AppState,
  BuiltinAgentId,
  ExtractedKnowledge,
  Goal,
  KnowledgeIndex,
  Project,
  Report,
  Settings,
  StreakInfo
} from '../shared/types'
import { AGENT_LABELS } from '../shared/types'
import { JsonStore } from './store'
import { applyDetected, detectAgents } from './agents'
import type { AgentScan } from '../shared/types'
import { detectGit } from './collectors/files'
import type { EnvConfig } from './env'
import { addDays, fmtDate, parseDate } from './util'

export const PROJECT_COLORS = ['#b5432a', '#3d6b5e', '#8a6d2f', '#4a5d8a', '#7a4a6b', '#3f7a52']

class State {
  settings!: JsonStore<Settings>
  projects!: JsonStore<Project[]>
  reports!: JsonStore<Report[]>
  goals!: JsonStore<Goal[]>
  knowledge!: JsonStore<KnowledgeIndex>
  dataDir = ''

  init(dataDir: string): void {
    this.dataDir = dataDir
    this.settings = new JsonStore<Settings>(dataDir, 'settings', defaultSettings())
    this.projects = new JsonStore<Project[]>(dataDir, 'projects', [])
    this.reports = new JsonStore<Report[]>(dataDir, 'reports', [])
    this.goals = new JsonStore<Goal[]>(dataDir, 'goals', [])
    this.knowledge = new JsonStore<KnowledgeIndex>(dataDir, 'knowledge', { tags: {} })
  }

  async seedIfNeeded(env: EnvConfig): Promise<void> {
    const s = await this.settings.load()
    if (s.seededFromEnv) return
    s.seededFromEnv = true
    if (env.apiKey && !s.ai.apiKey) s.ai.apiKey = env.apiKey
    if (env.baseUrl && (s.ai.baseUrl === defaultSettings().ai.baseUrl)) s.ai.baseUrl = env.baseUrl
    if (env.model && s.ai.model === defaultSettings().ai.model) s.ai.model = env.model
    // 首次启动自动探测 Agent
    const scans = await detectAgents(s)
    const withAgents = applyDetected(s, scans)
    withAgents.seededFromEnv = true
    await this.settings.save({ ...withAgents, ai: s.ai })
  }

  // ---- 设置 ----
  async getSettings(): Promise<Settings> {
    return this.settings.load()
  }

  async saveSettings(patch: Partial<Settings>): Promise<Settings> {
    const s = await this.settings.load()
    const next: Settings = { ...s, ...patch }
    if (patch.ai) next.ai = { ...s.ai, ...patch.ai }
    if (patch.reminder) next.reminder = { ...s.reminder, ...patch.reminder }
    await this.settings.save(next)
    return next
  }

  async detect(): Promise<AgentScan[]> {
    return detectAgents(await this.settings.load())
  }

  async applyDetectedAgents(): Promise<Settings> {
    const s = await this.settings.load()
    const scans = await detectAgents(s)
    const next = applyDetected(s, scans)
    await this.settings.save(next)
    return next
  }

  // ---- 项目 ----
  async listProjects(): Promise<Project[]> {
    return this.projects.load()
  }

  async addProject(dir: string): Promise<Project> {
    const list = await this.projects.load()
    const norm = path.resolve(dir)
    if (list.some((p) => p.path.toLowerCase() === norm.toLowerCase())) {
      throw new Error('该文件夹已关联')
    }
    const isGit = await detectGit(norm)
    const project: Project = {
      id: randomUUID(),
      name: path.basename(norm) || norm,
      path: norm,
      isGit,
      color: PROJECT_COLORS[list.length % PROJECT_COLORS.length],
      createdAt: Date.now()
    }
    await this.projects.save([...list, project])
    return project
  }

  async removeProject(id: string): Promise<void> {
    const list = await this.projects.load()
    await this.projects.save(list.filter((p) => p.id !== id))
  }

  // ---- 报告 ----
  async listReports(): Promise<Report[]> {
    const list = await this.reports.load()
    return [...list].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
  }

  async saveReport(report: Report): Promise<void> {
    const list = await this.reports.load()
    const idx = list.findIndex((r) => r.id === report.id)
    if (idx >= 0) list[idx] = report
    else list.push(report)
    await this.reports.save(list)
    await this.rebuildKnowledge()
  }

  async getReport(id: string): Promise<Report | undefined> {
    return (await this.reports.load()).find((r) => r.id === id)
  }

  async deleteReport(id: string): Promise<void> {
    await this.reports.save((await this.reports.load()).filter((r) => r.id !== id))
    await this.rebuildKnowledge()
  }

  hasReportFor(date: string): boolean {
    return this.reports.get().some((r) => r.date === date)
  }

  // ---- 知识索引 ----
  async rebuildKnowledge(): Promise<void> {
    const list = await this.reports.load()
    const tags: Record<string, string[]> = {}
    for (const r of list) {
      for (const t of r.knowledge?.tags ?? []) {
        const key = t.trim()
        if (!key) continue
        ;(tags[key] ||= []).push(r.id)
      }
    }
    await this.knowledge.save({ tags })
  }

  async getKnowledge(): Promise<KnowledgeIndex> {
    await this.rebuildKnowledge()
    return this.knowledge.load()
  }

  // ---- 目标 ----
  async listGoals(): Promise<Goal[]> {
    return this.goals.load()
  }

  async addGoal(title: string, note: string): Promise<Goal> {
    const list = await this.goals.load()
    const goal: Goal = {
      id: randomUUID(),
      title: title.trim(),
      note: note.trim(),
      status: 'active',
      createdAt: Date.now()
    }
    await this.goals.save([...list, goal])
    return goal
  }

  async updateGoal(id: string, patch: Partial<Goal>): Promise<void> {
    const list = await this.goals.load()
    const idx = list.findIndex((g) => g.id === id)
    if (idx === -1) return
    list[idx] = { ...list[idx], ...patch }
    await this.goals.save(list)
  }

  async removeGoal(id: string): Promise<void> {
    await this.goals.save((await this.goals.load()).filter((g) => g.id !== id))
  }

  // ---- 统计 ----
  computeStreak(): StreakInfo {
    const reports = this.reports.get()
    const days = new Set(reports.map((r) => r.date))
    let current = 0
    let best = 0
    const today = new Date()
    // 当前连续：从今天或昨天往前数
    let cursor = days.has(fmtDate(today)) ? today : addDays(today, -1)
    while (days.has(fmtDate(cursor))) {
      current++
      cursor = addDays(cursor, -1)
    }
    // 历史最佳
    const sorted = [...days].sort()
    let run = 0
    let prev: Date | null = null
    for (const d of sorted) {
      const cur = parseDate(d)
      if (prev && addDays(prev, 1).getTime() === cur.getTime()) run++
      else run = 1
      best = Math.max(best, run)
      prev = cur
    }
    // 本周（周一起）
    const weekStart = new Date(today)
    const dow = (weekStart.getDay() + 6) % 7
    weekStart.setDate(weekStart.getDate() - dow)
    const weekCount = reports.filter((r) => parseDate(r.date) >= weekStart).length
    return { current, best, weekCount }
  }

  async getAppState(): Promise<AppState> {
    const [settings, projects, reports, goals, knowledge] = await Promise.all([
      this.settings.load(),
      this.projects.load(),
      this.listReports(),
      this.goals.load(),
      this.getKnowledge()
    ])
    return { settings, projects, reports, goals, knowledge, streak: this.computeStreak() }
  }
}

function defaultSettings(): Settings {
  const agents = Object.fromEntries(
    (Object.keys(AGENT_LABELS) as BuiltinAgentId[]).map((id) => [id, { enabled: id !== 'custom' && id !== 'trae', paths: [] }])
  ) as unknown as Record<BuiltinAgentId, { enabled: boolean; paths: string[] }>
  return {
    ai: {
      baseUrl: 'https://open.bigmodel.cn/api/coding/paas/v4',
      apiKey: '',
      model: 'glm-4.6',
      temperature: 0.7
    },
    agents,
    customAgents: [],
    dayStartHour: 0,
    reminder: { enabled: true, time: '21:30' }
  }
}

export const state = new State()
