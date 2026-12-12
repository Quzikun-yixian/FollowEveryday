import { useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { ArrowLeft, Leaf, Maximize2, Minus, Plus, Sprout } from 'lucide-react'
import { createCanopy, type Marker } from './canopy'
import './studio/studio.css'
import { Dress } from './studio/Dress'
import { createWorld } from './studio/world'
import { lookKey, readLook } from './studio/styles'
import { branchOf } from './branches'
import type { Index, View } from './projection'

interface Props {
  view: View
  index: Index
  toolbar: ReactNode
  selected: string | null
  hover: string | null
  matches: Set<string> | null
  onSelect: (id: string | null) => void
  onHover: (id: string | null) => void
  onUnavailable: () => void
}

export default function Tree3D({ view, index, toolbar, selected, hover, matches, onSelect, onHover, onUnavailable }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const viewer = useRef<ReturnType<typeof createCanopy>>(null)
  const down = useRef<{ x: number; y: number } | null>(null)
  const [projection, setView] = useState<{ labels: Marker[]; zoom: number }>({ labels: [], zoom: 100 })
  const [look, setLook] = useState(readLook)
  const [expanded,setExpanded] = useState(false)
  const [hidden,hide] = useState(false)
  const before = useRef(false)
  const restoring = () => { setExpanded(false); hide(before.current) }
  useLayoutEffect(() => {
    if (!expanded) return
    const el = canvas.current!.parentElement!
    let idle = 0
    const wake = () => {
      window.clearTimeout(idle)
      el.classList.remove('resting')
      idle = window.setTimeout(() => el.classList.add('resting'), 2600)
    }
    wake()
    el.addEventListener('pointermove', wake)
    el.addEventListener('pointerdown', wake)
    const escape = (e:KeyboardEvent) => { if (e.key === 'Escape' && !document.fullscreenElement) restoring() }
    const change = () => { if (!document.fullscreenElement) restoring() }
    document.addEventListener('fullscreenchange',change)
    document.addEventListener('keydown',escape)
    return () => {
      window.clearTimeout(idle)
      el.classList.remove('resting')
      el.removeEventListener('pointermove',wake)
      el.removeEventListener('pointerdown',wake)
      document.removeEventListener('fullscreenchange',change)
      document.removeEventListener('keydown',escape)
    }
  },[expanded])
  function expand() {
    if (expanded) {
      if(document.fullscreenElement) void document.exitFullscreen()
      restoring()
    } else {
      before.current = hidden
      hide(true)
      onHover(null)
      setExpanded(true)
      void canvas.current?.parentElement?.requestFullscreen?.().catch(()=>{ /* In-window fallback */ })
    }
  }
  const labels = hidden ? [] : projection.labels.filter((p) => view.ids.includes(p.id))
  const zoom = projection.zoom
  const [reset, setReset] = useState(0)
  // 盆栽根层框住整盆；进入方向后再拉近到该方向。
  const focus = view.parent.node.depth && view.parent.id !== index.activePot ? view.parent.id : ''
  const viewKey = view.ids.join(',')
  const initialIndex = useRef(index)
  const hoverFrame = useRef(0)
  const dragging = useRef(false)
  const [hoveringCanvas, setHoveringCanvas] = useState(false)

  // 画布只挂载一次；之后的索引变化通过 setIndex 增量更新，不再重建 WebGL。
  useLayoutEffect(() => {
    const el = canvas.current!
    el.addEventListener('webglcontextlost', onUnavailable)
    try {
      viewer.current = createCanopy(el, initialIndex.current, (labels, zoom) => setView({ labels, zoom }),
        { create: createWorld, look })
      if (!viewer.current) onUnavailable()
    } catch (error) {
      console.warn('3D 视图初始化失败', error)
      onUnavailable()
    }
    return () => {
      el.removeEventListener('webglcontextlost', onUnavailable)
      viewer.current?.dispose()
      viewer.current = null
      cancelAnimationFrame(hoverFrame.current)
    }
  }, [onUnavailable])

  useLayoutEffect(() => {
    viewer.current?.setIndex(index)
  }, [index])

  useLayoutEffect(() => {
    viewer.current?.frameBranch(focus, view.ids)
  }, [focus, viewKey, reset])

  useLayoutEffect(() => {
    viewer.current?.highlight(hover ?? selected, matches)
  }, [index, hover, selected, matches])

  return <>
    <div className="st-toolbar">
      {toolbar}
      <div className="st-zoom" role="group" aria-label="视图控制">
        <button className="st-zoom-btn" aria-label="缩小" disabled={zoom <= 60} onClick={() => viewer.current?.zoom(.8)}><Minus size={16} /></button>
        <span className="st-zoom-value">{zoom}%</span>
        <button className="st-zoom-btn" aria-label="放大" disabled={zoom >= 400} onClick={() => viewer.current?.zoom(1.25)}><Plus size={16} /></button>
        <button className="st-zoom-btn st-zoom-reset" aria-label="复位视图" title="复位视图" onClick={() => setReset((v) => v + 1)}><Maximize2 size={15} /></button>
      </div>
    </div>
    <div className={'grove cinema' + (expanded ? ' panorama' : '') + (hidden ? ' clean' : '')} role="group" aria-label="三维技能树">
      <canvas ref={canvas} aria-label="拖动旋转技能树，滚轮缩放，也可以直接选择枝条标签" className={hoveringCanvas ? 'is-hovering' : undefined}
        onPointerDown={(e) => {
          down.current = e.isPrimary && e.button === 0 ? { x: e.clientX, y: e.clientY } : null
          dragging.current = e.buttons !== 0
        }}
        onPointerMove={(e) => {
          if (hidden) return
          const p = down.current
          if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 5) down.current = null
          if (e.buttons !== 0 || e.pointerType !== 'mouse') {
            // 拖动旋转或触屏期间不显示悬停反馈。
            dragging.current = e.buttons !== 0
            setHoveringCanvas(false)
            return
          }
          dragging.current = false
          if (hoverFrame.current) return
          const cx = e.clientX, cy = e.clientY
          hoverFrame.current = requestAnimationFrame(() => {
            hoverFrame.current = 0
            const box = canvas.current?.getBoundingClientRect()
            const marker = box && view.parent.node.depth < 2 && labels.find((pt) => Math.hypot(cx - box.left - pt.x, cy - box.top - pt.y) <= 12)
            const hit = marker ? marker.id : (viewer.current?.pick(cx, cy) ?? null)
            if (!dragging.current) {
              onHover(hit)
              setHoveringCanvas(!!hit)
            }
          })
        }}
        onPointerLeave={() => {
          cancelAnimationFrame(hoverFrame.current)
          hoverFrame.current = 0
          setHoveringCanvas(false)
          onHover(null)
        }}
        onPointerCancel={() => { down.current = null; dragging.current = false }}
        onPointerUp={(e) => {
          dragging.current = false
          if (!hidden && down.current && viewer.current) {
            // 投影标记可能落在前方的另一簇叶子上，优先选中标记所指的分枝。
            const box = e.currentTarget.getBoundingClientRect()
            const marker = view.parent.node.depth < 2 && labels.find((p) => Math.hypot(e.clientX - box.left - p.x, e.clientY - box.top - p.y) <= 12)
            if (marker) onSelect(marker.id)
            else onSelect(viewer.current.pick(e.clientX, e.clientY))
          }
          down.current = null
        }}
      />
      <svg className="grove-guides" aria-hidden="true">
        {labels.map((p) => {
          const color = branchOf(index.byId.get(p.id)!.node.domainId).color
          return <g key={p.id}>
            <line x1={p.x} y1={p.y} x2={p.left + p.width / 2} y2={p.top} stroke="white" strokeWidth="3" opacity=".8" />
            <line x1={p.x} y1={p.y} x2={p.left + p.width / 2} y2={p.top} stroke={color} />
            <circle cx={p.x} cy={p.y} r="6.5" fill={color} stroke="#fffef1" strokeWidth="2" />
            <circle cx={p.x} cy={p.y} r="2.4" fill="#fffef1" />
          </g>
        })}
      </svg>
      {labels.map((p) => {
        const node = index.byId.get(p.id)!
        const branch = branchOf(node.node.domainId)
        const Icon = node.node.depth === 1 ? branch.icon : node.node.xp > 1 ? Leaf : Sprout
        const hit = matches && (matches.has(node.id) || node.children.some((id) =>
          matches.has(id) || index.byId.get(id)!.children.some((child) => matches.has(child))))
        return <button key={p.id} data-skill-id={p.id} title={node.node.name}
          className={'grove-tag' + (labels.length > 6 ? ' dense' : '') + (hit ? ' is-found' : matches ? ' is-faded' : '') + (index.byId.get(p.id)?.quiet ? ' quiet' : '')}
          style={{ left: p.left, top: p.top, width: p.width, '--tint': branch.color } as CSSProperties}
          onMouseEnter={() => onHover(p.id)} onMouseLeave={() => onHover(null)}
          aria-pressed={selected === p.id} onClick={() => onSelect(p.id)}>
          <Icon size={16} strokeWidth={2} /><span>{node.node.name}</span>
        </button>
      })}
      <Dress look={look} onChange={(next) => {
        setLook(next)
        viewer.current?.setLook(next)
        try { localStorage.setItem(lookKey, JSON.stringify(next)) } catch { /* Session only */ }
      }} labels={!hidden} toggleLabels={() => { hide((v) => !v); onHover(null) }} expanded={expanded} expand={expand} />
      {focus && !hidden && <button className="grove-return"
        onClick={() => onSelect(view.parent.node.depth === 1 || (index.bonsai && view.parent.parentId === index.activePot)
          ? null : view.parent.parentId)}>
        <ArrowLeft size={14} />{view.parent.node.depth === 1 ? '全部领域'
          : index.bonsai && view.parent.parentId === index.activePot ? index.byId.get(index.activePot!)!.node.name
          : index.byId.get(view.parent.parentId!)!.node.name}
      </button>}
    </div>
  </>
}
