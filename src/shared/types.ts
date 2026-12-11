// 共享类型定义（主进程 / 渲染进程通用）

export type AgentId = 'trae' | 'codex' | 'antigravity' | 'dsh' | 'kimi' | 'claude' | 'custom'

export type TemplateId = 'review' | 'brief' | 'newspaper' | 'weekly' | 'custom'

export interface TimeRange {
  start: number
  end: number
}

export interface Turn {
  role: 'user' | 'assistant'
  text: string
  at?: number
}

/** Trae memory 风格的结构化摘要 */
export interface MemoryEntry {
  intent?: string
  actions?: string[]
  outcome?: string
  learned?: string[]
  summary?: string
  at?: number
}

/** 一次 AI 会话（或会话片段）的归一化表示 */
export interface ConversationSlice {
  agent: AgentId
  agentLabel: string
  id: string
  title: string
  project?: string
  start?: number
  end?: number
  turns: Turn[]
  memory: MemoryEntry[]
  source: string
  /** 仅能读到元信息（如加密正文），无对话内容 */
  metaOnly?: boolean
}

export interface CommitInfo {
  hash: string
  time: number
  message: string
  files: number
}

export interface FileInfo {
  path: string
  ext: string
  mtime: number
  size: number
  change: 'created' | 'modified'
}

export interface ExtCount {
  ext: string
  count: number
}

export interface ProjectFileStats {
  projectId: string
  name: string
  path: string
  isGit: boolean
  created: number
  modified: number
  deleted: number
  uncommitted: number
  commits: CommitInfo[]
  files: FileInfo[]
  byExt: ExtCount[]
  error?: string
}

export interface AgentScan {
  id: AgentId
  label: string
  enabled: boolean
  paths: string[]
  found: boolean
  conversations: number
  /** 该 Agent 的对话内容加密，无法直接读取 */
  encrypted?: boolean
  /** 给用户的说明（如加密提示与替代方案） */
  notice?: string
  error?: string
}

export interface DayTotals {
  conversations: number
  turns: number
  memories: number
  files: number
  commits: number
  agentsActive: number
}

export interface DayScan {
  date: string
  range: TimeRange
  agents: AgentScan[]
  conversations: ConversationSlice[]
  projects: ProjectFileStats[]
  totals: DayTotals
}

/** AI 从日报中提取的结构化知识 */
export interface ExtractedKnowledge {
  tags: string[]
  projects: string[]
  accomplishments: string[]
  problems: string[]
  mood: string
  energy: 'high' | 'mid' | 'low'
  goals: { goalId: string; progress: string }[]
}

export interface Report {
  id: string
  date: string
  template: TemplateId
  title: string
  content: string
  createdAt: number
  stats: DayTotals & { agents: string[] }
  knowledge?: ExtractedKnowledge
  model?: string
}

export interface Project {
  id: string
  name: string
  path: string
  isGit: boolean
  color: string
  createdAt: number
}

export interface Goal {
  id: string
  title: string
  note: string
  status: 'active' | 'done'
  createdAt: number
}

export interface AISettings {
  baseUrl: string
  apiKey: string
  model: string
  temperature: number
}

export interface AgentSetting {
  enabled: boolean
  paths: string[]
}

export interface Settings {
  ai: AISettings
  agents: Record<AgentId, AgentSetting>
  /** “一天”的起始小时：0 表示 00:00-24:00，6 表示早 6 点到次日早 6 点 */
  dayStartHour: number
  reminder: { enabled: boolean; time: string }
  /** 用户自定义的提示词（只存覆盖项，缺省用内置默认） */
  promptOverrides?: {
    system?: string
    templates?: Partial<Record<TemplateId, string>>
  }
  seededFromEnv?: boolean
  lastRemindDate?: string
}

export interface KnowledgeIndex {
  tags: Record<string, string[]>
}

export interface StreakInfo {
  current: number
  best: number
  weekCount: number
}

export interface AppState {
  settings: Settings
  projects: Project[]
  reports: Report[]
  goals: Goal[]
  knowledge: KnowledgeIndex
  streak: StreakInfo
}

