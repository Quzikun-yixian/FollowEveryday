// 技能树：把每天做过的事长成一棵树
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { LoaderCircle, RotateCcw, Search, Sparkles, Sprout, X } from 'lucide-react'
import type { SkillTree as SkillTreeData } from '../../../shared/types'
import { api } from '../api'
import { useApp } from '../App'
import TreeCanvas from './skillTree/TreeCanvas'
import DetailPanel from './skillTree/DetailPanel'
import { buildLayout, leafPath } from './skillTree/layout'
import '../skill-tree.css'

type Busy = null | 'reorg' | 'regrow' | 'move' | 'archive' | 'rename'

function fail(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}

export default function SkillTree() {
  const { toast, go } = useApp()
  const [tree, setTree] = useState<SkillTreeData | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [busy, setBusy] = useState<Busy>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [showLinks, setShowLinks] = useState(true)
  const [sproutIds, setSproutIds] = useState<Set<string>>(new Set())
  const [flashIds, setFlashIds] = useState<Set<string>>(new Set())
  const [centerReq, setCenterReq] = useState<{ id: string; token: number } | null>(null)
  /** 还有多少篇日报在排队等着种 */
  const [pending, setPending] = useState(0)
  const [lastError, setLastError] = useState<string | null>(null)
  const prevRef = useRef<SkillTreeData | null>(null)
  const tokenRef = useRef(0)
  const flashTimer = useRef<number | undefined>(undefined)

  // 新出现的节点标记为"发芽"；老节点保持原位，位置用 transform 过渡
  const applyTree = useCallback((t: SkillTreeData) => {
    const prev = prevRef.current
    if (prev) {
      const before = new Set(prev.nodes.filter((n) => !n.archived).map((n) => n.id))
      setSproutIds(new Set(t.nodes.filter((n) => !n.archived && !before.has(n.id)).map((n) => n.id)))
    }
    prevRef.current = t
    setTree(t)
  }, [])

  const load = useCallback(async () => {
    try {
      const t = await api.getSkillTree()
      setPending(t.pendingReports ?? 0)
      if (t.pendingReports) setLastError(null)
      applyTree(t)
    } catch (e) {
      toast(`读取技能树失败：${fail(e)}`, 'err')
    } finally {
      setLoaded(true)
    }
  }, [applyTree, toast])

  useEffect(() => {
    void load()
  }, [load])

  // 日报落地或补种出一批后刷新：App 层负责提示，这里更新排队数、错误和树本身
  useEffect(
    () =>
      api.onSkillsGrown((e) => {
        if (e.error) setLastError(e.error)
        if (typeof e.pending === 'number') setPending(e.pending)
        api.getSkillTree()
          .then((t) => {
            setPending(t.pendingReports ?? 0)
            applyTree(t)
          })
          .catch((err) => toast(`刷新技能树失败：${fail(err)}`, 'err'))
      }),
    [applyTree, toast]
  )

  // 还有日报在排队时定时来看一眼：慢模型一批要一两分钟，事件万一丢了也能自己恢复
  useEffect(() => {
    if (pending <= 0) return
    const id = window.setInterval(() => void load(), 15000)
    return () => window.clearInterval(id)
  }, [pending, load])

  useEffect(() => () => window.clearTimeout(flashTimer.current), [])

  const layout = useMemo(() => (tree ? buildLayout(tree) : null), [tree])
  const visibleCount = tree ? tree.nodes.filter((n) => !n.archived).length : 0

  useEffect(() => {
    if (selectedId && layout && !layout.byId.has(selectedId)) setSelectedId(null)
  }, [layout, selectedId])

  useEffect(() => {
    if (!layout) return
    if (hoveredId && !layout.byId.has(hoveredId)) setHoveredId(null)
  }, [layout, hoveredId])

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q || !layout) return []
    return layout.nodes
      .filter((n) => n.node.name.toLowerCase().includes(q) || (n.node.aliases ?? []).some((a) => a.toLowerCase().includes(q)))
      .slice(0, 8)
  }, [query, layout])

  const matchIds = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q || !layout) return null
    const s = new Set<string>()
    for (const n of layout.nodes) {
      if (n.node.name.toLowerCase().includes(q) || (n.node.aliases ?? []).some((a) => a.toLowerCase().includes(q))) s.add(n.id)
    }
    return s
  }, [query, layout])

  function flash(ids: string[]): void {
    if (!ids.length) return
    setFlashIds(new Set(ids))
    window.clearTimeout(flashTimer.current)
    flashTimer.current = window.setTimeout(() => setFlashIds(new Set()), 2000)
  }

  function pick(id: string): void {
    setSelectedId(id)
    tokenRef.current += 1
    setCenterReq({ id, token: tokenRef.current })
    setQuery('')
  }

  async function reorganize(): Promise<void> {
    if (!window.confirm('让 AI 重新梳理这棵树？它会调整枝条的归属，不会丢掉任何技能。')) return
    setBusy('reorg')
    try {
      applyTree(await api.reorganizeSkillTree())
      toast('AI 已重新梳理这棵树')
    } catch (e) {
      toast(`修剪失败：${fail(e)}`, 'err')
    } finally {
      setBusy(null)
    }
  }

  async function regrow(): Promise<void> {
    if (!window.confirm('重新培育会清空现在的树，从第一篇日报重新长一遍，手动调整也会丢失。继续吗？')) return
    setBusy('regrow')
    try {
      setSelectedId(null)
      applyTree(await api.regrowSkillTree())
      toast('已从第一篇日报重新长了一遍')
    } catch (e) {
      toast(`重新培育失败：${fail(e)}`, 'err')
    } finally {
      setBusy(null)
    }
  }

  async function handleMove(id: string, parentId: string | null): Promise<void> {
    setBusy('move')
    try {
      applyTree(await api.moveSkill(id, parentId))
      toast('已挪到新的枝上')
    } catch (e) {
      toast(`挪动失败：${fail(e)}`, 'err')
    } finally {
      setBusy(null)
    }
  }

  async function handleArchive(id: string): Promise<void> {
    setBusy('archive')
    try {
      applyTree(await api.updateSkill(id, { archived: true }))
      setSelectedId((cur) => (cur === id ? null : cur))
      toast('已修剪，可用「重新培育」恢复')
    } catch (e) {
      toast(`修剪失败：${fail(e)}`, 'err')
    } finally {
      setBusy(null)
    }
  }

  async function handleRename(id: string, name: string): Promise<void> {
    setBusy('rename')
    try {
      applyTree(await api.updateSkill(id, { name }))
      toast('已改名')
    } catch (e) {
      toast(`改名失败：${fail(e)}`, 'err')
    } finally {
      setBusy(null)
    }
  }

  const empty = !!tree && visibleCount === 0

  return (
    <div className="st-page">
      <header className="page-head">
        <div>
          <h2 className="serif">技能树</h2>
          <p className="page-sub">每天做过的事，都会在这里长成一片叶子。看得见的累积，就是你的年轮。</p>
        </div>
        {tree && !empty && (
          <div className="st-head-actions">
            <button className="btn" onClick={() => void reorganize()} disabled={!!busy}>
              {busy === 'reorg' ? <LoaderCircle className="spin" size={14} /> : <Sparkles size={14} />}
              {busy === 'reorg' ? 'AI 正在修剪…' : '让 AI 修剪'}
            </button>
            <button className="btn btn-ghost" onClick={() => void regrow()} disabled={!!busy}>
              {busy === 'regrow' ? <LoaderCircle className="spin" size={13} /> : <RotateCcw size={13} />}
              {busy === 'regrow' ? '正在重新培育…' : '重新培育'}
            </button>
          </div>
        )}
      </header>

      {pending > 0 && !empty && (
        <div className="st-pending" role="status">
          <LoaderCircle className="spin" size={14} /> 还有 {pending} 篇旧日报在补种，树会接着长
        </div>
      )}

      {!tree ? (
        loaded ? (
          <div className="empty-state">
            <Sprout size={28} />
            <h3>这棵树暂时读不出来</h3>
            <p>可能是数据还没准备好，稍后再试一次。</p>
            <button className="btn" onClick={() => void load()}>
              重试
            </button>
          </div>
        ) : (
          <div className="loading">正在描绘这棵树…</div>
        )
      ) : empty && pending > 0 ? (
        <div className="empty-state" role="status" aria-live="polite">
          <LoaderCircle className="spin" size={28} />
          <h3>正在种第一棵树</h3>
          <p>还有 {pending} 篇日报等着长到树上。慢一些的模型一批要一两分钟，可以先去忙别的，长出来会提示你。</p>
        </div>
      ) : empty && lastError ? (
        <div className="empty-state">
          <Sprout size={28} />
          <h3>这次没能长出来</h3>
          <p>
            原因：{lastError}。点一下重试，或者稍后再进这一页，会自动接着种。
          </p>
          <button className="btn btn-primary" onClick={() => void load()}>
            重试
          </button>
        </div>
      ) : empty ? (
        <div className="empty-state">
          <Sprout size={28} />
          <h3>技能树还是一片空白</h3>
          <p>生成第一篇日报后，这里会长出第一颗种子。</p>
          <button className="btn btn-primary" onClick={() => go('home')}>
            去生成日报
          </button>
        </div>
      ) : layout ? (
        <div className="st-layout">
          <section className="st-stage" aria-label="技能树画布">
            <TreeCanvas
              layout={layout}
              selectedId={selectedId}
              hoveredId={hoveredId}
              onHover={setHoveredId}
              onSelect={setSelectedId}
              onClear={() => setSelectedId(null)}
              showLinks={showLinks}
              matchIds={matchIds}
              sproutIds={sproutIds}
              flashIds={flashIds}
              centerReq={centerReq}
            />

            <div className="st-search">
              <div className="st-search-box">
                <Search size={14} />
                <input
                  aria-label="搜索技能"
                  placeholder="找一片叶子…"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setQuery('')
                  }}
                />
                {query && (
                  <button className="st-search-clear" onClick={() => setQuery('')} aria-label="清除搜索">
                    <X size={12} />
                  </button>
                )}
              </div>
              {query.trim() && (
                <div className="st-search-pop">
                  {matches.length === 0 ? (
                    <p className="st-search-empty">没有找到「{query.trim()}」</p>
                  ) : (
                    matches.map((m) => (
                      <button key={m.id} className="st-search-item" onClick={() => pick(m.id)}>
                        <span className="st-search-item-name">{m.node.name}</span>
                        <span className="st-search-item-path">
                          {layout.byId.get(m.domainId)?.node.name} · {m.node.xp} 次
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            <div className="st-foot">
              <div className="st-legend" aria-hidden="true">
                <span className="st-legend-item">
                  <MiniSprout />
                  种子
                </span>
                <span className="st-legend-item">
                  <MiniLeaf scale={0.72} />嫩芽
                </span>
                <span className="st-legend-item">
                  <MiniLeaf scale={0.8} />新枝
                </span>
                <span className="st-legend-item">
                  <MiniLeaf scale={1} fruit />繁茂
                </span>
                <span className="st-legend-item">
                  <MiniLeaf scale={1.22} fruit />参天
                </span>
                <span className="st-legend-sep" />
                <span className="st-legend-item">
                  <i className="st-line-series" />
                  串
                </span>
                <span className="st-legend-item">
                  <i className="st-line-parallel" />
                  并
                </span>
              </div>
              <button className={`st-toggle ${showLinks ? 'on' : ''}`} aria-pressed={showLinks} onClick={() => setShowLinks((v) => !v)}>
                <span className="st-toggle-track">
                  <i />
                </span>
                关系线
              </button>
            </div>
          </section>

          <DetailPanel
            tree={tree}
            layout={layout}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onFlash={flash}
            onMove={handleMove}
            onArchive={handleArchive}
            onRename={handleRename}
            busy={!!busy}
          />
        </div>
      ) : null}
    </div>
  )
}

function MiniLeaf({ scale, fruit }: { scale: number; fruit?: boolean }) {
  const L = 26 * scale
  return (
    <svg className="st-mini-leaf" width={13} height={22} viewBox="-10 -30 20 32" aria-hidden="true">
      <path d={leafPath(L)} fill="#71905f" fillOpacity={0.92} stroke="#4d6f45" strokeWidth={0.8} />
      <path d={`M 0 ${-L * 0.1} L 0 ${-L * 0.86}`} stroke="#3f5c39" strokeWidth={0.7} strokeOpacity={0.55} fill="none" />
      {fruit && <circle cy={-3.6} r={2.1} fill="#af4628" />}
      <circle r={1.6} fill="#3d6b5e" />
    </svg>
  )
}

/** 图例里的「种子」：种壳 + 一小片嫩叶 */
function MiniSprout() {
  return (
    <svg className="st-mini-leaf" width={12} height={22} viewBox="-8 -22 16 24" aria-hidden="true">
      <path d={leafPath(15)} transform="translate(0 -2)" fill="#7fa566" stroke="#4d6f45" strokeWidth={0.8} />
      <ellipse cy={-1} rx={3.4} ry={4.2} fill="#8a6a4a" stroke="#6b5138" strokeWidth={0.8} />
      <circle r={1.5} fill="#3d6b5e" />
    </svg>
  )
}
