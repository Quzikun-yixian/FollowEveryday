// 技能树的画布：圆形纸面、年轮、枝条、叶子与关系线，外加缩放/拖拽
// 初始"适配容器"交给 SVG 的 viewBox + preserveAspectRatio，不依赖 JS 量尺寸，
// 这样首帧就是最终构图（隐藏窗口里截图也不会停在半路）。
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from 'react'
import { Maximize2, Minus, Plus } from 'lucide-react'
import { skillLevelName } from '../../../../shared/types'
import { LEAF_LEN, SPROUT_LEN, branchPath, estimateWidth, leafPath, pathToRoot } from './layout'
import type { LayoutNode, TreeLayout } from './layout'

interface View {
  k: number
  tx: number
  ty: number
}

interface Props {
  layout: TreeLayout
  selectedId: string | null
  hoveredId: string | null
  onHover: (id: string | null) => void
  onSelect: (id: string) => void
  onClear: () => void
  showLinks: boolean
  /** 搜索命中的节点；null 表示没有在搜索 */
  matchIds: Set<string> | null
  sproutIds: Set<string>
  flashIds: Set<string>
  centerReq: { id: string; token: number } | null
}

const MIN_K = 0.5
const MAX_K = 2.5
const f = (v: number): number => Math.round(v * 100) / 100

function hashId(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}
const swayDelay = (id: string): number => -((hashId(id) % 70) / 10)
const swayDur = (id: string): number => 5.4 + (hashId(id) % 28) / 10

/** 首次进入按层级错峰：主干 → 领域 → 方向 → 叶子 */
const delayOf = (n: LayoutNode): number => 120 + (n.depth - 1) * 140 + (n.order % 5) * 18
const delayStyle = (n: LayoutNode): CSSProperties => ({ '--d': `${delayOf(n)}ms` } as CSSProperties)
const swayStyle = (id: string): CSSProperties =>
  ({ '--sway-delay': `${swayDelay(id)}s`, '--sway-dur': `${swayDur(id)}s` }) as CSSProperties
const leafStyle = (n: LayoutNode): CSSProperties =>
  ({
    '--leaf-fill': n.leaf.fill,
    '--leaf-fill-hi': n.leaf.fillHi,
    '--leaf-fill-sel': n.leaf.fillSel,
    '--leaf-stroke': n.leaf.stroke
  }) as CSSProperties

