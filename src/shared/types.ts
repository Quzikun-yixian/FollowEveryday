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
  tomorrowFocus: string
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
