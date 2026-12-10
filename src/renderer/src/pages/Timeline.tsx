import { useEffect, useMemo, useRef, useState } from 'react'
import { Loader2, Newspaper, Sparkles } from 'lucide-react'
import type { Report } from '../../../shared/types'
import { api } from '../api'
import { useApp } from '../App'
import Heatmap from '../components/Heatmap'
import ReportCard from '../components/ReportCard'
import { parseDate } from '../util'

export default function Timeline() {
  const { appState, refresh, toast, go } = useApp()
  const [activity, setActivity] = useState<Record<string, number>>({})
  const [weeklyRunning, setWeeklyRunning] = useState(false)
  const reqRef = useRef('')

  useEffect(() => {
    let alive = true
    api
      .quickActivity(182)
      .then((a) => alive && setActivity(a))
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    const offs = [
      api.onReportDone((e) => {
        if (e.reqId !== reqRef.current) return
        reqRef.current = ''
        setWeeklyRunning(false)
        refresh()
        toast('本周回顾已生成，已存入时间线')
      }),
      api.onReportError((e) => {
        if (e.reqId !== reqRef.current) return
        reqRef.current = ''
        setWeeklyRunning(false)
        toast(`周报生成失败：${e.message}`, 'err')
      })
    ]
    return () => offs.forEach((off) => off())
  }, [refresh, toast])

  async function makeWeekly(): Promise<void> {
    setWeeklyRunning(true)
    try {
      const reqId = await api.generateWeekly(7)
      if (!reqRef.current) reqRef.current = reqId
    } catch (e) {
      setWeeklyRunning(false)
      toast(`周报生成失败：${e instanceof Error ? e.message : String(e)}`, 'err')
    }
  }

  const reports = appState?.reports ?? []
  const reportDays = useMemo(() => new Set(reports.map((r) => r.date)), [reports])

  const groups = useMemo(() => {
    const m = new Map<string, Report[]>()
    for (const r of reports) {
      const arr = m.get(r.date) ?? []
      arr.push(r)
      m.set(r.date, arr)
    }
    return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0]))
  }, [reports])

  return (
    <div className="timeline">
      <header className="page-head">
        <div>
          <h2 className="serif">时间线</h2>
          <p className="page-sub">按日期回看工作记录，也可以将最近七天的进展汇成周报。</p>
        </div>
        <button className="btn btn-primary" onClick={makeWeekly} disabled={weeklyRunning || reports.length === 0}>
          {weeklyRunning ? <Loader2 size={16} className="spin" /> : <Newspaper size={16} />}
          {weeklyRunning ? '正在回顾这一周…' : '生成本周回顾'}
        </button>
      </header>

      <section className="panel">
        <div className="section-head"><h2>工作活跃度</h2><span>最近 26 周</span></div>
        <Heatmap activity={activity} reportDays={reportDays} />
      </section>

      <div className="section-head"><h2>记录归档</h2><span>{reports.length} 篇</span></div>
      {groups.length === 0 ? (
        <div className="empty-state">
          <Sparkles size={28} />
          <h3>还没有留下任何记录</h3>
          <p>在今日工作台生成第一篇日报后，就可以在这里按日期查阅。</p>
          <button className="btn btn-primary" onClick={() => go('home')}>
            去生成第一篇
          </button>
        </div>
      ) : (
        <div className="timeline-list">
          {groups.map(([date, list]) => (
            <section key={date} className="day-group">
              <header className="day-head">
                <span className="day-num serif">{parseDate(date).getDate()}</span>
                <div>
                  <strong>{date.slice(0, 7).replace('-', ' / ')}</strong>
                  <span>{list.length} 篇记录</span>
                </div>
              </header>
              <div className="day-reports">
                {list.map((r) => (
                  <ReportCard key={r.id} report={r} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
