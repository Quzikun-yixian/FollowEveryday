import { useMemo, useState } from 'react'
import { CheckCircle2, Circle, Plus, Target, Trash2, XCircle } from 'lucide-react'
import type { Goal } from '../../../shared/types'
import { api } from '../api'
import { useApp } from '../App'
import { cnDate } from '../util'

export default function Goals() {
  const { appState, refresh, toast } = useApp()
  const [title, setTitle] = useState('')
  const [note, setNote] = useState('')
  const goals = appState?.goals ?? []
  const reports = appState?.reports ?? []

  // 从日报的知识提取中汇聚每个目标的进展记录
  const progressByGoal = useMemo(() => {
    const m = new Map<string, { date: string; progress: string }[]>()
    for (const r of reports) {
      for (const g of r.knowledge?.goals ?? []) {
        const arr = m.get(g.goalId) ?? []
        arr.push({ date: r.date, progress: g.progress })
        m.set(g.goalId, arr)
      }
    }
    for (const arr of m.values()) arr.sort((a, b) => b.date.localeCompare(a.date))
    return m
  }, [reports])

  async function add(): Promise<void> {
    if (!title.trim()) {
      toast('给目标起个名字', 'err')
      return
    }
    await api.addGoal(title, note)
    setTitle('')
    setNote('')
    await refresh()
    toast('目标已创建')
  }

  async function toggle(g: Goal): Promise<void> {
    await api.updateGoal(g.id, { status: g.status === 'done' ? 'active' : 'done' })
    await refresh()
  }

  async function remove(g: Goal): Promise<void> {
    if (!window.confirm(`删除目标「${g.title}」？`)) return
    await api.removeGoal(g.id)
    await refresh()
    toast('已删除')
  }

  const active = goals.filter((g) => g.status === 'active')
  const done = goals.filter((g) => g.status === 'done')

  return (
    <div className="goals">
      <header className="page-head">
        <div>
          <h2 className="serif">目标跟进</h2>
          <p className="page-sub">
            写下正在推进的事。之后每天的日报里，AI 会自动识别哪些目标有了进展，并记录在这里。
          </p>
        </div>
      </header>

      <section className="panel">
        <h3 className="section-title">新建目标</h3>
        <form className="goal-form" onSubmit={(e) => { e.preventDefault(); add() }}>
        <label className="field"><span>目标名称</span><input
          className="goal-title-input"
          placeholder="例如，完成机器人课程设计"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        /></label>
        <label className="field"><span>补充说明（可选）</span><input
          className="goal-note-input"
          placeholder="范围、截止时间或验收标准"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        /></label>
        <button type="submit" className="btn btn-primary">
          <Plus size={16} /> 添加
        </button>
        </form>
      </section>

      {goals.length === 0 ? (
        <div className="empty-state">
          <Target size={28} />
          <h3>还没有目标</h3>
          <p>目标不必宏大——「本周看完第三章」也值得被跟进。</p>
        </div>
      ) : (
        <>
          <section className="goal-section">
            <h3 className="section-title">进行中（{active.length}）</h3>
            {active.map((g) => (
              <GoalCard key={g.id} goal={g} progress={progressByGoal.get(g.id) ?? []} onToggle={toggle} onRemove={remove} />
            ))}
            {active.length === 0 && <p className="empty-note">没有进行中的目标。</p>}
          </section>

          {done.length > 0 && (
            <section className="goal-section">
              <h3 className="section-title">已完成（{done.length}）</h3>
              {done.map((g) => (
                <GoalCard key={g.id} goal={g} progress={progressByGoal.get(g.id) ?? []} onToggle={toggle} onRemove={remove} />
              ))}
            </section>
          )}
        </>
      )}
    </div>
  )
}

function GoalCard({
  goal,
  progress,
  onToggle,
  onRemove
}: {
  goal: Goal
  progress: { date: string; progress: string }[]
  onToggle: (g: Goal) => void
  onRemove: (g: Goal) => void
}) {
  const done = goal.status === 'done'
  return (
    <article className={`goal-card ${done ? 'done' : ''}`}>
      <header>
        <h4 className={done ? 'line-through' : ''}>{goal.title}</h4>
        <div className="goal-actions">
          <button className="btn btn-ghost sm" onClick={() => onToggle(goal)}>
            {done ? (
              <>
                <XCircle size={14} /> 重启
              </>
            ) : (
              <>
                <CheckCircle2 size={14} /> 完成
              </>
            )}
          </button>
          <button className="icon-btn danger" onClick={() => onRemove(goal)} title="删除">
            <Trash2 size={14} />
          </button>
        </div>
      </header>
      {goal.note && <p className="goal-note">{goal.note}</p>}
      <div className="goal-progress">
        {progress.length === 0 ? (
          <span className="empty-note">
            <Circle size={12} /> 还没有进展记录——在日报里提到它，AI 会自动识别。
          </span>
        ) : (
          <ul>
            {progress.slice(0, 10).map((p, i) => (
              <li key={`${p.date}-${i}`}>
                <span className="progress-date">{cnDate(p.date)}</span>
                <span className="progress-text">{p.progress}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <footer className="goal-meta">创建于 {cnDate(fmt(goal.createdAt))}</footer>
    </article>
  )
}

function fmt(ts: number): string {
  const d = new Date(ts)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
