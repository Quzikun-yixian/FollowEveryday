// 日报生成：采集 → 组装上下文 → 调用 AI → 存储 → 知识提取
import { randomUUID } from 'crypto'
import type { DayScan, ExtractedKnowledge, Goal, Report, TemplateId } from '../shared/types'
import { collectDay, collectRange } from './collectors'
import { streamChat, type ChatMessage } from './ai/client'
import {
  buildDayContext,
  effectiveSystemPrompt,
  effectiveTemplateInstruction,
  knowledgeExtractionPrompt
} from './ai/prompts'
import { addDays, extractJson, fmtDate } from './util'
import { state } from './state'

function normalizeKnowledge(raw: Record<string, unknown> | null): ExtractedKnowledge {
  const strArr = (v: unknown): string[] =>
    Array.isArray(v) ? v.filter((x) => typeof x === 'string' && x.trim()).map((x) => x.trim().slice(0, 60)) : []
  const goals = Array.isArray(raw?.goals)
    ? (raw!.goals as unknown[])
        .map((g) => {
          const o = g as { goalId?: string; progress?: string }
          return o && typeof o.goalId === 'string' && typeof o.progress === 'string'
            ? { goalId: o.goalId, progress: o.progress.slice(0, 300) }
            : null
        })
        .filter((g): g is { goalId: string; progress: string } => !!g)
    : []
  const energy = ['high', 'mid', 'low'].includes(raw?.energy as string) ? (raw!.energy as 'high' | 'mid' | 'low') : 'mid'
  return {
    tags: [...new Set(strArr(raw?.tags))].slice(0, 12),
    projects: strArr(raw?.projects).slice(0, 10),
    accomplishments: strArr(raw?.accomplishments).slice(0, 8),
    problems: strArr(raw?.problems).slice(0, 8),
    mood: typeof raw?.mood === 'string' ? raw.mood.slice(0, 20) : '',
    energy,
    goals,
    tomorrowFocus: typeof raw?.tomorrowFocus === 'string' ? raw.tomorrowFocus.slice(0, 120) : ''
  }
}

export async function extractKnowledge(
  report: Report,
  goals: Goal[]
): Promise<ExtractedKnowledge | undefined> {
  try {
    const settings = await state.getSettings()
    if (!settings.ai.apiKey) return undefined
    const prompt = knowledgeExtractionPrompt(report.content, goals).replace('{{date}}', report.date)
    const text = await streamChat({
      ai: { ...settings.ai, temperature: 0.2 },
      messages: [
        { role: 'system', content: '你是严谨的信息提取器，只输出合法 JSON，不输出任何多余文字。' },
        { role: 'user', content: prompt }
      ],
      timeoutMs: 120_000
    })
    return normalizeKnowledge(extractJson(text))
  } catch {
    return undefined
  }
}

