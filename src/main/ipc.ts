// IPC 处理器：渲染进程 ↔ 主进程
import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { writeFileSync } from 'fs'
import * as path from 'path'
import type { DayScan, TemplateId } from '../shared/types'
import { state } from './state'
import { collectDay, quickActivity, trimScanForPreview } from './collectors'
import { collectProjectFiles } from './collectors/files'
import { generateDaily, generateWeekly } from './generator'
import { registerSkillIpc, growAfterReport } from './skills'
import { testConnection } from './ai/client'
import { SYSTEM_PROMPT, TEMPLATE_INSTRUCTIONS } from './ai/prompts'
import { dayRange, fmtDate } from './util'
import { TEMPLATE_LABELS } from '../shared/types'

const inflight = new Map<string, AbortController>()

export function registerIpc(): void {
  // ---- 全局状态 ----
  ipcMain.handle('state:get', () => state.getAppState())

  ipcMain.handle('agents:detect', () => state.detect())

  ipcMain.handle('agents:applyDetected', () => state.applyDetectedAgents())

  ipcMain.handle('settings:save', (_e, patch) => state.saveSettings(patch))

  ipcMain.handle('ai:test', async (_e, aiOverride?) => {
    const s = await state.getSettings()
    return testConnection(aiOverride ? { ...s.ai, ...aiOverride } : s.ai)
  })

  // 内置默认提示词（设置页编辑用）
  ipcMain.handle('prompts:defaults', () => ({
    system: SYSTEM_PROMPT,
    templates: TEMPLATE_INSTRUCTIONS
  }))

  // ---- 采集 ----
  ipcMain.handle('day:scan', async (_e, date: string): Promise<DayScan> => {
    const settings = await state.getSettings()
    const projects = await state.listProjects()
    const scan = await collectDay(date, settings, projects)
    return trimScanForPreview(scan)
  })

  ipcMain.handle('activity:quick', async (_e, days = 30) => {
    const settings = await state.getSettings()
    const projects = await state.listProjects()
    return quickActivity(days, settings, projects)
  })

  // ---- 生成（流式） ----
  ipcMain.handle('report:generate', async (e, payload: { date: string; template: TemplateId; customPrompt?: string }) => {
    const reqId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    const ac = new AbortController()
    inflight.set(reqId, ac)
    const win = BrowserWindow.fromWebContents(e.sender)
    const send = (channel: string, data: unknown) => {
      if (win && !win.isDestroyed()) win.webContents.send(channel, data)
    }
    try {
      const report = await generateDaily({
        date: payload.date,
        template: payload.template,
        customPrompt: payload.customPrompt,
        signal: ac.signal,
        onToken: (token) => send('report:token', { reqId, token })
      })
      send('report:done', { reqId, report })
      // 日报落地后让技能树长一点：不拖住"已存入时间线"的反馈，长完再单独通知
      growAfterReport(report, (event) => send('skills:grown', event))
    } catch (err) {
      send('report:error', { reqId, message: err instanceof Error ? err.message : String(err) })
    } finally {
      inflight.delete(reqId)
    }
    return reqId
  })

  ipcMain.handle('report:weekly', async (e, payload: { days?: number }) => {
    const reqId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    const ac = new AbortController()
    inflight.set(reqId, ac)
    const win = BrowserWindow.fromWebContents(e.sender)
    const send = (channel: string, data: unknown) => {
      if (win && !win.isDestroyed()) win.webContents.send(channel, data)
    }
    try {
      const report = await generateWeekly({
        days: payload?.days,
        signal: ac.signal,
        onToken: (token) => send('report:token', { reqId, token })
      })
      send('report:done', { reqId, report })
    } catch (err) {
      send('report:error', { reqId, message: err instanceof Error ? err.message : String(err) })
    } finally {
      inflight.delete(reqId)
    }
    return reqId
  })

  ipcMain.handle('report:cancel', (_e, reqId: string) => {
    inflight.get(reqId)?.abort()
  })

  // ---- 报告管理 ----
  ipcMain.handle('report:list', () => state.listReports())

  ipcMain.handle('report:get', (_e, id: string) => state.getReport(id))

  ipcMain.handle('report:save', async (_e, payload: { id: string; content: string }) => {
    const report = await state.getReport(payload.id)
    if (!report) throw new Error('报告不存在')
    report.content = payload.content
    report.title = payload.content.match(/^#\s+(.+)$/m)?.[1]?.trim() || report.title
    await state.saveReport(report)
    return report
  })

  ipcMain.handle('report:delete', (_e, id: string) => state.deleteReport(id))

  ipcMain.handle('report:export', async (e, id: string) => {
    const report = await state.getReport(id)
    if (!report) return { canceled: true }
    const win = BrowserWindow.fromWebContents(e.sender)
    const defaultName = `每日迹-${report.date}-${TEMPLATE_LABELS[report.template]}.md`
    const result = await dialog.showSaveDialog(win!, {
      title: '导出日报',
      defaultPath: path.join(app.getPath('desktop'), defaultName),
      filters: [{ name: 'Markdown', extensions: ['md'] }]
    })
    if (result.canceled || !result.filePath) return { canceled: true }
    const meta = [
      '<!-- ',
      `每日迹 FollowEveryday · ${report.date} · ${TEMPLATE_LABELS[report.template]}`,
      `生成时间：${new Date(report.createdAt).toLocaleString('zh-CN')}`,
      `数据来源：${report.stats.agents.join(' / ') || '无'} · ${report.stats.conversations} 个会话 · ${report.stats.files} 个文件变化 · ${report.stats.commits} 次提交`,
      '-->',
      ''
    ].join('\n')
    writeFileSync(result.filePath, meta + report.content, 'utf8')
    shell.showItemInFolder(result.filePath)
    return { canceled: false, filePath: result.filePath }
  })

  // ---- 项目 ----
  ipcMain.handle('project:add', async (e) => {
    const win = BrowserWindow.fromWebContents(e.sender)
    const result = await dialog.showOpenDialog(win!, {
      title: '选择要关联的工作文件夹',
      properties: ['openDirectory']
    })
    if (result.canceled || !result.filePaths[0]) return null
    return state.addProject(result.filePaths[0])
  })

  ipcMain.handle('project:list', () => state.listProjects())

  ipcMain.handle('project:remove', (_e, id: string) => state.removeProject(id))

  ipcMain.handle('project:activity', async (_e, id: string) => {
    const project = (await state.listProjects()).find((p) => p.id === id)
    if (!project) return null
    const settings = await state.getSettings()
    const yesterday = fmtDate(new Date(Date.now() - 86_400_000))
    return collectProjectFiles(project, dayRange(yesterday, settings.dayStartHour), true)
  })

  // ---- 目标 ----
  ipcMain.handle('goal:list', () => state.listGoals())

  ipcMain.handle('goal:add', (_e, payload: { title: string; note: string }) => state.addGoal(payload.title, payload.note))

  ipcMain.handle('goal:update', (_e, payload: { id: string } & Record<string, unknown>) => {
    const { id, ...patch } = payload
    return state.updateGoal(id, patch)
  })

  ipcMain.handle('goal:remove', (_e, id: string) => state.removeGoal(id))

  // ---- 其他 ----
  ipcMain.handle('shell:openDataDir', () => shell.openPath(state.dataDir))

  ipcMain.handle('shell:openPath', (_e, p: string) => {
    if (typeof p === 'string' && path.isAbsolute(p)) return shell.openPath(p)
  })

  // ---- 技能树 ----
  registerSkillIpc()
}
