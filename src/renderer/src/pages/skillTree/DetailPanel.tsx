// 技能树右侧面板：未选中时看整体，选中时看这一片叶子是怎么长出来的
import { Fragment, useMemo, useState } from 'react'
import { ArrowLeft, ChevronRight, CornerUpRight, PenLine, Scissors } from 'lucide-react'
import { SKILL_LEVELS, skillLevelName } from '../../../../shared/types'
import type { SkillTree } from '../../../../shared/types'
import { addDays, fmtDate } from '../../util'
import { descendantsOf, pathToRoot } from './layout'
import type { LayoutNode, TreeLayout } from './layout'

interface Props {
  tree: SkillTree
  layout: TreeLayout
  selectedId: string | null
  onSelect: (id: string) => void
  onClear: () => void
  onFlash: (ids: string[]) => void
  onMove: (id: string, parentId: string | null) => Promise<void>
  onArchive: (id: string) => Promise<void>
  onRename: (id: string, name: string) => Promise<void>
  busy: boolean
}

export default function DetailPanel(props: Props) {
  const selected = props.selectedId ? props.layout.byId.get(props.selectedId) ?? null : null
  return (
    <aside className="st-side" aria-label={selected ? '技能详情' : '成长概览'}>
      {selected ? <Selected key={selected.id} {...props} node={selected} /> : <Overview {...props} />}
    </aside>
  )
}

