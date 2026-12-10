// 提示词引擎：上下文组装 + 三种导出模板 + 周报 + 知识提取
// 设计原则：防幻觉约束放在系统层管住 AI，输出层只呈现"人话"
import type { DayScan, Goal, Settings, TemplateId } from '../../shared/types'
import { clip, dayOfYear, fmtDateTime } from '../util'
import { SYSTEM_PROMPT, TEMPLATE_INSTRUCTIONS } from '../../shared/prompts'

// 提示词常量放在 shared 层：这里生成时用，Web 演示版的设置页也要读同一份默认值
export { SYSTEM_PROMPT, TEMPLATE_INSTRUCTIONS, TEMPLATE_DISPLAY } from '../../shared/prompts'

// ---------- 上下文组装 ----------

interface ConvLike {
  agent: string
  agentLabel: string
  title: string
  project?: string
  start?: number
  end?: number
  turns: { role: 'user' | 'assistant'; text: string; at?: number }[]
  memory: { intent?: string; actions?: string[]; outcome?: string; learned?: string[]; summary?: string }[]
  metaOnly?: boolean
}

const PER_CONV_CAP = 9000
const TOTAL_CONV_BUDGET = 95_000

function convToMarkdown(c: ConvLike): string {
  const head = [`### [${c.agentLabel}] ${c.title || '未命名会话'}`]
  if (c.project) head.push(`- 项目/目录：${c.project}`)
  if (c.start && c.end && c.end - c.start > 60_000) {
    head.push(`- 时间：${fmtDateTime(c.start)} ~ ${fmtDateTime(c.end)}`)
  } else if (c.start) {
    head.push(`- 时间：${fmtDateTime(c.start)}`)
  }
  const body: string[] = []
  if (c.metaOnly) {
    body.push('- （该会话正文加密无法读取，仅确认当天存在此工作会话）')
  }
  for (const m of c.memory.slice(0, 30)) {
    const parts: string[] = []
    if (m.summary) parts.push(`- 主题：${clip(m.summary, 600)}`)
    if (m.intent) parts.push(`- 意图：${clip(m.intent, 400)}`)
    if (m.actions?.length) parts.push(`- 行动：${m.actions.map((a) => clip(a, 200)).join('；')}`)
    if (m.outcome) parts.push(`- 结果：${clip(m.outcome, 800)}`)
    if (m.learned?.length) parts.push(`- 要点：${m.learned.map((l) => clip(l, 300)).join('；')}`)
    body.push(parts.join('\n'))
  }
  let turnBudget = PER_CONV_CAP
  for (const t of c.turns.slice(0, 60)) {
    if (turnBudget <= 0) {
      body.push('- …（该会话其余内容省略）…')
      break
    }
    const max = t.role === 'user' ? 1500 : 2600
    const text = clip(t.text, Math.min(max, turnBudget))
    turnBudget -= text.length
    body.push(`- ${t.role === 'user' ? '用户' : 'AI'}：${text}`)
  }
  return head.join('\n') + '\n' + body.join('\n')
}

function filesToMarkdown(p: DayScan['projects'][number]): string {
  const lines: string[] = []
  const changeBits: string[] = []
  if (p.created) changeBits.push(`新增 ${p.created}`)
  if (p.modified) changeBits.push(`修改 ${p.modified}`)
  if (p.deleted) changeBits.push(`删除 ${p.deleted}`)
  if (p.uncommitted) changeBits.push(`未提交 ${p.uncommitted}`)
  lines.push(`#### ${p.name}${p.isGit ? '（git 仓库）' : ''} — ${p.path}`)
  if (p.error) {
    lines.push(`- 扫描出错：${p.error}`)
    return lines.join('\n')
  }
  lines.push(`- 变化：${changeBits.length ? changeBits.join(' / ') : '当日无文件变化'}`)
  if (p.commits.length) {
    lines.push(`- 提交记录（${p.commits.length} 个）：`)
    for (const c of p.commits.slice(0, 30)) {
      lines.push(`  - ${fmtDateTime(c.time)} ${c.hash} ${clip(c.message, 150)}（${c.files} 文件）`)
    }
  }
  if (p.byExt.length) {
    lines.push(`- 文件类型分布：${p.byExt.map((e) => `${e.ext}×${e.count}`).join('，')}`)
  }
  if (p.files.length) {
    lines.push(`- 变化文件（${p.files.length} 个，按时间倒序）：`)
    for (const f of p.files.slice(0, 50)) {
      lines.push(`  - [${f.change === 'created' ? '新' : '改'}] ${f.path}（${fmtDateTime(f.mtime)}）`)
    }
  }
  return lines.join('\n')
}

