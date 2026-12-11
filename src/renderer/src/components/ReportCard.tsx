import { useState } from 'react'
import { ChevronDown, ChevronUp, Copy, Download, FilePenLine, Trash2 } from 'lucide-react'
import type { Report } from '../../../shared/types'
import { TEMPLATE_LABELS } from '../../../shared/types'
import { api } from '../api'
import { useApp } from '../App'
import MarkdownView from './MarkdownView'
import { cnDate } from '../util'

export default function ReportCard({
  report,
  defaultExpanded = false,
  showDate = false,
  onChanged
}: {
  report: Report
  defaultExpanded?: boolean
  showDate?: boolean
  onChanged?: () => void
}) {
  const { toast, refresh } = useApp()
  const [expanded, setExpanded] = useState(defaultExpanded)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(report.content)

  async function copy(): Promise<void> {
    await navigator.clipboard.writeText(report.content)
    toast('已复制全文')
  }

  async function exportMd(): Promise<void> {
    const r = await api.exportReport(report.id)
    if (!r.canceled) toast('已导出 Markdown 文件')
  }

  async function saveEdit(): Promise<void> {
    await api.saveReport(report.id, draft)
    setEditing(false)
    await refresh()
    toast('已保存修改')
    onChanged?.()
  }

  async function remove(): Promise<void> {
    if (!window.confirm('确定删除这篇记录吗？此操作不可恢复。')) return
    await api.deleteReport(report.id)
    await refresh()
    toast('已删除')
    onChanged?.()
  }

  const k = report.knowledge

  return (
    <article className={`report-card ${expanded ? 'expanded' : ''}`}>
      <header className="report-head" onClick={() => !editing && setExpanded((v) => !v)}>
        <span className={`tpl-badge tpl-${report.template}`}>{TEMPLATE_LABELS[report.template]}</span>
        {showDate && <span className="report-date">{cnDate(report.date)}</span>}
        <h3 className="report-title">{report.title}</h3>
        <div className="report-stats">
          {report.stats.conversations} 会话 · {report.stats.files} 文件
          {report.stats.commits > 0 ? ` · ${report.stats.commits} 提交` : ''}
        </div>
        <button className="icon-btn" title={expanded ? '收起' : '展开'}>
          {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>
      </header>

      {k?.tags?.length ? (
        <div className="report-tags" onClick={() => !editing && setExpanded(true)}>
          {k.tags.slice(0, 8).map((t) => (
            <span key={t} className="tag">
              {t}
            </span>
          ))}
          {k.mood && <span className="tag mood">{k.mood}</span>}
        </div>
      ) : null}

      {expanded && (
        <div className="report-body">
          {editing ? (
            <>
              <textarea className="edit-area" value={draft} onChange={(e) => setDraft(e.target.value)} />
              <div className="report-actions">
                <button className="btn btn-primary sm" onClick={saveEdit}>
                  保存
                </button>
                <button
                  className="btn btn-ghost sm"
                  onClick={() => {
                    setDraft(report.content)
                    setEditing(false)
                  }}
                >
                  取消
                </button>
              </div>
            </>
          ) : (
            <>
              <MarkdownView content={report.content} className="report-md" />
              <div className="report-actions">
                <button className="btn btn-ghost sm" onClick={copy}>
                  <Copy size={14} /> 复制
                </button>
                <button className="btn btn-ghost sm" onClick={exportMd}>
                  <Download size={14} /> 导出 .md
                </button>
                <button className="btn btn-ghost sm" onClick={() => setEditing(true)}>
                  <FilePenLine size={14} /> 编辑
                </button>
                <button className="btn btn-ghost sm danger" onClick={remove}>
                  <Trash2 size={14} /> 删除
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </article>
  )
}
