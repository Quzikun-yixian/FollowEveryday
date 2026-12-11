// 采集编排：把所有数据源汇聚成一份 DayScan
import type {
  AgentId,
  AgentScan,
  ConversationSlice,
  DayScan,
  MemoryEntry,
  Project,
  Settings,
  Turn
} from '../../shared/types'
import { detectAgents } from '../agents'
import { addDays, dayRange, fmtDate, parseDate, walkDir } from '../util'
import { collectCodex } from './codex'
import { collectAntigravity } from './antigravity'
import { collectDsh } from './dsh'
import { collectGeneric } from './generic'
import { collectProjectFiles } from './files'
import { promises as fs, readFileSync } from 'fs'
import * as path from 'path'

function emptyTotals(): DayScan['totals'] {
  return { conversations: 0, turns: 0, memories: 0, files: 0, commits: 0, agentsActive: 0 }
}

async function collectAgent(
  id: AgentId,
  label: string,
  paths: string[],
  range: { start: number; end: number },
  isCustom = false
): Promise<ConversationSlice[]> {
  if (isCustom) return collectDirDocs(paths, range, id, label)
  switch (id) {
    case 'trae':
      return collectDirDocs(paths, range, 'trae', label)
    case 'codex':
      return collectCodex(paths, range)
    case 'antigravity':
      return Promise.resolve(collectAntigravity(paths, range))
    case 'dsh':
      return collectDsh(paths, range)
    case 'kimi':
      return collectGeneric(paths, range, { agent: 'kimi', agentLabel: 'Kimi Code', trustLineTime: false })
    case 'claude':
      return collectGeneric(paths, range, { agent: 'claude', agentLabel: 'Claude Code', trustLineTime: true })
    case 'custom':
      return collectDirDocs(paths, range, 'custom', label)
    default:
      return collectDirDocs(paths, range, id, label)
  }
}

/** 通用导出/自定义目录：jsonl 按会话解析，md/txt 作为工作笔记/导出聊天记录 */
async function collectDirDocs(
  paths: string[],
  range: { start: number; end: number },
  agent: AgentId,
  agentLabel: string
): Promise<ConversationSlice[]> {
  const out = await collectGeneric(paths, range, { agent, agentLabel, trustLineTime: false })
  for (const root of paths) {
    const docs = await walkDir(root, { exts: ['md', 'markdown', 'txt'], maxFiles: 500, timeBudgetMs: 4000 })
    for (const f of docs) {
      if (f.mtime < range.start || f.mtime >= range.end) continue
      try {
        const content = readFileSync(f.path, 'utf8')
        if (!content.trim()) continue
        out.push({
          agent,
          agentLabel,
          id: f.path,
          title: path.basename(f.path),
          project: path.basename(path.dirname(f.path)),
          start: f.mtime,
          end: f.mtime,
          turns: [{ role: 'assistant', text: content.slice(0, 8000), at: f.mtime }],
          memory: [],
          source: f.path
        })
      } catch {
        /* ignore */
      }
    }
  }
  return out
}

export async function collectDay(
  date: string,
  settings: Settings,
  projects: Project[]
): Promise<DayScan> {
  const range = dayRange(date, settings.dayStartHour || 0)
  const agentScans = await detectAgents(settings)
  const conversations: ConversationSlice[] = []

  await Promise.all(
    agentScans.map(async (a) => {
      if (!a.enabled || !a.found || !a.paths.length) return
      try {
        const slices = await collectAgent(a.id, a.label, a.paths, range, a.isCustom)
        conversations.push(...slices)
        a.conversations = slices.length
      } catch (e) {
        a.error = e instanceof Error ? e.message : String(e)
      }
    })
  )

  conversations.sort((x, y) => (x.start ?? 0) - (y.start ?? 0))

  const projectStats = await Promise.all(projects.map((p) => collectProjectFiles(p, range)))

  const totals = emptyTotals()
  totals.conversations = conversations.length
  for (const c of conversations) {
    totals.turns += c.turns.length
    totals.memories += c.memory.length
  }
  for (const p of projectStats) {
    totals.files += p.created + p.modified
    totals.commits += p.commits.length
  }
  totals.agentsActive = agentScans.filter((a) => a.enabled && a.found && a.conversations > 0).length

  return { date, range, agents: agentScans, conversations, projects: projectStats, totals }
}

