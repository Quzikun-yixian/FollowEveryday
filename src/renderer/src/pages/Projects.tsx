import { useEffect, useState } from 'react'
import { ExternalLink, FolderGit2, FolderOpen, Plus, Trash2 } from 'lucide-react'
import type { Project, ProjectFileStats } from '../../../shared/types'
import { api } from '../api'
import { useApp } from '../App'
import { fmtDateTime } from '../util'

export default function Projects() {
  const { appState, refresh, toast } = useApp()
  const [acts, setActs] = useState<Record<string, ProjectFileStats | null>>({})
  const projects = appState?.projects ?? []

  useEffect(() => {
    let alive = true
    for (const p of projects) {
      api
        .projectActivity(p.id)
        .then((s) => alive && setActs((m) => ({ ...m, [p.id]: s })))
        .catch(() => undefined)
    }
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projects.length])

  async function add(): Promise<void> {
    const p = await api.addProject()
    if (p) {
      await refresh()
      toast(`已关联「${p.name}」`)
      const s = await api.projectActivity(p.id)
      setActs((m) => ({ ...m, [p.id]: s }))
    }
  }

  async function remove(p: Project): Promise<void> {
    if (!window.confirm(`移除「${p.name}」？只会取消关联，不会动你的文件。`)) return
    await api.removeProject(p.id)
    await refresh()
    toast('已取消关联')
  }

  return (
    <div className="projects">
      <header className="page-head">
        <div>
          <h2 className="serif">工作文件夹</h2>
          <p className="page-sub">
            关联项目目录，将文件新增、修改和 Git 提交纳入每日记录。
          </p>
        </div>
        {projects.length > 0 && <button className="btn btn-primary" onClick={add}>
          <Plus size={16} /> 关联文件夹
        </button>}
      </header>

      <div className="project-grid">
        {projects.map((p) => {
          const a = acts[p.id]
          return (
            <article key={p.id} className="project-card" style={{ ['--pc' as string]: p.color }}>
              <header>
                <i className="project-color" />
                <h3>{p.name}</h3>
                {p.isGit && (
                  <span className="git-badge">
                    <FolderGit2 size={12} /> git
                  </span>
                )}
              </header>
              <div className="project-path" title={p.path}>
                {p.path}
              </div>
              {a ? (
                <>
                  <div className="project-stats">
                    <div>
                      <strong>{a.created}</strong>
                      <span>昨日新增</span>
                    </div>
                    <div>
                      <strong>{a.modified}</strong>
                      <span>昨日修改</span>
                    </div>
                    <div>
                      <strong>{a.commits.length}</strong>
                      <span>昨日提交</span>
                    </div>
                    <div>
                      <strong>{a.uncommitted}</strong>
                      <span>未提交</span>
                    </div>
                  </div>
                  {a.commits.length > 0 && (
                    <ul className="commit-list">
                      {a.commits.slice(0, 3).map((c) => (
                        <li key={c.hash}>
                          <span className="commit-time">{fmtDateTime(c.time).slice(5)}</span>
                          <span className="commit-msg">{c.message}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              ) : (
                <div className="project-stats loading-inline">统计昨日活动中…</div>
              )}
              <footer>
                <button className="icon-btn" title="在资源管理器中打开" onClick={() => api.openPath(p.path)}>
                  <ExternalLink size={14} />
                </button>
                <button className="icon-btn danger" title="取消关联" onClick={() => remove(p)}>
                  <Trash2 size={14} />
                </button>
              </footer>
            </article>
          )
        })}

        {projects.length > 0 && <button className="project-card add-card" onClick={add}>
          <Plus size={22} strokeWidth={1.5} /><span>关联其他文件夹</span>
        </button>}
      </div>

      {projects.length === 0 && (
        <div className="empty-state">
          <FolderOpen size={28} /><h3>关联第一个工作文件夹</h3>
          <p>可以选择代码仓库、论文目录，或存放项目文档的文件夹。</p>
          <button className="btn btn-primary" onClick={add}><Plus size={16} /> 选择文件夹</button>
        </div>
      )}
    </div>
  )
}
