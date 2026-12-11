// Web 演示版的示例数据：项目、目标、统计与正文合成
// 每天的素材在 ./days（示例库），日期都相对"今天"生成，评审无论哪天打开，昨天都有内容可看。
// 数据源与真实产品一致：Trae 的对话库加密，读取的是导出后放在文件夹里的聊天记录（自定义目录）；Codex、Claude 可直接读。
import type { DayTotals, Goal, Project, Report, TemplateId } from '../../../shared/types'
import { addDays, dayOfYear, fmtDate, parseDate } from '../util'

import { DEMO_DAYS } from './days'
import type { DemoAgent, DemoDay } from './days'
export type { DemoAgent, DemoCommit, DemoFiles, DemoSession, DemoDay, DemoTemplate } from './days'

export type DayStats = DayTotals & { agents: string[] }

export const AGENT_NAMES: Record<DemoAgent, string> = { custom: 'Trae', codex: 'Codex CLI', claude: 'Claude Code' }

const PALETTE = ['#b5432a', '#3d6b5e', '#8a6d2f', '#4a5d8a', '#7a4a6b', '#3f7a52']

export const DEMO_PROJECTS: Project[] = [
  { id: 'p-fed', name: 'FollowEveryday', path: 'D:\\Study\\FollowEveryday', isGit: true, color: PALETTE[0], createdAt: daysAgoTs(27) },
  { id: 'p-robot', name: '机器人课程设计', path: 'E:\\科研\\机器人课程设计', isGit: true, color: PALETTE[1], createdAt: daysAgoTs(41) },
  { id: 'p-notes', name: '文献笔记', path: 'E:\\科研\\文献笔记', isGit: false, color: PALETTE[2], createdAt: daysAgoTs(60) }
]

export const DEMO_GOALS: Goal[] = [
  {
    id: 'g-contest',
    title: '「每日迹」参加 TRAE 创造力大赛',
    note: '做出可公开体验的 Web 演示版，备齐社区帖子、演示视频和开发过程材料。',
    status: 'active',
    createdAt: daysAgoTs(27)
  },
  {
    id: 'g-robot',
    title: '机器人课程设计：完成底盘装配体',
    note: '零件建模、装配与干涉检查，两周内完成。',
    status: 'active',
    createdAt: daysAgoTs(41)
  },
  {
    id: 'g-paper',
    title: '读完 3 篇机械臂力控文献',
    note: '各写一页笔记，整理出能用在课程设计里的控制方案。',
    status: 'active',
    createdAt: daysAgoTs(20)
  },
  { id: 'g-habit', title: '连续 14 天留下日报', note: '', status: 'done', createdAt: daysAgoTs(30) }
]

/** 每个项目里"会被改动"的文件，按名称取样 */
const FILE_POOLS: Record<string, string[]> = {
  FollowEveryday: [
    'src/main/collectors/index.ts',
    'src/main/collectors/trae.ts',
    'src/main/util.ts',
    'src/main/generator.ts',
    'src/main/ai/prompts.ts',
    'src/main/ipc.ts',
    'src/main/traeWatcher.ts',
    'src/renderer/src/pages/Home.tsx',
    'src/renderer/src/pages/Timeline.tsx',
    'src/renderer/src/pages/Settings.tsx',
    'src/renderer/src/styles.css',
    'src/renderer/src/mock/data.ts',
    'package.json',
    'docs/演示视频分镜.md'
  ],
  机器人课程设计: ['底盘框架.SLDPRT', '电机座.SLDPRT', '轮组.SLDPRT', '减速器.SLDPRT', '横梁.SLDPRT', '底盘装配体.SLDASM', '课程设计说明书.docx'],
  文献笔记: ['阻抗控制与导纳控制.md', '力控文献笔记.md', '综述提纲.md', '机械臂动力学.md']
}

export function projectFiles(name: string): string[] {
  return FILE_POOLS[name] ?? ['README.md', 'notes.md']
}

export function dateAgo(offset: number): string {
  return fmtDate(addDays(new Date(), -offset))
}