export const AGENT_LABELS: Record<AgentId, string> = {
  trae: 'Trae',
  codex: 'Codex CLI',
  antigravity: 'Antigravity',
  dsh: 'DeepSeek Harness',
  kimi: 'Kimi Code',
  claude: 'Claude Code',
  custom: '自定义目录'
}

export const TEMPLATE_LABELS: Record<TemplateId, string> = {
  review: '深度复盘',
  brief: '速览进度',
  newspaper: '日报头条',
  weekly: '每周回顾',
  custom: '自定义'
}

// ---------- 技能树 ----------

/** 1 种子 → 5 参天，由实践次数 xp 决定 */
export type SkillLevel = 1 | 2 | 3 | 4 | 5

export interface SkillEvidence {
  reportId: string
  date: string
  /** 日报里支撑这次生长的那句话 */
  text: string
}

export interface SkillNode {
  id: string
  name: string
  /** 上级节点；null 表示根（一个领域） */
  parentId: string | null
  /** 实践次数 */
  xp: number
  /** AI 的一句话说明：这个技能是什么 / 为什么长在这里 */
  note?: string
  /** 合并进来的其它叫法，用于识别同义重复 */
  aliases?: string[]
  /** 第一次出现的日子（YYYY-MM-DD） */
  born: string
  evidence: SkillEvidence[]
  /** 修剪后保留在数据里，但不再展示 */
  archived?: boolean
}

/** 串：from 是 to 的基础/前置；并：两者互相配合、并行推进 */
export type SkillLinkKind = 'series' | 'parallel'

export interface SkillLink {
  id: string
  from: string
  to: string
  kind: SkillLinkKind
  note?: string
  createdAt: number
}

/** 一次生长（一篇日报，或重新培育时的一个小批次） */
export interface GrowthEntry {
  id: string
  /** 对应日报的日期 */
  date: string
  reportIds: string[]
  sprouted: string[]
  grown: string[]
  linked: number
  /** 给用户看的一句话 */
  summary: string
  at: number
}

export interface SkillTree {
  nodes: SkillNode[]
  links: SkillLink[]
  /** 生长记录，新的在前 */
  log: GrowthEntry[]
  appliedReportIds: string[]
  updatedAt: number
  /** 还没种到树上的日报篇数（读取时现算，不落盘） */
  pendingReports?: number
}

/** AI 返回的一组"栽培操作"：在已有树上长一长、发新芽、连关系、挪位置、并重复 */
export interface SkillOps {
  grow: { nodeId: string; evidence: string; note?: string }[]
  sprout: { name: string; parentId: string | null; evidence: string; note?: string }[]
  link: { from: string; to: string; kind: SkillLinkKind; note?: string }[]
  move: { nodeId: string; parentId: string; reason?: string }[]
  merge: { fromId: string; intoId: string; reason?: string }[]
  summary: string
}

/** 一篇日报（或一个补种批次）处理完后通知界面 */
export interface SkillGrowthEvent {
  summary: string
  sprouted: number
  grown: number
  linked: number
  /** 这次没长出来时的原因；有值代表失败，之后进来会自动重试 */
  error?: string
  /** 处理完这一批后，还剩多少篇日报没种 */
  pending?: number
}

export const SKILL_LEVELS: { level: SkillLevel; name: string; min: number }[] = [
  { level: 1, name: '种子', min: 1 },
  { level: 2, name: '嫩芽', min: 2 },
  { level: 3, name: '新枝', min: 4 },
  { level: 4, name: '繁茂', min: 7 },
  { level: 5, name: '参天', min: 12 }
]

/** 树的最大层数：1 领域 → 2 方向 → 3 技能 → 4 细分 */
export const SKILL_MAX_DEPTH = 4

export function skillLevel(xp: number): SkillLevel {
  let level: SkillLevel = 1
  for (const l of SKILL_LEVELS) if (xp >= l.min) level = l.level
  return level
}

export function skillLevelName(xp: number): string {
  return SKILL_LEVELS.find((l) => l.level === skillLevel(xp))!.name
}
