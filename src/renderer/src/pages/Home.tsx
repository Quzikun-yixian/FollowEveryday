import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  BookOpen,
  BookOpenText,
  CalendarDays,
  Check,
  ChevronDown,
  Feather,
  Files,
  FolderOpen,
  GitCommitHorizontal,
  ListChecks,
  Loader2,
  MessageSquare,
  Newspaper,
  PenLine,
  Radio,
  X
} from 'lucide-react'
import type { DayScan, DayTotals, Report, TemplateId } from '../../../shared/types'
import { api } from '../api'
import { useApp } from '../App'
import { cnDate, fmtDate, parseDate, weekday, yesterday as defaultYesterday } from '../util'
import MarkdownView from '../components/MarkdownView'
import ReportCard from '../components/ReportCard'

const TEMPLATES: { id: TemplateId; title: string; desc: string; icon: typeof BookOpenText }[] = [
  { id: 'review', title: '深度复盘', desc: '回顾得失，梳理下一步', icon: BookOpenText },
  { id: 'brief', title: '速览进度', desc: '提炼成 3–8 条工作要点', icon: ListChecks },
  { id: 'newspaper', title: '日报头条', desc: '把一天的进展排成报纸', icon: Newspaper },
  { id: 'custom', title: '自定义', desc: '用自己的要求指导写作', icon: PenLine }
]

const METRICS: { key: keyof DayTotals; title: string; icon: typeof Files }[] = [
  { key: 'conversations', title: 'AI 对话', icon: MessageSquare },
  { key: 'files', title: '文件变化', icon: Files },
  { key: 'commits', title: '代码提交', icon: GitCommitHorizontal },
  { key: 'memories', title: '工作摘要', icon: BookOpen }
]

interface GenState {
  status: 'idle' | 'collecting' | 'streaming' | 'done' | 'error'
  content: string
  error?: string
  report?: Report
}

