import { useMemo, useState } from 'react'
import { BookMarked, Search, Sparkles, X } from 'lucide-react'
import { useApp } from '../App'
import ReportCard from '../components/ReportCard'

export default function Knowledge() {
  const { appState, go } = useApp()
  const [tag, setTag] = useState<string | null>(null)
  const [q, setQ] = useState('')

  const reports = appState?.reports ?? []
  const tags = useMemo(
    () =>
      Object.entries(appState?.knowledge.tags ?? {})
        .map(([t, ids]) => ({ tag: t, count: ids.length }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 60),
    [appState?.knowledge]
  )
  const maxCount = tags[0]?.count ?? 1

  const matched = useMemo(() => {
    const query = q.trim().toLowerCase()
    return reports.filter((r) => {
      const tagOk = !tag || (r.knowledge?.tags ?? []).includes(tag)
      const qOk = !query || (r.title + r.content).toLowerCase().includes(query)
      return tagOk && qOk
    })
  }, [reports, tag, q])

  const accomplishments = useMemo(
    () =>
      reports
        .flatMap((r) => (r.knowledge?.accomplishments ?? []).map((text) => ({ date: r.date, text })))
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 40),
    [reports]
  )

  const hasKnowledge = reports.length > 0

  return (
    <div className="knowledge">
      <header className="page-head">
        <div>
          <h2 className="serif">知识库</h2>
          <p className="page-sub">搜索日报，或按主题标签回看相关记录与成果。</p>
        </div>
      </header>

      {!hasKnowledge ? (
        <div className="empty-state">
          <BookMarked size={28} />
          <h3>知识库还是空的</h3>
          <p>先生成一篇日报，AI 会自动为它打上标签、摘出成果，沉淀到这里。</p>
          <button className="btn btn-primary" onClick={() => go('home')}>
            去生成日报
          </button>
        </div>
      ) : (
        <div className="knowledge-layout">
          <div className="knowledge-main">
            <div className="search-bar">
              <Search size={15} />
              <input
                aria-label="搜索日报"
                placeholder="搜索所有日报的内容…"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
              {(q || tag) && (
                <button className="icon-btn" onClick={() => { setQ(''); setTag(null) }} title="清除筛选">
                  <X size={14} />
                </button>
              )}
            </div>

            <div className="tag-cloud">
              {tags.map(({ tag: t, count }) => (
                <button
                  key={t}
                  aria-pressed={tag === t}
                  className={`tag-cloud-item ${tag === t ? 'active' : ''}`}
                  style={{ fontSize: 12 + (count / maxCount) * 8 }}
                  onClick={() => setTag(tag === t ? null : t)}
                >
                  {t}
                  <i>{count}</i>
                </button>
              ))}
            </div>

            <div className="match-info">
              {tag && <span className="chip agent">标签：{tag}</span>}
              {q && <span className="chip">关键词：{q}</span>}
              <span className="match-count">{matched.length} 篇匹配</span>
            </div>

            <div className="match-list">
              {matched.length === 0 ? (
                <p className="empty-note">没有匹配的记录，换个关键词试试。</p>
              ) : (
                matched.slice(0, 30).map((r) => <ReportCard key={r.id} report={r} showDate />)
              )}
            </div>
          </div>

          <aside className="knowledge-side">
            <h3>
              <Sparkles size={15} /> 成果摘录
            </h3>
            <ul className="accomplishments">
              {accomplishments.map((a, i) => (
                <li key={`${a.date}-${i}`}>
                  <span className="acc-date">{a.date.slice(5)}</span>
                  <span>{a.text}</span>
                </li>
              ))}
              {accomplishments.length === 0 && <li className="empty-note">暂无成果摘录</li>}
            </ul>
          </aside>
        </div>
      )}
    </div>
  )
}