function daysAgoTs(offset: number): number {
  return parseDate(dateAgo(offset)).getTime() + 10 * 3600_000
}

/** 可复现的伪随机：同一个种子每次得到同一串数，保证同一天的示例数据稳定 */
export function seeded(seed: string): () => number {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  let a = h >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}


// ---------------------------------------------------------------- 统计与正文合成

export function dayStats(day: DemoDay): DayStats {
  const byAgent = new Map<DemoAgent, number>()
  let turns = 0
  for (const s of day.sessions) {
    byAgent.set(s.agent, (byAgent.get(s.agent) ?? 0) + 1)
    turns += s.turns
  }
  let files = 0
  let commits = 0
  for (const f of day.files) {
    files += (f.created ?? 0) + (f.modified ?? 0)
    commits += f.commits?.length ?? 0
  }
  return {
    conversations: day.sessions.length,
    turns,
    memories: day.memories,
    files,
    commits,
    agentsActive: byAgent.size,
    agents: [...byAgent.keys()].map((a) => AGENT_NAMES[a])
  }
}

/** 取一段话的第一句：条目式的写法里，一句就是一条 */
function leadOf(paragraph: string): string {
  const end = paragraph.indexOf('。')
  return end >= 0 ? paragraph.slice(0, end + 1) : paragraph
}

/** 速览进度的一条：第一句太短就带上第二句，免得整条只剩一句话、话说一半 */
function itemOf(paragraph: string): string {
  const first = leadOf(paragraph)
  if (first.length >= 30 || first.length >= paragraph.length) return first
  return first + leadOf(paragraph.slice(first.length))
}

/** 速览进度：每个细节写成一条，一条一行 */
export function briefOf(day: DemoDay): string {
  const items = day.details.map(itemOf)
  if (items.length === 0) items.push(...day.knowledge.accomplishments)
  return items.map((item) => `- ${item}`).join('\n')
}

/** 三种版式都由当天的细节合成：复盘是连贯的段落，头条给每段加一句加粗的导语 */
export function contentFor(day: DemoDay, date: string, template: TemplateId): string {
  if (template === 'brief') return briefOf(day)
  const [lead, ...rest] = day.details.length ? day.details : day.knowledge.accomplishments
  if (template === 'newspaper') {
    const headline = day.headline ?? day.knowledge.accomplishments[0] ?? day.summary
    return [
      `【每日迹日报】${date} · 第 ${dayOfYear(date)} 期`,
      `# ${headline}`,
      lead,
      // 加粗的导语后面留一个空格：紧贴汉字时 Markdown 不认这对星号
      ...rest.map((d) => {
        const head = leadOf(d)
        const tail = d.slice(head.length)
        return tail ? `**${head}** ${tail}` : `**${head}**`
      }),
      day.note
    ]
      .filter(Boolean)
      .join('\n\n')
  }
  return [`# 今日复盘 · ${date}`, lead, ...rest, day.note].filter(Boolean).join('\n\n')
}

