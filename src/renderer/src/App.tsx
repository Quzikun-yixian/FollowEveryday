import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { BookMarked, CalendarDays, Check, ChevronRight, CircleAlert, Flame, FolderOpen, GitBranch, Layers, Settings2, Sprout, Sunrise, Target } from 'lucide-react'
import type { AppState } from '../../shared/types'
import { api, isDesktop } from './api'
import Home from './pages/Home'
import Timeline from './pages/Timeline'
import Projects from './pages/Projects'
import Knowledge from './pages/Knowledge'
import SkillTree from './pages/SkillTree'
import Goals from './pages/Goals'
import Settings from './pages/Settings'
import brandMark from '../../../build/icon.svg'
import { addDays, cnDate, fmtDate } from './util'

export type PageId = 'home' | 'timeline' | 'projects' | 'knowledge' | 'skills' | 'goals' | 'settings'

export interface Toast {
  id: number
  msg: string
  kind: 'ok' | 'err'
}

export interface AppContextValue {
  appState: AppState | null
  refresh: () => Promise<void>
  toast: (msg: string, kind?: 'ok' | 'err') => void
  go: (page: PageId) => void
}

const AppContext = createContext<AppContextValue | null>(null)

export function useApp(): AppContextValue {
  const v = useContext(AppContext)
  if (!v) throw new Error('useApp must be used inside App')
  return v
}

const NAV: Record<PageId, {label: string; icon: typeof Sunrise}> = {
  home: { label: '今日工作台', icon: Sunrise },
  timeline: { label: '时间线', icon: CalendarDays },
  projects: { label: '工作文件夹', icon: FolderOpen },
  knowledge: { label: '知识库', icon: BookMarked },
  skills: { label: '技能树', icon: Sprout },
  goals: { label: '目标跟进', icon: Target },
  settings: { label: '设置', icon: Settings2 }
}

/** 源码与桌面版下载都在这里；只在网页版显示，桌面端不需要给自己导流 */
const REPO_URL = 'https://github.com/Quzikun-yixian/FollowEveryday'

export default function App() {
  const [appState, setAppState] = useState<AppState | null>(null)
  const [page, setPage] = useState<PageId>('home')
  const [toasts, setToasts] = useState<Toast[]>([])

  const refresh = useCallback(async () => {
    try {
      setAppState(await api.getState())
    } catch (e) {
      console.error('加载状态失败', e)
    }
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  const toast = useCallback((msg: string, kind: 'ok' | 'err' = 'ok') => {
    const id = Date.now() + Math.random()
    setToasts((t) => [...t, { id, msg, kind }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200)
  }, [])

  // 技能树有动静就提示一句：长出来了报喜，没长出来报原因（之后进来会自动重试）
  useEffect(
    () =>
      api.onSkillsGrown((e) => {
        if (e.error) toast(`技能树这次没长出来：${e.error}`, 'err')
        else if (e.sprouted + e.grown > 0) toast(`技能树：${e.summary}`)
      }),
    [toast]
  )

  const ctxValue = useMemo<AppContextValue>(
    () => ({ appState, refresh, toast, go: setPage }),
    [appState, refresh, toast]
  )

  const streak = appState?.streak
  const today = new Date()
  const monday = addDays(today, -((today.getDay() + 6) % 7))
  const reportDates = new Set(appState?.reports.map((report) => report.date))

  function navButton(id: PageId) {
    const { label, icon: Icon } = NAV[id]
    return (
      <button key={id} className={`nav-item ${page === id ? 'active' : ''}`}
        aria-current={page === id ? 'page' : undefined} aria-label={label} title={label} onClick={() => setPage(id)}>
        <Icon size={18} strokeWidth={1.7} /><span>{label}</span>
      </button>
    )
  }

  return (
    <AppContext.Provider value={ctxValue}>
      <div className="app">
        <aside className="sidebar">
          <button className="brand" onClick={() => setPage('home')} aria-label="每日迹首页" title="每日迹 · FollowEveryday">
            <img src={brandMark} width="42" height="42" alt="" />
            <span className="brand-text"><strong>每日迹</strong><small>FollowEveryday</small></span>
          </button>
          <nav className="nav" aria-label="主导航">
            <div className="nav-group"><span className="nav-caption">日常记录</span>
              {navButton('home')}{navButton('timeline')}
            </div>
            <div className="nav-group"><span className="nav-caption">整理与跟进</span>
              {navButton('projects')}{navButton('knowledge')}{navButton('skills')}{navButton('goals')}
            </div>
          </nav>
          {streak && <section className="streak-card">
            <div className="streak-label"><Flame size={15} /> 连续记录</div>
            <div className="streak-value"><strong>{streak.current}</strong> 天</div>
            <div className="week-strip" aria-label="本周记录情况">
              {Array.from('一二三四五六日', (day, i) => {
                const date = fmtDate(addDays(monday, i))
                const recorded = reportDates.has(date)
                return <span key={date} className={recorded ? 'recorded' : ''} title={`${date} · ${recorded ? '已有记录' : '暂无记录'}`}>{day}</span>
              })}
            </div>
            <small>最佳 {streak.best} 天 · 本周 {streak.weekCount} 篇</small>
          </section>}
          <div className="sidebar-foot">
            {navButton('settings')}
            {!isDesktop && (
              <a className="nav-item nav-link" href={REPO_URL} target="_blank" rel="noreferrer"
                aria-label="GitHub 仓库" title="GitHub 仓库：源码与桌面版下载">
                <GitBranch size={18} strokeWidth={1.7} /><span>GitHub 仓库</span>
              </a>
            )}
          </div>
        </aside>

        <div className="workspace">
          <header className="topbar">
            <div className="breadcrumb"><Layers size={15} /><span>个人工作区</span><ChevronRight size={13} /><strong>{NAV[page].label}</strong></div>
            <time dateTime={fmtDate(today)}><CalendarDays size={14} />{today.getFullYear()} 年 {cnDate(fmtDate(today))}</time>
          </header>
          <main key={page} className="page"><div className="page-inner">
            {appState === null ? <div className="loading">正在读取工作区…</div> : renderPage(page)}
          </div></main>
        </div>
      </div>

      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.kind}`}>
            {t.kind === 'ok' ? <Check size={16} /> : <CircleAlert size={16} />} {t.msg}
          </div>
        ))}
      </div>
    </AppContext.Provider>
  )

  function renderPage(p: PageId) {
    switch (p) {
      case 'home':
        return <Home />
      case 'timeline':
        return <Timeline />
      case 'projects':
        return <Projects />
      case 'knowledge':
        return <Knowledge />
      case 'skills':
        return <SkillTree />
      case 'goals':
        return <Goals />
      case 'settings':
        return <Settings />
    }
  }
}
