import type {
  AgentScan,
  AppState,
  DayScan,
  Goal,
  Project,
  ProjectFileStats,
  Report,
  SkillGrowthEvent
} from '../../shared/types'
import type { PracticeInput, SkillUpdatePatch, WebTree } from '../../shared/skills/hierarchy'
import { mockApi } from './mock/api'
import { isDemoMode } from './demoMode'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const f = (): any => (window as unknown as { fed?: unknown }).fed

/** 桌面端（Electron）才有 preload 注入的 window.fed */
export const isDesktop = !!f()
/** 当前是否在使用内置示例数据：浏览器里打开，或桌面端手动开启了演示模式 */
export const isDemo = !isDesktop || isDemoMode()

export interface StreamEvent {
  reqId: string
  token?: string
  report?: Report
  message?: string
}

const desktopApi = {
  getState: (): Promise<AppState> => f().getState(),
  detectAgents: (): Promise<AgentScan[]> => f().detectAgents(),
  applyDetectedAgents: (): Promise<unknown> => f().applyDetectedAgents(),
  saveSettings: (patch: Record<string, unknown>): Promise<unknown> => f().saveSettings(patch),
  testAI: (ai?: unknown): Promise<{ ok: boolean; message: string }> => f().testAI(ai),
  getPromptDefaults: (): Promise<{ system: string; templates: Record<string, string> }> =>
    f().getPromptDefaults(),

  scanDay: (date: string): Promise<DayScan> => f().scanDay(date),
  quickActivity: (days?: number): Promise<Record<string, number>> => f().quickActivity(days),

  generateReport: (payload: { date: string; template: string; customPrompt?: string }): Promise<string> =>
    f().generateReport(payload),
  generateWeekly: (days?: number): Promise<string> => f().generateWeekly(days),
  cancelGenerate: (reqId: string): Promise<void> => f().cancelGenerate(reqId),

  listReports: (): Promise<Report[]> => f().listReports(),
  getReport: (id: string): Promise<Report | undefined> => f().getReport(id),
  saveReport: (id: string, content: string): Promise<Report> => f().saveReport(id, content),
  deleteReport: (id: string): Promise<void> => f().deleteReport(id),
  exportReport: (id: string): Promise<{ canceled: boolean; filePath?: string }> => f().exportReport(id),

  addProject: (): Promise<Project | null> => f().addProject(),
  removeProject: (id: string): Promise<void> => f().removeProject(id),
  projectActivity: (id: string): Promise<ProjectFileStats | null> => f().projectActivity(id),

  addGoal: (title: string, note: string): Promise<Goal> => f().addGoal(title, note),
  updateGoal: (id: string, patch: Record<string, unknown>): Promise<void> => f().updateGoal(id, patch),
  removeGoal: (id: string): Promise<void> => f().removeGoal(id),

  openDataDir: (): Promise<void> => f().openDataDir(),
  openPath: (p: string): Promise<void> => f().openPath(p),

  onReportToken: (cb: (e: StreamEvent) => void): (() => void) => f().onReportToken(cb),
  onReportDone: (cb: (e: StreamEvent) => void): (() => void) => f().onReportDone(cb),
  onReportError: (cb: (e: StreamEvent) => void): (() => void) => f().onReportError(cb),

  // 技能树
  getSkillTree: (): Promise<WebTree> => f().getSkillTree(),
  regrowSkillTree: (): Promise<WebTree> => f().regrowSkillTree(),
  reorganizeSkillTree: (): Promise<WebTree> => f().reorganizeSkillTree(),
  moveSkill: (id: string, parentId: string | null, direction?: string): Promise<WebTree> =>
    f().moveSkill(id, parentId, direction),
  updateSkill: (id: string, patch: SkillUpdatePatch): Promise<WebTree> => f().updateSkill(id, patch),
  recordPractice: (input: PracticeInput): Promise<{ tree: WebTree; id: string }> => f().recordPractice(input),
  onSkillsGrown: (cb: (e: SkillGrowthEvent) => void): (() => void) => f().onSkillsGrown(cb)
}

type DesktopApi = typeof desktopApi

/** 真实数据走桌面 IPC；演示模式走内置示例数据与本地模拟生成（见 ./mock） */
export const api: DesktopApi = isDemo ? mockApi : desktopApi