export function extractTitle(content: string, fallback: string): string {
  const m = content.match(/^#\s+(.+)$/m)
  return (m ? m[1].trim() : fallback).slice(0, 100)
}

export function sumStats(reports: Report[]): DayStats {
  const out: DayStats = { conversations: 0, turns: 0, memories: 0, files: 0, commits: 0, agentsActive: 0, agents: [] }
  for (const r of reports) {
    out.conversations += r.stats.conversations
    out.turns += r.stats.turns
    out.memories += r.stats.memories
    out.files += r.stats.files
    out.commits += r.stats.commits
    for (const a of r.stats.agents) if (!out.agents.includes(a)) out.agents.push(a)
  }
  out.agentsActive = out.agents.length
  return out
}

/** 把一段日期范围内的日报排成一篇周报 */
export function composeWeekly(
  reports: Report[],
  start: string,
  end: string,
  summaryOf: (date: string) => string | undefined
): string {
  const byDate = new Map(reports.map((r) => [r.date, r]))
  const rows: string[] = []
  const accomplishments: { date: string; text: string }[] = []
  const tags = new Map<string, number>()
  const energy = { high: 0, mid: 0, low: 0 }
  const problems = new Set<string>()
  let cursor = parseDate(start)
  const stop = parseDate(end)
  let withData = 0
  while (cursor <= stop) {
    const key = fmtDate(cursor)
    const md = `${cursor.getMonth() + 1}/${cursor.getDate()}`
    const k = byDate.get(key)?.knowledge
    if (k) {
      withData++
      rows.push(`| ${md} | ${summaryOf(key) ?? '—'} | ${k.accomplishments[0] ?? '—'} |`)
      for (const a of k.accomplishments) accomplishments.push({ date: md, text: a })
      for (const t of k.tags) tags.set(t, (tags.get(t) ?? 0) + 1)
      energy[k.energy]++
      for (const p of k.problems) problems.add(p)
    }
    cursor = addDays(cursor, 1)
  }

  const topTags = [...tags.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map((e) => e[0])
  const mainLine = topTags.length ? `这 ${withData} 天留下的记录主要围绕${topTags.map((t) => `「${t}」`).join('、')}展开。` : '材料里没体现这周的主线。'
  const pace =
    energy.low > 0
      ? `有 ${energy.low} 天状态偏低，${energy.high} 天精力充沛，节奏不算均匀。`
      : `${energy.high} 天精力充沛，整体节奏比较稳。`

  return `# 本周回顾 · ${start} ~ ${end}

## 这周的主线
${mainLine}

## 分日速览
| 日期 | 在忙什么 | 进展 |
| --- | --- | --- |
${rows.join('\n')}

## 拿得出手的成果
${accomplishments
  .slice(-5)
  .reverse()
  .map((a) => `- ${a.text}（${a.date}）`)
  .join('\n')}

## 一些观察
${pace}这是按日报里的状态标注推测的，仅供参考。
${
  problems.size
    ? `这几天记录到的小插曲：${[...problems].slice(0, 2).join('；').replace(/([^。！？])$/, '$1。')}`
    : '这一周没有记录到卡住的地方。'
}`
}

// ---------------------------------------------------------------- 组装

export interface Demo {
  reports: Report[]
  days: Map<string, DemoDay>
  summaryOf: (date: string) => string | undefined
}

function createdAtOf(date: string, weekly = false): number {
  const minutes = weekly ? 23 * 60 : 21 * 60 + 40 + Math.floor(seeded(date)() * 50)
  return parseDate(date).getTime() + minutes * 60_000
}

export function buildDemo(): Demo {
  const days = new Map<string, DemoDay>()
  const summaries = new Map<string, string>()
  const reports: Report[] = []
  for (const day of DEMO_DAYS) {
    const date = dateAgo(day.offset)
    days.set(date, day)
    summaries.set(date, day.summary)
    const content = contentFor(day, date, day.template)
    reports.push({
      id: `demo-${date}-${day.template}`,
      date,
      template: day.template,
      title: extractTitle(content, `${date} · ${day.template === 'brief' ? '速览进度' : '今日记录'}`),
      content,
      createdAt: createdAtOf(date),
      stats: dayStats(day),
      knowledge: day.knowledge,
      model: 'demo'
    })
  }
  // 两篇已经生成过的周报：分别覆盖 上上周 ~ 上周、上周 ~ 本周 的 7 天
  const summaryOf = (d: string): string | undefined => summaries.get(d)
  for (const offset of [10, 3]) {
    const end = dateAgo(offset)
    const start = dateAgo(offset + 6)
    const inRange = reports.filter((r) => r.date >= start && r.date <= end)
    if (inRange.length === 0) continue
    const content = composeWeekly(inRange, start, end, summaryOf)
    reports.push({
      id: `demo-${end}-weekly`,
      date: end,
      template: 'weekly',
      title: extractTitle(content, `每周回顾 ${start} ~ ${end}`),
      content,
      createdAt: createdAtOf(end, true),
      stats: sumStats(inRange),
      model: 'demo'
    })
  }
  return { reports, days, summaryOf }
}
