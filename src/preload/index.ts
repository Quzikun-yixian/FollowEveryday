// Preload：向渲染进程暴露类型安全的 API
import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'

export interface ReportStreamEvent {
  reqId: string
  token?: string
  report?: unknown
  message?: string
}

const api = {
  // 状态
  getState: () => ipcRenderer.invoke('state:get'),
  detectAgents: () => ipcRenderer.invoke('agents:detect'),
  applyDetectedAgents: () => ipcRenderer.invoke('agents:applyDetected'),
  saveSettings: (patch: unknown) => ipcRenderer.invoke('settings:save', patch),
  testAI: (ai?: unknown) => ipcRenderer.invoke('ai:test', ai),
  getPromptDefaults: () => ipcRenderer.invoke('prompts:defaults'),

  // 采集
  scanDay: (date: string) => ipcRenderer.invoke('day:scan', date),
  quickActivity: (days?: number) => ipcRenderer.invoke('activity:quick', days),

  // 生成
  generateReport: (payload: { date: string; template: string; customPrompt?: string }) =>
    ipcRenderer.invoke('report:generate', payload),
  generateWeekly: (days?: number) => ipcRenderer.invoke('report:weekly', { days }),
  cancelGenerate: (reqId: string) => ipcRenderer.invoke('report:cancel', reqId),

  // 报告
  listReports: () => ipcRenderer.invoke('report:list'),
  getReport: (id: string) => ipcRenderer.invoke('report:get', id),
  saveReport: (id: string, content: string) => ipcRenderer.invoke('report:save', { id, content }),
  deleteReport: (id: string) => ipcRenderer.invoke('report:delete', id),
  exportReport: (id: string) => ipcRenderer.invoke('report:export', id),

  // 项目
  addProject: () => ipcRenderer.invoke('project:add'),
  removeProject: (id: string) => ipcRenderer.invoke('project:remove', id),
  projectActivity: (id: string) => ipcRenderer.invoke('project:activity', id),

  // 目标
  addGoal: (title: string, note: string) => ipcRenderer.invoke('goal:add', { title, note }),
  updateGoal: (id: string, patch: Record<string, unknown>) => ipcRenderer.invoke('goal:update', { id, ...patch }),
  removeGoal: (id: string) => ipcRenderer.invoke('goal:remove', id),

  // 其他
  openDataDir: () => ipcRenderer.invoke('shell:openDataDir'),
  openPath: (p: string) => ipcRenderer.invoke('shell:openPath', p),

  // 技能树
  getSkillTree: () => ipcRenderer.invoke('skills:get'),
  regrowSkillTree: () => ipcRenderer.invoke('skills:regrow'),
  reorganizeSkillTree: () => ipcRenderer.invoke('skills:reorganize'),
  moveSkill: (id: string, parentId: string | null, direction?: string) =>
    ipcRenderer.invoke('skills:move', { id, parentId, direction }),
  updateSkill: (id: string, patch: unknown) => ipcRenderer.invoke('skills:update', { id, patch }),
  recordPractice: (input: unknown) => ipcRenderer.invoke('skills:recordPractice', input),
  onSkillsGrown: (cb: (e: unknown) => void) => {
    const handler = (_e: IpcRendererEvent, data: unknown) => cb(data)
    ipcRenderer.on('skills:grown', handler)
    return () => ipcRenderer.removeListener('skills:grown', handler)
  },

  // 流式事件
  onReportToken: (cb: (e: ReportStreamEvent) => void) => {
    const handler = (_e: IpcRendererEvent, data: ReportStreamEvent) => cb(data)
    ipcRenderer.on('report:token', handler)
    return () => ipcRenderer.removeListener('report:token', handler)
  },
  onReportDone: (cb: (e: ReportStreamEvent) => void) => {
    const handler = (_e: IpcRendererEvent, data: ReportStreamEvent) => cb(data)
    ipcRenderer.on('report:done', handler)
    return () => ipcRenderer.removeListener('report:done', handler)
  },
  onReportError: (cb: (e: ReportStreamEvent) => void) => {
    const handler = (_e: IpcRendererEvent, data: ReportStreamEvent) => cb(data)
    ipcRenderer.on('report:error', handler)
    return () => ipcRenderer.removeListener('report:error', handler)
  }
}

contextBridge.exposeInMainWorld('fed', api)

export type FedApi = typeof api
