import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, PointerEvent as ReactPointerEvent, ReactNode } from 'react'
import { Maximize2, Minus, Plus, Sprout } from 'lucide-react'
import { skillLevelName } from '../../../../shared/types'
import { LEAF_LEN, SPROUT_LEN, branchPath, leafPath, pathToRoot } from './layout'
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
  toolbar: ReactNode
  /** 搜索命中的节点；null 表示没有在搜索 */
  matchIds: Set<string> | null
  sproutIds: Set<string>
  flashIds: Set<string>
  centerReq: { id: string; token: number } | null
}

const MIN_K = 0.5
const MAX_K = 4
const f = (v: number): number => Math.round(v * 100) / 100

/** 首次进入按层级错峰：主干 → 领域 → 方向 → 叶子 */
const delayOf = (n: LayoutNode): number => 120 + (n.depth - 1) * 140 + (n.order % 5) * 18
const delayStyle = (n: LayoutNode): CSSProperties => ({ '--d': `${delayOf(n)}ms` } as CSSProperties)
const leafStyle = (n: LayoutNode): CSSProperties =>
  ({
    '--branch-color': n.color,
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
  toolbar,
  matchIds,
  sproutIds,
  flashIds,
  centerReq
}: Props) {
  const boxRef = useRef<HTMLDivElement | null>(null)
  // k = 1、tx = ty = 0 就是"刚好放得下"
  const [view, setView] = useState<View>({ k: 1, tx: 0, ty: 0 })
  const dragRef = useRef<{
    pointerId: number
    sx: number
    sy: number
    tx: number
    ty: number
    s: number
    moved: boolean
    onNode: boolean
  } | null>(null)
  const suppressClick = useRef(false)
  const centeredToken = useRef(0)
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

  const pad = 26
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
    if (!centerReq || centeredToken.current === centerReq.token) return
    const n = layout.byId.get(centerReq.id)
    const box = boxRef.current
    if (!n || !box) return
    centeredToken.current = centerReq.token
    const fit = Math.min(box.clientWidth / vb.w, box.clientHeight / vb.h)
    const k = Math.min(MAX_K, Math.max(1.35, 1 / fit, viewRef.current.k))
    setView({ k, tx: vb.x + vb.w / 2 - k * n.x, ty: vb.y + vb.h / 2 - k * n.y })
  }, [centerReq, layout, vb.x, vb.y, vb.w, vb.h])

  const zoomCenter = (factor: number): void => zoomAt(vb.x + vb.w / 2, vb.y + vb.h / 2, factor)
  const reset = (): void => {
    setView({ k: 1, tx: 0, ty: 0 })
  }

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>): void => {
    if (e.button !== 0 || dragRef.current) return
    const el = boxRef.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const cur = viewRef.current
    dragRef.current = {
      pointerId: e.pointerId,
      sx: e.clientX,
      sy: e.clientY,
      tx: cur.tx,
      ty: cur.ty,
      s: Math.min(r.width / vb.w, r.height / vb.h),
      moved: false,
      onNode: !!(e.target as Element).closest?.('[data-skill-id]')
    }
  }
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>): void => {
    const d = dragRef.current
    if (!d || d.pointerId !== e.pointerId) return
    const dx = e.clientX - d.sx
    const dy = e.clientY - d.sy
    if (!d.moved) {
      if (Math.hypot(dx, dy) <= 4) return
      d.moved = true
      e.currentTarget.setPointerCapture(e.pointerId)
      onHover(null)
    }
    setView({ k: viewRef.current.k, tx: d.tx + dx / d.s, ty: d.ty + dy / d.s })
  }
  const endDrag = (e: ReactPointerEvent<HTMLDivElement>, cancelled: boolean): void => {
    const d = dragRef.current
    if (!d || d.pointerId !== e.pointerId) return
    dragRef.current = null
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

  const focusId = hoveredId ?? selectedId
  const focusMode = matchIds ? 'search' : hoveredId ? 'hover' : selectedId ? 'selected' : null
  const pathSet = useMemo(() => {
    if (matchIds) return new Set([...matchIds].flatMap((id) => pathToRoot(layout, id)))
    return focusId ? new Set(pathToRoot(layout, focusId)) : null
  }, [layout, focusId, matchIds])

  const total = layout.nodes.length
  const svgClass = ['st-svg', live ? 'is-live' : '', live && !entered ? 'is-enter' : '', focusMode ? `st-focus-${focusMode}` : '']
    .filter(Boolean)
    .join(' ')

  return (
    <>
      <div className="st-toolbar">
        {toolbar}
        <div className="st-zoom" role="group" aria-label="视图控制">
          <button className="st-zoom-btn" title="缩小" aria-label="缩小" disabled={view.k <= MIN_K} onClick={() => zoomCenter(0.8)}>
            <Minus size={16} />
          </button>
          <span className="st-zoom-value" aria-label="缩放比例">{Math.round(view.k * 100)}%</span>
          <button className="st-zoom-btn" title="放大" aria-label="放大" disabled={view.k >= MAX_K} onClick={() => zoomCenter(1.25)}>
            <Plus size={16} />
          </button>
          <button className="st-zoom-btn st-zoom-reset" title="复位视图" aria-label="复位视图" onClick={reset}>
            <Maximize2 size={14} />
          </button>
        </div>
      </div>
      <div
        className="st-canvas"
        ref={boxRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={(e) => endDrag(e, false)}
        onPointerCancel={(e) => endDrag(e, true)}
        onPointerLeave={(e) => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) endDrag(e, true)
        }}
      >
        <svg
          className={svgClass}
          viewBox={`${f(vb.x)} ${f(vb.y)} ${f(vb.w)} ${f(vb.h)}`}
          preserveAspectRatio="xMidYMid meet"
          role="group"
          aria-label={`技能树，共 ${total} 项技能`}
        >
          <g className="st-viewport" transform={`translate(${f(view.tx)} ${f(view.ty)}) scale(${f(view.k)})`}>
            <g className="st-rings" aria-hidden="true">
              {layout.rings.map((r) => (
                <circle key={r} className="st-ring" r={f(r)} />
              ))}
            </g>

            <g className="st-tree-branches" aria-hidden="true">
              {layout.nodes.map((n) => {
                const parent = n.parentId ? layout.byId.get(n.parentId)! : { x: 0, y: 0 }
                const state = pathSet ? (pathSet.has(n.id) ? 'is-path' : 'is-dim') : ''
                return (
                  <path
                    key={n.id}
                    className={`st-branch st-b${n.depth} ${state}`}
                    d={branchPath(parent, n)}
                    pathLength={1}
                    style={{ ...delayStyle(n), '--branch-color': n.color } as CSSProperties}
                  />
                )
              })}
            </g>

            <g className="st-nodes">
              {layout.nodes.map((n) => {
                const isSelected = n.id === selectedId
                const isHover = n.id === hoveredId
                const cls = ['st-node']
                if (n.depth > 1 && n.children.length) cls.push('st-junction')
                if (pathSet && !pathSet.has(n.id)) cls.push('is-dim')
                if (matchIds?.has(n.id)) cls.push('is-match')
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
                    aria-pressed={isSelected}
                    style={{ transform: `translate(${f(n.x)}px, ${f(n.y)}px)`, ...delayStyle(n), ...leafStyle(n) }}
                    onMouseEnter={() => onHover(n.id)}
                    onMouseLeave={() => onHover(null)}
                    onFocus={() => onHover(n.id)}
                    onBlur={() => onHover(null)}
                    onClick={() => {
                      if (!suppressClick.current) onSelect(n.id)
                    }}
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

            <g className="st-root" aria-hidden="true">
              <circle className="st-root-halo" r={35} />
              <circle className="st-root-core" r={29} />
              <Sprout x={-13} y={-13} size={26} strokeWidth={1.55} />
            </g>
          </g>
        </svg>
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
        <circle className="st-domain" r={17} />
        <circle className="st-domain-inner" r={5.5} />
      </g>
    )
  }
  if (n.children.length) {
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
          <g>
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
        <g>
          <path className="st-leaf" d={leafPath(L)} />
          <path className="st-vein" d={`M 0 ${-L * 0.1} L 0 ${-L * 0.86}`} />
        </g>
        {n.level >= 4 && <circle className="st-fruit" cy={-4.5} r={3.1} />}
        <circle className="st-stem" r={2.3} fill={n.color} />
      </g>
    </g>
  )
}
