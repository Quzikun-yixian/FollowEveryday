// 应用入口：窗口、生命周期、提醒调度、冒烟测试
import { app, BrowserWindow, nativeImage, Notification, shell } from 'electron'
import { existsSync } from 'fs'
import { join } from 'path'
import { registerIpc } from './ipc'
import { state } from './state'
import { loadEnv } from './env'
import { addDays, fmtDate } from './util'

let mainWindow: BrowserWindow | null = null
let reminderTimer: NodeJS.Timeout | null = null

// 开发态也使用正式应用名，保证 userData 目录一致
app.setName('每日迹 FollowEveryday')

function resolveAppIcon(): Electron.NativeImage | undefined {
  const candidates = [
    join(app.getAppPath(), 'build/icon.ico'),
    join(__dirname, '../../build/icon.ico'),
    join(app.getAppPath(), 'build/icon.png'),
    join(__dirname, '../../build/icon.png')
  ]
  for (const p of candidates) {
    if (existsSync(p)) {
      const img = nativeImage.createFromPath(p)
      if (!img.isEmpty()) return img
    }
  }
  return undefined
}

function createWindow(): void {
  const icon = resolveAppIcon()
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 880,
    minWidth: 1080,
    minHeight: 700,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#f7f7f3',
    title: '每日迹 · FollowEveryday',
    icon,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  mainWindow.on('ready-to-show', () => mainWindow?.show())

  // 外链用系统浏览器打开
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url)
    return { action: 'deny' }
  })

  if (process.env.ELECTRON_RENDERER_URL) {
    mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

/** 每日提醒：到点后若昨天还没有日报，发系统通知 */
function startReminderLoop(): void {
  if (reminderTimer) clearInterval(reminderTimer)
  reminderTimer = setInterval(checkReminder, 30_000)
  checkReminder()
}

async function checkReminder(): Promise<void> {
  try {
    const settings = await state.getSettings()
    if (!settings.reminder.enabled) return
    const today = fmtDate(new Date())
    if (settings.lastRemindDate === today) return
    const [hh, mm] = settings.reminder.time.split(':').map(Number)
    if (!Number.isFinite(hh) || !Number.isFinite(mm)) return
    const now = new Date()
    const target = new Date(now)
    target.setHours(hh, mm, 0, 0)
    if (now.getTime() < target.getTime()) return
    const yesterday = fmtDate(addDays(now, -1))
    if (state.hasReportFor(yesterday)) {
      await state.saveSettings({ lastRemindDate: today })
      return
    }
    await state.saveSettings({ lastRemindDate: today })
    if (Notification.isSupported()) {
      const n = new Notification({
        title: '每日迹 · 昨天还没留下痕迹',
        body: '醒来的怅然若失，交给 AI 来治愈。点我回看昨天 →'
      })
      n.on('click', () => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          if (mainWindow.isMinimized()) mainWindow.restore()
          mainWindow.focus()
        }
      })
      n.show()
    }
  } catch {
    /* 提醒失败不影响主流程 */
  }
}

/** 冒烟测试：采集昨天数据并尝试真实生成一份日报后退出 */
async function smokeTest(): Promise<void> {
  const started = Date.now()
  console.log('[smoke] userData =', app.getPath('userData'))
  console.log('[smoke] node =', process.versions.node, 'electron =', process.versions.electron)
  const settings = await state.getSettings()
  const projects = await state.listProjects()
  const yesterday = process.env.FED_SMOKE_DATE || fmtDate(addDays(new Date(), -1))
  console.log('[smoke] 采集', yesterday, '…')
  const { collectDay } = await import('./collectors')
  const scan = await collectDay(yesterday, settings, projects)
  console.log('[smoke] totals =', JSON.stringify(scan.totals))
  for (const a of scan.agents) {
    console.log(`[smoke]   agent ${a.id}: enabled=${a.enabled} found=${a.found} convs=${a.conversations}${a.error ? ' err=' + a.error : ''}`)
  }
  for (const c of scan.conversations.slice(0, 6)) {
    console.log(`[smoke]   conv [${c.agent}] ${c.title.slice(0, 40)} turns=${c.turns.length} mem=${c.memory.length}`)
  }
  if (settings.ai.apiKey && !process.env.FED_SMOKE_NOAI) {
    try {
      const { generateDaily } = await import('./generator')
      const template = (process.env.FED_SMOKE_TEMPLATE as 'brief' | 'review' | 'newspaper') || 'brief'
      console.log('[smoke] promptOverrides =', JSON.stringify(settings.promptOverrides))
      const report = await generateDaily({ date: yesterday, template })
      console.log(`[smoke] 日报（${template}）生成成功：`, report.title)
      console.log('[smoke] 内容预览：', report.content.slice(0, 300).replace(/\n/g, ' | '))
      console.log('[smoke] 知识提取：', JSON.stringify(report.knowledge ?? null))
    } catch (e) {
      console.log('[smoke] 日报生成失败：', e instanceof Error ? e.message : e)
    }
  } else {
    console.log('[smoke] 无 API Key，跳过生成')
  }
  console.log(`[smoke] 完成，耗时 ${((Date.now() - started) / 1000).toFixed(1)}s`)
  app.quit()
}

app.whenReady().then(async () => {
  app.setAppUserModelId('com.followeveryday.app')
  state.init(app.getPath('userData'))
  registerIpc()
  await state.seedIfNeeded(await loadEnv())

  if (process.env.FED_SMOKE) {
    await smokeTest()
    return
  }

  createWindow()
  startReminderLoop()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