export default function TreeCanvas({
  layout,
  selectedId,
  hoveredId,
  onHover,
  onSelect,
  onClear,
  showLinks,
  matchIds,
  sproutIds,
  flashIds,
  centerReq
}: Props) {
  const boxRef = useRef<HTMLDivElement | null>(null)
  // k = 1、tx = ty = 0 就是"刚好放得下"
  const [view, setView] = useState<View>({ k: 1, tx: 0, ty: 0 })
  const dragRef = useRef<{ sx: number; sy: number; tx: number; ty: number; s: number; moved: boolean; onNode: boolean } | null>(null)
  const suppressClick = useRef(false)
  // 入场动画只在头一两秒挂上；之后摘掉，保证任何环境下最终都是"长好"的样子
  const [entered, setEntered] = useState(false)
  // 窗口没聚焦时（截图脚本就是这种）主线程动画不会推进，画面会停在半路，索性不做入场动画
  const [live, setLive] = useState(() => document.hasFocus() && document.visibilityState === 'visible')
  useEffect(() => {
    const t = window.setTimeout(() => setEntered(true), 1500)
    const sync = (): void => setLive(document.hasFocus() && document.visibilityState === 'visible')
    window.addEventListener('focus', sync)
    window.addEventListener('blur', sync)
    document.addEventListener('visibilitychange', sync)
    return () => {
      window.clearTimeout(t)
      window.removeEventListener('focus', sync)
      window.removeEventListener('blur', sync)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [])

  // 纸面四周留一点白，viewBox 比内容大一圈
  const pad = Math.max(layout.bounds.maxX - layout.bounds.minX, layout.bounds.maxY - layout.bounds.minY) * 0.012
  const vb = {
    x: layout.bounds.minX - pad,
    y: layout.bounds.minY - pad,
    w: layout.bounds.maxX - layout.bounds.minX + pad * 2,
    h: layout.bounds.maxY - layout.bounds.minY + pad * 2
  }

  const viewRef = useRef(view)
  viewRef.current = view

  /** 屏幕坐标 → viewBox 坐标（含 preserveAspectRatio 的居中留白） */
  const toViewBox = (clientX: number, clientY: number): { x: number; y: number } | null => {
    const el = boxRef.current
    if (!el) return null
    const r = el.getBoundingClientRect()
    const s = Math.min(r.width / vb.w, r.height / vb.h)
    return {
      x: vb.x + (clientX - r.left - (r.width - s * vb.w) / 2) / s,
      y: vb.y + (clientY - r.top - (r.height - s * vb.h) / 2) / s
    }
  }

  const zoomAt = useCallback((vx: number, vy: number, factor: number) => {
    const cur = viewRef.current
    const k = Math.min(MAX_K, Math.max(MIN_K, cur.k * factor))
    if (k === cur.k) return
    setView({ k, tx: vx - ((vx - cur.tx) * k) / cur.k, ty: vy - ((vy - cur.ty) * k) / cur.k })
  }, [])

  // React 的 onWheel 是被动监听，阻止页面滚动要挂原生事件
  useEffect(() => {
    const el = boxRef.current
    if (!el) return
    const onWheel = (e: WheelEvent): void => {
      e.preventDefault()
      const p = toViewBox(e.clientX, e.clientY)
      if (p) zoomAt(p.x, p.y, Math.exp(-e.deltaY * 0.0015))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [zoomAt, vb.x, vb.y, vb.w, vb.h])

  // 搜索结果居中：k 取大一点，看得清这片叶子
  useEffect(() => {
    if (!centerReq) return
    const n = layout.byId.get(centerReq.id)
    if (!n) return
    const k = Math.max(1.35, viewRef.current.k)
    setView({ k, tx: vb.x + vb.w / 2 - k * n.x, ty: vb.y + vb.h / 2 - k * n.y })
  }, [centerReq, layout, vb.x, vb.y, vb.w, vb.h])

  const zoomCenter = (factor: number): void => zoomAt(vb.x + vb.w / 2, vb.y + vb.h / 2, factor)
  const reset = (): void => {
    setView({ k: 1, tx: 0, ty: 0 })
  }

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>): void => {
    if (e.button !== 0) return
    const el = boxRef.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const cur = viewRef.current
    dragRef.current = {
      sx: e.clientX,
      sy: e.clientY,
      tx: cur.tx,
      ty: cur.ty,
      s: Math.min(r.width / vb.w, r.height / vb.h),
      moved: false,
      onNode: !!(e.target as Element).closest?.('[data-skill-id]')
    }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>): void => {
    const d = dragRef.current
    if (!d) return
    const dx = (e.clientX - d.sx) / d.s
    const dy = (e.clientY - d.sy) / d.s
    if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 4) d.moved = true
    if (d.moved) {
      setView({ k: viewRef.current.k, tx: d.tx + dx, ty: d.ty + dy })
    }
  }
  const endDrag = (e: ReactPointerEvent<HTMLDivElement>, cancelled: boolean): void => {
    const d = dragRef.current
    dragRef.current = null
    if (!d) return
    if (d.moved) {
      suppressClick.current = true
      window.setTimeout(() => {
        suppressClick.current = false
      }, 0)
      return
    }
    if (cancelled || d.onNode) return
    onClear()
  }

  // 悬停优先：正在看哪一片，就亮出到它为止的那条路
  const focusId = hoveredId ?? selectedId
  const focusMode = hoveredId ? 'hover' : selectedId ? 'selected' : null
  const pathSet = useMemo(() => (focusId ? new Set(pathToRoot(layout, focusId)) : null), [layout, focusId])
  const activeLinks = useMemo(() => {
    if (focusId) return new Set(layout.links.filter((l) => l.from === focusId || l.to === focusId).map((l) => l.id))
    if (matchIds) return new Set(layout.links.filter((l) => matchIds.has(l.from) && matchIds.has(l.to)).map((l) => l.id))
    return null
  }, [layout, focusId, matchIds])

  const isActive = (n: LayoutNode): boolean => {
    if (pathSet) return pathSet.has(n.id)
    if (matchIds) return matchIds.has(n.id)
    return true
  }
  const onPath = (n: LayoutNode): boolean => !!pathSet && pathSet.has(n.id) && pathSet.has(n.parentId ?? '')

  const clickNode = (id: string) => (e: ReactMouseEvent) => {
    e.stopPropagation()
    if (suppressClick.current) return
    onSelect(id)
  }

  const total = layout.nodes.length
  const svgClass = ['st-svg', live ? 'is-live' : '', live && !entered ? 'is-enter' : '', focusMode ? `st-focus-${focusMode}` : '']
    .filter(Boolean)
    .join(' ')

  return (
    <>
      <div
        className="st-canvas"
        ref={boxRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={(e) => endDrag(e, false)}
        onPointerCancel={(e) => endDrag(e, true)}
      >
        <svg
          className={svgClass}
          viewBox={`${f(vb.x)} ${f(vb.y)} ${f(vb.w)} ${f(vb.h)}`}
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label={`技能树，共 ${total} 项技能`}
        >
          <defs>
            <radialGradient id="st-paper-grad" cx="50%" cy="46%" r="56%">
              <stop offset="0%" stopColor="#fffefa" />
              <stop offset="70%" stopColor="#fdfbf4" />
              <stop offset="100%" stopColor="#f5f2e5" />
            </radialGradient>
            <radialGradient id="st-paper-shadow">
              <stop offset="82%" stopColor="rgba(27,52,64,0)" />
              <stop offset="93%" stopColor="rgba(27,52,64,.055)" />
              <stop offset="100%" stopColor="rgba(27,52,64,0)" />
            </radialGradient>
            <marker id="st-arrow" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 9 5 L 0 9 Z" fill="#af4628" />
            </marker>
          </defs>
          <g className="st-viewport" transform={`translate(${f(view.tx)} ${f(view.ty)}) scale(${f(view.k)})`}>
            <circle className="st-paper-shadow" r={f(layout.paperR + 18)} />
            <circle className="st-paper" r={f(layout.paperR)} />
            <g className="st-rings">
              {layout.rings.map((r) => (
                <circle key={r} className="st-ring" r={f(r)} />
              ))}
            </g>

            {showLinks && (
              <g className="st-links">
                {layout.links.map((l) => {
                  const active = activeLinks ? activeLinks.has(l.id) : true
                  const noteW = l.note ? estimateWidth(l.note, 11.5, 6.2) + 16 : 0
                  return (
                    <g key={l.id} className={`st-link-g ${active ? 'is-active' : 'is-dim'}`}>
                      <path
                        className={`st-link ${l.kind === 'series' ? 'st-link-series' : 'st-link-parallel'}`}
                        d={l.d}
                        markerEnd={l.kind === 'series' ? 'url(#st-arrow)' : undefined}
                      />
                      {l.note && active && focusId && (
                        <g className={`st-link-note ${l.kind}`} transform={`translate(${f(l.mx)} ${f(l.my + l.noteDy)})`}>
                          <rect x={-noteW / 2} y={-11} width={noteW} height={20} rx={6} />
                          <text y={3.5} textAnchor="middle">
                            {l.note}
                          </text>
                        </g>
                      )}
                    </g>
                  )
                })}
              </g>
            )}

            <g className="st-branches">
              {layout.nodes
                .filter((n) => n.depth === 1)
                .map((n) => (
                  <path
                    key={`trunk-${n.id}`}
                    className={`st-branch st-trunk ${onPath(n) ? 'is-path' : ''}`}
                    d={branchPath({ x: 0, y: 0 }, n)}
                    pathLength={1}
                    style={delayStyle(n)}
                  />
                ))}
              {layout.nodes
                .filter((n) => n.parentId)
                .map((n) => {
                  const p = layout.byId.get(n.parentId!)
                  const dim = pathSet ? !pathSet.has(n.id) : matchIds ? !matchIds.has(n.id) : false
                  return (
                    <path
                      key={`br-${n.id}`}
                      className={`st-branch st-b${n.depth} ${dim ? 'is-dim' : ''} ${onPath(n) ? 'is-path' : ''}`}
                      d={branchPath(p!, n)}
                      pathLength={1}
                      style={delayStyle(n)}
                    />
                  )
                })}
            </g>

            <g className="st-nodes">
              {layout.nodes.map((n) => {
                const isSelected = n.id === selectedId
                const isHover = n.id === hoveredId
                const cls = ['st-node', `st-d${n.depth}`]
                if (!isActive(n)) cls.push('is-dim')
                if (isSelected) cls.push('is-selected')
                if (isHover) cls.push('is-hover')
                if (sproutIds.has(n.id)) cls.push('is-sprout')
                if (flashIds.has(n.id)) cls.push('is-flash')
                return (
                  <g
                    key={n.id}
                    className={cls.join(' ')}
                    data-skill-id={n.id}
                    data-depth={n.depth}
                    role="button"
                    tabIndex={0}
                    aria-label={`${n.node.name}，${skillLevelName(n.node.xp)}，${n.node.xp} 次实践`}
                    style={{ transform: `translate(${f(n.x)}px, ${f(n.y)}px)`, ...delayStyle(n), ...leafStyle(n) }}
                    onMouseEnter={() => onHover(n.id)}
                    onMouseLeave={() => onHover(null)}
                    onFocus={() => onHover(n.id)}
                    onBlur={() => onHover(null)}
                    onClick={clickNode(n.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        onSelect(n.id)
                      }
                    }}
                  >
                    <NodeShape n={n} />
                    <text className={`st-label ${n.depth === 1 ? 'st-label-domain' : ''}`} x={n.label.x} y={n.label.y} textAnchor={n.label.anchor}>
                      {n.node.name}
                    </text>
                  </g>
                )
              })}
            </g>

            <g className="st-stamp">
              <circle className="st-stamp-circle" r={38} />
              <circle className="st-stamp-inner" r={32.5} />
              <text className="st-stamp-num" y={4} textAnchor="middle">
                {total}
              </text>
              <text className="st-stamp-sub" y={21} textAnchor="middle">
                项技能
              </text>
            </g>
          </g>
        </svg>
      </div>

      <div className="st-zoom" role="group" aria-label="视图控制">
        <button className="st-zoom-btn" title="放大" aria-label="放大" onClick={() => zoomCenter(1.25)}>
          <Plus size={14} />
        </button>
        <button className="st-zoom-btn" title="缩小" aria-label="缩小" onClick={() => zoomCenter(0.8)}>
          <Minus size={14} />
        </button>
        <button className="st-zoom-btn" title="复位视图" aria-label="复位视图" onClick={reset}>
          <Maximize2 size={13} />
        </button>
      </div>
    </>
  )
}

function NodeShape({ n }: { n: LayoutNode }) {
  if (n.depth === 1) {
    return (
      <g className="st-shape">
        <circle className="st-halo" r={26} />
        <circle className="st-focus-ring" r={24} />
        <circle className="st-flash-ring" r={26} />
        <circle className="st-domain" r={17} stroke={n.color} />
        <circle className="st-domain-inner" r={11} stroke={n.color} />
      </g>
    )
  }
  if (n.depth === 2) {
    return (
      <g className="st-shape">
        <circle className="st-halo" r={13} />
        <circle className="st-focus-ring" r={11} />
        <circle className="st-flash-ring" r={12} />
        <circle className="st-dot" r={5} />
      </g>
    )
  }
  if (n.level === 1) {
    // 破土的芽：棕色种壳 + 一小片嫩叶
    return (
      <g transform={`rotate(${(n.angle * 180) / Math.PI + 90})`}>
        <g className="st-shape">
          <circle className="st-halo" cy={-SPROUT_LEN * 0.5} r={SPROUT_LEN * 0.85} />
          <circle className="st-focus-ring" cy={-SPROUT_LEN * 0.5} r={SPROUT_LEN * 0.92} />
          <circle className="st-flash-ring" cy={-SPROUT_LEN * 0.5} r={SPROUT_LEN * 0.85} />
          <g className="st-sway" style={swayStyle(n.id)}>
            <path className="st-leaf" d={leafPath(SPROUT_LEN)} transform="translate(0 -3)" />
            <path className="st-vein" d={`M 0 ${-SPROUT_LEN * 0.15 - 3} L 0 ${-SPROUT_LEN * 0.82 - 3}`} />
          </g>
          <ellipse className="st-seed-shell" cy={-1.4} rx={3.9} ry={4.8} />
          <path className="st-seed-crack" d="M -0.6 -5.8 L 0.4 -2.4" />
          <circle className="st-stem" r={2.1} fill={n.color} />
        </g>
      </g>
    )
  }
  const L = LEAF_LEN * n.scale
  return (
    <g transform={`rotate(${(n.angle * 180) / Math.PI + 90})`}>
      <g className="st-shape">
        <circle className="st-halo" cy={-L / 2} r={L * 0.72} />
        <circle className="st-focus-ring" cy={-L / 2} r={L * 0.8} />
        <circle className="st-flash-ring" cy={-L / 2} r={L * 0.7} />
        <g className="st-sway" style={swayStyle(n.id)}>
          <path className="st-leaf" d={leafPath(L)} />
          <path className="st-vein" d={`M 0 ${-L * 0.1} L 0 ${-L * 0.86}`} />
        </g>
        {n.level >= 4 && <circle className="st-fruit" cy={-4.5} r={3.1} />}
        <circle className="st-stem" r={2.3} fill={n.color} />
      </g>
    </g>
  )
}