export default function Home() {
  const { appState, refresh, toast, go } = useApp()
  const [targetDate, setTargetDate] = useState(defaultYesterday())
  const [scan, setScan] = useState<DayScan | null>(null)
  const [scanning, setScanning] = useState(false)
  const [scanError, setScanError] = useState(false)
  const [scanAttempt, setScanAttempt] = useState(0)
  const [template, setTemplate] = useState<TemplateId>('review')
  const [customPrompt, setCustomPrompt] = useState('')
  const [gen, setGen] = useState<GenState>({ status: 'idle', content: '' })
  const genRef = useRef<{ reqId: string; buf: string }>({ reqId: '', buf: '' })

  const todayStr = fmtDate(new Date())

  // ---- 切换日期时重新采集 ----
  useEffect(() => {
    let alive = true
    setScan(null)
    setScanning(true)
    setScanError(false)
    api
      .scanDay(targetDate)
      .then((s) => {
        if (alive) {
          setScan(s)
          setScanning(false)
        }
      })
      .catch((e) => {
        if (alive) {
          setScanning(false)
          setScanError(true)
          toast(`采集失败：${e instanceof Error ? e.message : String(e)}`, 'err')
        }
      })
    return () => {
      alive = false
    }
  }, [targetDate, toast, scanAttempt])

  // ---- 流式事件订阅 ----
  useEffect(() => {
    const offs = [
      api.onReportToken((e) => {
        if (!genRef.current.reqId) genRef.current.reqId = e.reqId
        if (e.reqId === genRef.current.reqId && e.token) {
          if (genRef.current.buf === '') setGen((g) => ({ ...g, status: 'streaming' }))
          genRef.current.buf += e.token
        }
      }),
      api.onReportDone((e) => {
        if (e.reqId !== genRef.current.reqId) return
        const content = genRef.current.buf
        genRef.current = { reqId: '', buf: '' }
        if (e.report) {
          setGen({ status: 'done', content, report: e.report })
          refresh()
          toast('已存入时间线')
        }
      }),
      api.onReportError((e) => {
        if (e.reqId !== genRef.current.reqId) return
        genRef.current = { reqId: '', buf: '' }
        setGen((g) => ({ ...g, status: 'error', error: e.message }))
      })
    ]
    const timer = window.setInterval(() => {
      if (genRef.current.reqId && genRef.current.buf) {
        setGen((g) => (g.status === 'streaming' ? { ...g, content: genRef.current.buf } : g))
      }
    }, 160)
    return () => {
      offs.forEach((off) => off())
      window.clearInterval(timer)
    }
  }, [refresh, toast])

  const hasData = !!scan && scan.totals.conversations + scan.totals.files + scan.totals.commits > 0
  const running = gen.status === 'collecting' || gen.status === 'streaming'

  async function generate(): Promise<void> {
    if (!hasData) {
      toast('这天没有采集到任何痕迹，无法生成', 'err')
      return
    }
    if (template === 'custom' && !customPrompt.trim()) {
      toast('请先填写自定义要求', 'err')
      return
    }
    genRef.current = { reqId: '', buf: '' }
    setGen({ status: 'collecting', content: '' })
    try {
      const reqId = await api.generateReport({ date: targetDate, template, customPrompt })
      if (!genRef.current.reqId) genRef.current.reqId = reqId
    } catch (e) {
      setGen({ status: 'error', content: '', error: e instanceof Error ? e.message : String(e) })
    }
  }

  function cancel(): void {
    if (genRef.current.reqId) api.cancelGenerate(genRef.current.reqId)
    genRef.current = { reqId: '', buf: '' }
    setGen({ status: 'idle', content: '' })
  }

  const activeAgents = scan?.agents.filter((a) => a.enabled && a.found && a.conversations > 0) ?? []
  const latest = appState?.reports[0]
  const latestKnowledge = latest?.knowledge

  return (
    <div className="home">
      <section className="journal-cover" aria-label="回看日期与素材">
        <header className="cover-art">
          <div className="cover-copy">
            <div className="cover-date"><span />{targetDate.replaceAll('-', ' . ')}<i />{weekday(parseDate(targetDate))}</div>
            <h1>每日工作手记</h1>
            <p>从 AI 对话与文件变化中，拾起一天的工作轨迹。</p>
            <label className="date-pick">
              <CalendarDays size={14} /><span>选择回看日期</span><ChevronDown size={13} />
              <input type="date" aria-label="选择回看日期" value={targetDate} max={todayStr} disabled={running}
                onChange={(e) => {
                  const date = e.target.value
                  if (!date || date > todayStr || date === targetDate) return
                  setTargetDate(date)
                  setGen({ status: 'idle', content: '' })
                }} />
            </label>
          </div>
        </header>
        <div className="metric-strip" aria-busy={scanning}>
          {METRICS.map(({ key, title, icon: Icon }) => (
            <div key={key} className={`metric metric-${key}`}>
              <span className="metric-icon"><Icon size={20} strokeWidth={1.65} /></span>
              <div><span className="metric-title">{title}</span><strong>{scan ? scan.totals[key].toLocaleString() : '—'}</strong></div>
            </div>
          ))}
        </div>
      </section>

      {/* 生成区 */}
      <section className="compose-card">
        <div className="section-head"><h2>撰写日报</h2><span>选择写作模板</span></div>
        <div className="template-row" role="group" aria-label="写作模板">
          {TEMPLATES.map(({ id, title, desc, icon: Icon }) => (
            <button
              key={id}
              className={`template-card ${template === id ? 'selected' : ''}`}
              onClick={() => setTemplate(id)}
              disabled={running}
              aria-pressed={template === id}
            >
              <span className={`template-icon tint-${id}`}><Icon size={20} strokeWidth={1.65} /></span>
              <span className="choice-mark" aria-hidden="true">{template === id && <Check size={10} strokeWidth={3} />}</span>
              <div>
                <strong>{title}</strong>
                <span>{desc}</span>
              </div>
            </button>
          ))}
        </div>

        {template === 'custom' && (
          <textarea
            className="custom-prompt"
            aria-label="自定义写作要求"
            placeholder="例如：用轻松幽默的语气写给朋友的信，总结我昨天做了什么，400 字以内…"
            value={customPrompt}
            onChange={(e) => setCustomPrompt(e.target.value)}
            disabled={running}
          />
        )}

        <div className="compose-actions">
          <div className="source-status" role="status">
            {scanning ? <Loader2 size={15} className="spin" /> : <Radio size={16} />}
            {scanning ? '正在采集当日素材…' : scanError ? '采集失败' : hasData ? '素材已就绪' : '当日暂无素材'}
            {scanError ? <button className="text-btn" onClick={() => setScanAttempt((n) => n + 1)}>重新采集</button>
              : !scanning && !hasData && <button className="text-btn" onClick={() => go('settings')}>检测数据源 <ArrowRight size={12} /></button>}
            {activeAgents.map((a) => <small key={a.id}>{a.label} · {a.conversations}</small>)}
          </div>
          {running && (
            <button className="btn btn-ghost" onClick={cancel}>
              <X size={15} /> 取消
            </button>
          )}
          <button className="btn btn-primary write-btn" onClick={generate} disabled={running || scanning || !hasData}>
            {running ? <Loader2 size={16} className="spin" /> : <Feather size={16} />}
            {gen.status === 'collecting' ? '正在整理素材…' : gen.status === 'streaming' ? '正在撰写…' : '生成日报'}
          </button>
        </div>
          {gen.status === 'done' && gen.report && (
            <div className="done-actions">
              <button
                className="btn btn-ghost sm"
                onClick={() => {
                  navigator.clipboard.writeText(gen.content)
                  toast('已复制全文')
                }}
              >
                复制全文
              </button>
              <button
                className="btn btn-ghost sm"
                onClick={async () => {
                  const r = await api.exportReport(gen.report!.id)
                  if (!r.canceled) toast('已导出 Markdown 文件')
                }}
              >
                导出 .md
              </button>
              <button className="btn btn-ghost sm" onClick={() => go('timeline')}>
                去时间线看看 <ArrowRight size={14} />
              </button>
            </div>
          )}
      </section>

      {/* 生成结果 / 错误 */}
      {(gen.status === 'streaming' || gen.status === 'done') && gen.content && (
        <section className="gen-panel">
          {gen.status === 'streaming' && (
            <div className="gen-status">
              <Loader2 size={14} className="spin" /> 正在整理 {cnDate(targetDate)} 的记录
            </div>
          )}
          <MarkdownView content={gen.content + (gen.status === 'streaming' ? ' ▍' : '')} className="report-md" />
        </section>
      )}
      {gen.status === 'error' && (
        <section className="gen-panel error">
          <strong>生成失败</strong>
          <p>{gen.error}</p>
          <button className="btn btn-ghost sm" onClick={() => go('settings')}>
            检查设置
          </button>
        </section>
      )}

      <section className="followup">
        <div className="section-head"><h2>{latest ? '最近记录' : '素材来源'}</h2>
          {latest && <button className="text-btn" onClick={() => go('timeline')}>查看时间线 <ArrowRight size={14} /></button>}
        </div>
        {latest ? <>
          <ReportCard key={latest.id} report={latest} showDate />
          {latestKnowledge && <div className="followup-note">
            <BookOpen size={16} /><div><strong>下次跟进</strong>
              {latestKnowledge.tomorrowFocus && <p>{latestKnowledge.tomorrowFocus}</p>}
              <small>{cnDate(latest.date)} · {latestKnowledge.mood || '状态未记录'} · 精力{latestKnowledge.energy === 'high' ? '充沛' : latestKnowledge.energy === 'low' ? '偏低' : '平稳'}</small>
            </div>
          </div>}
        </> : <div className="source-grid">
          <button className="source-card" onClick={() => go('projects')}>
            <span className="source-icon"><FolderOpen size={20} /></span>
            <span><strong>工作文件夹</strong><small>{appState?.projects.length ? `已关联 ${appState.projects.length} 个文件夹` : '关联项目，收集文件与提交'}</small></span><ArrowRight size={15} />
          </button>
          <button className="source-card" onClick={() => go('settings')}>
            <span className="source-icon"><MessageSquare size={20} /></span>
            <span><strong>AI 对话数据源</strong><small>检测并管理本机的 AI 会话</small></span><ArrowRight size={15} />
          </button>
        </div>}
      </section>
    </div>
  )
}