/** 采集一段日期范围（含首尾），逐天收集 */
export async function collectRange(
  startDate: string,
  endDate: string,
  settings: Settings,
  projects: Project[]
): Promise<DayScan[]> {
  const out: DayScan[] = []
  let d = parseDate(startDate)
  const end = parseDate(endDate)
  while (d.getTime() <= end.getTime()) {
    out.push(await collectDay(fmtDate(d), settings, projects))
    d = addDays(d, 1)
  }
  return out
}

/** 渲染进程用的轻量预览：裁剪对话内容，只保留计数与样例 */
export function trimScanForPreview(scan: DayScan): DayScan {
  const clipTurn = (t: Turn): Turn => ({ ...t, text: t.text.slice(0, 200) })
  const clipMem = (m: MemoryEntry): MemoryEntry => ({
    ...m,
    outcome: m.outcome?.slice(0, 200),
    summary: m.summary?.slice(0, 200)
  })
  return {
    ...scan,
    conversations: scan.conversations.map((c) => ({
      ...c,
      turns: c.turns.slice(0, 3).map(clipTurn),
      memory: c.memory.slice(0, 2).map(clipMem)
    })),
    projects: scan.projects.map((p) => ({ ...p, files: p.files.slice(0, 5), commits: p.commits.slice(0, 5) }))
  }
}

/** 快速活动探测：一次遍历把文件 mtime 分桶到天（用于热力图，不解析内容） */
export async function quickActivity(
  days: number,
  settings: Settings,
  projects: Project[]
): Promise<Record<string, number>> {
  const bucket = new Map<string, number>()
  const now = Date.now()
  const since = new Date()
  since.setHours(0, 0, 0, 0)
  since.setDate(since.getDate() - (days - 1))
  const sinceMs = since.getTime()

  const add = (mtime: number) => {
    if (mtime < sinceMs || mtime > now) return
    const d = new Date(mtime)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    bucket.set(key, (bucket.get(key) || 0) + 1)
  }

  const agentScans = await detectAgents(settings)
  const tasks: Promise<void>[] = []
  for (const a of agentScans) {
    if (!a.enabled || !a.found || !a.paths.length) continue
    const isDocBased = a.isCustom || a.id === 'trae' || a.id === 'custom'
    for (const p of a.paths) {
      tasks.push(
        walkDir(p, { maxFiles: 4000, timeBudgetMs: 3000 }).then((entries) => {
          for (const e of entries) {
            if (a.id === 'antigravity') {
              if (e.path.includes(`${path.sep}conversations${path.sep}`)) add(e.mtime)
            } else if (isDocBased && /\.(jsonl|zst|zstd|json|md|markdown|txt)$/i.test(e.path)) {
              add(e.mtime)
            } else if (/\.(jsonl|zst|zstd|json)$/.test(e.path)) {
              add(e.mtime)
            }
          }
        })
      )
    }
  }
  for (const p of projects) {
    tasks.push(
      walkDir(p.path, { maxFiles: 3000, timeBudgetMs: 2500, skipDotDirs: true }).then((entries) => {
        for (const e of entries) add(e.mtime)
      })
    )
  }
  await Promise.allSettled(tasks)

  // 归一化为 0-4 强度
  const out: Record<string, number> = {}
  for (let i = 0; i < days; i++) {
    const d = new Date(since)
    d.setDate(d.getDate() + i)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const n = bucket.get(key) || 0
    out[key] = n === 0 ? 0 : n < 5 ? 1 : n < 15 ? 2 : n < 40 ? 3 : 4
  }
  return out
}