function extractTitle(content: string, fallback: string): string {
  const m = content.match(/^#\s+(.+)$/m) || content.match(/\*\*(.+?)\*\*/)
  return (m ? m[1].trim() : fallback).slice(0, 100)
}

export interface GenerateOptions {
  date: string
  template: TemplateId
  customPrompt?: string
  onToken?: (token: string) => void
  signal?: AbortSignal
}

export async function generateDaily(opts: GenerateOptions): Promise<Report> {
  const settings = await state.getSettings()
  if (!settings.ai.apiKey) throw new Error('尚未配置 API Key，请到「设置」中填写')
  const projects = await state.listProjects()

  const scan = await collectDay(opts.date, settings, projects)
  if (scan.totals.conversations === 0 && scan.totals.files === 0 && scan.totals.commits === 0) {
    throw new Error(`没有采集到 ${opts.date} 的任何工作痕迹。请确认：\n1) 已关联当天工作过的文件夹\n2) AI 数据源已启用且路径正确（设置 → 一键检测）\n3) 日期选择无误`)
  }

  const context = buildDayContext(scan)
  const messages: ChatMessage[] = [
    { role: 'system', content: effectiveSystemPrompt(settings.promptOverrides) },
    {
      role: 'user',
      content: `${context}\n\n---\n\n${effectiveTemplateInstruction(opts.template, opts.date, settings.promptOverrides, opts.customPrompt)}`
    }
  ]

  const content = await streamChat({
    ai: settings.ai,
    messages,
    onToken: opts.onToken,
    signal: opts.signal
  })

  const report: Report = {
    id: randomUUID(),
    date: opts.date,
    template: opts.template,
    title: extractTitle(content, `${opts.date} ${opts.template === 'custom' ? '自定义记录' : ''}`),
    content,
    createdAt: Date.now(),
    stats: {
      ...scan.totals,
      agents: scan.agents.filter((a) => a.conversations > 0).map((a) => a.label)
    },
    model: settings.ai.model
  }

  const goals = await state.listGoals()
  const knowledge = await extractKnowledge(report, goals)
  if (knowledge) report.knowledge = knowledge
  await state.saveReport(report)
  return report
}

export interface WeeklyOptions {
  days?: number
  onToken?: (token: string) => void
  signal?: AbortSignal
}

export async function generateWeekly(opts: WeeklyOptions): Promise<Report> {
  const settings = await state.getSettings()
  if (!settings.ai.apiKey) throw new Error('尚未配置 API Key，请到「设置」中填写')
  const projects = await state.listProjects()
  const days = opts.days ?? 7
  const today = new Date()
  const end = fmtDate(addDays(today, -1))
  const start = fmtDate(addDays(today, -days))

  const scans = await collectRange(start, end, settings, projects)
  const total = scans.reduce(
    (acc, s) => ({
      conversations: acc.conversations + s.totals.conversations,
      turns: acc.turns + s.totals.turns,
      memories: acc.memories + s.totals.memories,
      files: acc.files + s.totals.files,
      commits: acc.commits + s.totals.commits,
      agentsActive: acc.agentsActive + s.totals.agentsActive
    }),
    { conversations: 0, turns: 0, memories: 0, files: 0, commits: 0, agentsActive: 0 }
  )
  if (total.conversations === 0 && total.files === 0 && total.commits === 0) {
    throw new Error(`最近 ${days} 天没有采集到任何工作痕迹，请检查数据源配置`)
  }

  // 按天组织材料，单日预算减半
  const daySections = scans.map((s) => {
    const dayContext = buildDayContext(s)
    return clipTo(dayContext, 14000)
  })
  const context = daySections.join('\n\n---\n\n')
  const messages: ChatMessage[] = [
    { role: 'system', content: effectiveSystemPrompt(settings.promptOverrides) },
    {
      role: 'user',
      content: `# 最近 ${days} 天的工作材料（按天分组）\n\n${context}\n\n---\n\n${effectiveTemplateInstruction('weekly', `${start} ~ ${end}`, settings.promptOverrides)}`
    }
  ]
  const content = await streamChat({
    ai: settings.ai,
    messages,
    onToken: opts.onToken,
    signal: opts.signal
  })
  const report: Report = {
    id: randomUUID(),
    date: end,
    template: 'weekly',
    title: extractTitle(content, `每周回顾 ${start} ~ ${end}`),
    content,
    createdAt: Date.now(),
    stats: { ...total, agents: [...new Set(scans.flatMap((s) => s.agents.filter((a) => a.conversations > 0).map((a) => a.label)))] },
    model: settings.ai.model
  }
  const goals = await state.listGoals()
  const knowledge = await extractKnowledge(report, goals)
  if (knowledge) report.knowledge = knowledge
  await state.saveReport(report)
  return report
}

function clipTo(text: string, max: number): string {
  if (text.length <= max) return text
  return text.slice(0, max) + '\n…（该日材料过长，已截断）…'
}
