// 提示词引擎：上下文组装 + 三种导出模板 + 周报 + 知识提取
// 设计原则：防幻觉约束放在系统层管住 AI，输出层只呈现"人话"
import type { ConversationSlice, DayScan, Goal, Settings, TemplateId, Turn } from '../../shared/types'
import { clip, dayOfYear, fmtDateTime } from '../util'
import { SYSTEM_PROMPT, TEMPLATE_INSTRUCTIONS } from '../../shared/prompts'

// 提示词常量放在 shared 层：这里生成时用，Web 演示版的设置页也要读同一份默认值
export { SYSTEM_PROMPT, TEMPLATE_INSTRUCTIONS, TEMPLATE_DISPLAY } from '../../shared/prompts'

// ---------- 上下文组装 ----------

const PER_CONV_CAP = 9000
const TOTAL_CONV_BUDGET = 95_000

function turnExcerpt(turn: Turn): string {
  const limit = turn.role === 'user' ? 1500 : 2600
  const text = turn.text.trim()
  const tail = Math.floor(limit / 2)
  const excerpt = text.length <= limit ? text : text.slice(0, limit - tail) + '\n…\n' + text.slice(-tail)
  return `- ${turn.role === 'user' ? '本人' : '回复'}：${excerpt}`
}

function convToMarkdown(c: ConversationSlice): string {
  const head = [`### ${c.title || '未命名会话'}`]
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
  // 保留最初的诉求，剩余篇幅先给最后的反馈与纠正，再按原顺序呈现。
  if (c.turns.length) {
    const first = turnExcerpt(c.turns[0])
    const tail: string[] = []
    let remaining = PER_CONV_CAP - first.length
    for (let i = c.turns.length - 1; i > 0 && tail.length < 59; i--) {
      const line = turnExcerpt(c.turns[i])
      if (line.length > remaining) break
      tail.push(line)
      remaining -= line.length
    }
    body.push(first)
    if (tail.length + 1 < c.turns.length) body.push('…（中间对话已省略）…')
    body.push(...tail.reverse())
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
  lines.push(`#### ${p.name}`)
  if (p.error) {
    lines.push(`- 扫描出错：${p.error}`)
    return lines.join('\n')
  }
  lines.push(`- 变化：${changeBits.length ? changeBits.join(' / ') : '当日无文件变化'}`)
  if (p.commits.length) {
    lines.push(`- 提交记录（${p.commits.length} 个）：`)
    for (const c of p.commits.slice(0, 30)) {
      lines.push(`  - ${fmtDateTime(c.time)} ${clip(c.message, 150)}`)
    }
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
  const parts: string[] = []
  parts.push(
    `# 待整理的一天\n日期：${scan.date}（本地时间 ${new Date(scan.range.start).toString().slice(0, 24)} 起 24 小时）`
  )
  parts.push('\n# 工作对话（本人提出的要求与回复中的建议，均须核对实际结果）')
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
  parts.push('\n# 文件线索（仅有新增或修改记录时，无法判断写了多少、是否完成）')
  const activeProjects = scan.projects.filter((p) => p.created + p.modified + p.deleted + p.commits.length > 0 || p.uncommitted > 0)
  if (activeProjects.length) parts.push(...activeProjects.map(filesToMarkdown))
  else parts.push('（没有文件变更线索）')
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
  "tags": ["报告确有涉及的主题，材料不足时用空数组"],
  "projects": ["涉及的项目或文件夹名"],
  "accomplishments": ["只摘录已经确认的重要进展，保留尝试、验证、完成之间的区别。可以只有一项或为空数组"],
  "problems": ["遇到的问题，没有则为空数组"],
  "mood": "一个词描述情绪基调，如 平稳 / 高效 / 疲惫 / 焦虑",
  "energy": "high 或 mid 或 low",
  "goals": [{"goalId": "仅当日报内容明显推进了对应目标时包含", "progress": "一句话进展"}]
}`
}