export function buildDayContext(scan: DayScan): string {
  const t = scan.totals
  const parts: string[] = []
  parts.push(
    `# 待整理的一天\n日期：${scan.date}（本地时间 ${new Date(scan.range.start).toString().slice(0, 24)} 起 24 小时）`
  )
  parts.push(
    `当日数据总览：${t.conversations} 个 AI 会话，${t.turns} 条对话消息，${t.memories} 条结构化工作摘要，${t.files} 个文件变化，${t.commits} 次代码提交，${t.agentsActive} 个 AI 工具活跃。`
  )

  // ---- 文件变化 ----
  parts.push('\n# 关联文件夹的变化')
  const activeProjects = scan.projects.filter((p) => p.created + p.modified + p.deleted + p.commits.length > 0 || p.uncommitted > 0)
  if (scan.projects.length === 0) parts.push('（未关联任何文件夹）')
  else if (activeProjects.length === 0) parts.push('（所有关联文件夹当日无变化）')
  else parts.push(...activeProjects.map(filesToMarkdown))

  // ---- AI 会话 ----
  parts.push('\n# AI 对话与工作记录')
  if (scan.conversations.length === 0) {
    parts.push('（当日未发现 AI 会话记录）')
  }
  const convs = [...scan.conversations].sort((a, b) => (b.start ?? 0) - (a.start ?? 0))
  const kept: string[] = []
  let budget = TOTAL_CONV_BUDGET
  for (const c of convs) {
    const md = convToMarkdown(c)
    if (budget - md.length < 0 && kept.length >= 3) break
    kept.unshift(md)
    budget -= md.length
  }
  if (kept.length < convs.length) {
    parts.push(`（共 ${convs.length} 个会话，受篇幅限制展示最近 ${kept.length} 个）`)
  }
  parts.push(...kept)
  return parts.join('\n\n')
}

// ---------- 生效提示词（支持用户覆盖） ----------

/** 取生效的系统提示：用户覆盖优先，否则用内置默认 */
export function effectiveSystemPrompt(overrides?: Settings['promptOverrides']): string {
  const user = overrides?.system?.trim()
  return user ? overrides!.system! : SYSTEM_PROMPT
}

/** 取生效的模板指令并填充占位符（{{date}} / {{dayOfYear}}） */
export function effectiveTemplateInstruction(
  template: TemplateId,
  date: string,
  overrides?: Settings['promptOverrides'],
  customPrompt?: string
): string {
  if (template === 'custom') {
    return `${customPrompt || '请把上面这一天的材料整理成一份清晰的每日记录。'}\n\n（要求：Markdown 输出，中文，严禁虚构，事实全部来自材料。）`
  }
  const user = overrides?.templates?.[template]?.trim()
  const base = user ? overrides!.templates![template]! : TEMPLATE_INSTRUCTIONS[template]
  let out = base.replaceAll('{{date}}', date)
  if (out.includes('{{dayOfYear}}')) {
    out = out.replaceAll('{{dayOfYear}}', String(dayOfYear(date)))
  }
  return out
}

// ---------- 知识提取 ----------

export function knowledgeExtractionPrompt(reportContent: string, goals: Goal[]): string {
  const goalList = goals.length
    ? goals.map((g) => `- id: ${g.id} | 标题: ${g.title}${g.status === 'done' ? '（已完成）' : ''}`).join('\n')
    : '（暂无目标）'
  return `以下是用户 ${'{{date}}'} 的日报内容和目标列表，请提取结构化知识。

目标列表：
${goalList}

日报内容：
"""
${clip(reportContent, 12000)}
"""

只输出一个 JSON 对象，不要输出任何其他文字。格式：
{
  "tags": ["5-10 个主题标签，简短中文或通用英文，如 前端开发 / SolidWorks建模 / 课程设计"],
  "projects": ["涉及的项目或文件夹名"],
  "accomplishments": ["2-6 条具体成果，每条一句话"],
  "problems": ["遇到的问题，没有则为空数组"],
  "mood": "一个词描述情绪基调，如 平稳 / 高效 / 疲惫 / 焦虑",
  "energy": "high 或 mid 或 low",
  "goals": [{"goalId": "仅当日报内容明显推进了对应目标时包含", "progress": "一句话进展"}],
  "tomorrowFocus": "给明天的一句聚焦建议，不超过 40 字"
}`
}