function Overview({ tree, layout, onSelect, onFlash }: Props) {
  const nodes = layout.nodes
  const domains = nodes.filter((n) => n.depth === 1)
  // 上级的 xp 已经是下级之和，只有叶子上的实践次数不重复
  const practices = nodes.filter((n) => n.children.length === 0).reduce((s, n) => s + n.node.xp, 0)
  const today = new Date()
  const weekStart = fmtDate(addDays(today, -((today.getDay() + 6) % 7)))
  const weekNew = nodes.filter((n) => n.node.born >= weekStart).length

  const branches = domains
    .map((d) => ({ id: d.id, name: d.node.name, color: d.color, leaves: layout.leafCounts.get(d.id) ?? 1 }))
    .sort((a, b) => b.leaves - a.leaves || a.name.localeCompare(b.name))
    .slice(0, 3)
  const maxLeaves = Math.max(1, ...branches.map((b) => b.leaves))
  const log = tree.log.slice(0, 5)

  return (
    <>
      <header className="st-overview">
        <h3 className="serif">成长概览</h3>
        <dl className="st-stats">
          <div><dt>技能节点</dt><dd>{nodes.length}</dd></div>
          <div><dt>领域</dt><dd>{domains.length}</dd></div>
          <div><dt>实践次数</dt><dd>{practices}</dd></div>
        </dl>
        <p className="st-week">本周新增 <strong>{weekNew}</strong> 个节点</p>
      </header>

      <div className="st-side-body">
        <section className="st-sec">
          <h4 className="st-sec-title">活跃领域</h4>
          <ul className="st-branches">
            {branches.map((b) => (
              <li key={b.id}>
                <button className="st-branch-row" onClick={() => onSelect(b.id)} title={`选中「${b.name}」`}>
                  <span className="st-branch-meta">
                    <i className="st-branch-dot" style={{ background: b.color }} />
                    <span className="st-branch-name">{b.name}</span>
                    <span className="st-branch-count">{b.leaves} 片叶子</span>
                  </span>
                  <span className="st-bar" aria-hidden="true">
                    <i style={{ width: `${(b.leaves / maxLeaves) * 100}%`, background: b.color }} />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section className="st-sec">
          <h4 className="st-sec-title">最近生长</h4>
          <ul className="st-log">
            {log.map((e) => (
              <li key={e.id}>
                <button className="st-log-row" onClick={() => onFlash(e.sprouted.length ? e.sprouted : e.grown)} title="让这次长出的叶子闪一下">
                  <time className="st-log-date" dateTime={e.date}>{e.date.slice(5)}</time>
                  <span className="st-log-text">{e.summary}</span>
                </button>
              </li>
            ))}
            {log.length === 0 && <li className="st-empty-note">还没有生长记录</li>}
          </ul>
        </section>
      </div>
    </>
  )
}

function Selected({
  layout,
  node,
  onSelect,
  onClear,
  onMove,
  onArchive,
  onRename,
  busy
}: Props & { node: LayoutNode }) {
  const chain = pathToRoot(layout, node.id)
  const level = SKILL_LEVELS.find((l) => l.level === node.level)!
  const next = SKILL_LEVELS.find((l) => l.level === node.level + 1)
  const progress = next ? Math.min(1, Math.max(0, (node.node.xp - level.min) / (next.min - level.min))) : 1
  const remain = next ? next.min - node.node.xp : 0

  const evidence = useMemo(() => [...node.node.evidence].sort((a, b) => b.date.localeCompare(a.date)), [node])
  const [showAll, setShowAll] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const [name, setName] = useState(node.node.name)
  const [moving, setMoving] = useState(false)
  const [parentId, setParentId] = useState(node.parentId ?? '')

  // 候选上级：排除自己与自己的后代，按层级缩进
  const candidates = useMemo(() => {
    const banned = descendantsOf(layout, node.id)
    banned.add(node.id)
    return layout.nodes.filter((n) => !banned.has(n.id))
  }, [layout, node.id])

  async function saveName(): Promise<void> {
    const value = name.trim()
    if (!value || value === node.node.name) {
      setRenaming(false)
      setName(node.node.name)
      return
    }
    await onRename(node.id, value)
    setRenaming(false)
  }

  async function confirmMove(): Promise<void> {
    if (parentId === (node.parentId ?? '')) return
    await onMove(node.id, parentId || null)
    setMoving(false)
  }

  async function archive(): Promise<void> {
    if (!window.confirm(`修剪「${node.node.name}」？它会从树上隐藏，之后可用「重新培育」恢复。`)) return
    await onArchive(node.id)
  }

  return (
    <div className="st-side-body st-selected">
      <button className="st-back" onClick={onClear}><ArrowLeft size={14} /> 成长概览</button>
      {chain.length > 1 && <nav className="st-crumbs" aria-label="上级路径">
        {chain.slice(0, -1).map((id, i) => (
          <Fragment key={id}>
            {i > 0 && <ChevronRight className="st-crumb-sep" size={11} />}
            <button className="st-crumb-btn" onClick={() => onSelect(id)}>
              {layout.byId.get(id)!.node.name}
            </button>
          </Fragment>
        ))}
      </nav>}

      {renaming ? (
        <div className="st-rename">
          <input
            value={name}
            autoFocus
            aria-label="新的技能名"
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void saveName()
              if (e.key === 'Escape') {
                setRenaming(false)
                setName(node.node.name)
              }
            }}
          />
          <button className="btn sm btn-primary" onClick={() => void saveName()} disabled={busy}>
            保存
          </button>
          <button
            className="btn sm btn-ghost"
            onClick={() => {
              setRenaming(false)
              setName(node.node.name)
            }}
          >
            取消
          </button>
        </div>
      ) : (
        <h3 className="serif">{node.node.name}</h3>
      )}

      <div className="st-level">
        <span className="st-badge" style={node.level === 5 ? { background: '#f6ecd7', color: '#6d5220' } : undefined}>
          {skillLevelName(node.node.xp)} · {node.node.xp} 次实践
        </span>
      </div>

      <div className="st-progress">
        <div className="st-bar">
          <i style={{ width: `${progress * 100}%`, background: node.color }} />
        </div>
        <span className="st-progress-text">{next ? `再练 ${remain} 次到「${next.name}」` : '已经长到参天'}</span>
      </div>

      {node.node.note && <p className="st-note">{node.node.note}</p>}

      <section className="st-sec">
        <h4 className="st-sec-title">
          日报证据 <span>{evidence.length}</span>
        </h4>
        <ul className="st-evidence">
          {(showAll ? evidence : evidence.slice(0, 6)).map((e, i) => (
            <li key={`${e.reportId}-${i}`}>
              <time className="st-ev-date" dateTime={e.date}>{e.date.slice(5)}</time>
              <span className="st-ev-text">{e.text}</span>
            </li>
          ))}
          {evidence.length === 0 && <li className="st-empty-note">这一片还没有留下证据</li>}
        </ul>
        {evidence.length > 6 && (
          <button className="text-btn" onClick={() => setShowAll((v) => !v)}>
            {showAll ? '收起' : `展开全部 ${evidence.length} 条`}
          </button>
        )}
      </section>

      <div className="st-actions">
        {moving ? (
          <div className="st-move">
            <select value={parentId} onChange={(e) => setParentId(e.target.value)} aria-label="选择新的上级">
              {node.parentId && <option value="">升为领域</option>}
              {candidates.map((c) => (
                <option key={c.id} value={c.id}>
                  {'　'.repeat(c.depth - 1)}
                  {c.node.name}
                </option>
              ))}
            </select>
            <button className="btn sm btn-primary" onClick={() => void confirmMove()} disabled={busy || parentId === (node.parentId ?? '')}>
              挪过去
            </button>
            <button
              className="btn sm btn-ghost"
              onClick={() => {
                setMoving(false)
                setParentId(node.parentId ?? '')
              }}
            >
              取消
            </button>
          </div>
        ) : (
          <button className="btn sm" onClick={() => setMoving(true)}>
            <CornerUpRight size={13} /> 换个上级
          </button>
        )}
        <button
          className="btn sm"
          onClick={() => {
            setRenaming(true)
            setName(node.node.name)
          }}
        >
          <PenLine size={13} /> 改名
        </button>
        <button className="btn sm danger" onClick={() => void archive()} disabled={busy}>
          <Scissors size={13} /> 修剪
        </button>
      </div>
    </div>
  )
}
