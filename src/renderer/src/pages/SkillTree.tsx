// 技能树：把每天做过的事长成一棵树（桌面端与网页演示共用同一套 3D + 2D 实现）
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BookOpen, History, LoaderCircle, Plus, Box, MousePointer2, Network, Rotate3d, Search, X } from 'lucide-react'
import type { WebTree } from '../../../shared/skills/hierarchy'
import { api, isDemo } from '../api'
import { derive } from '../mock/skills.web'
import { history, type Scenario } from '../mock/practiceHistory'
import { useApp } from '../App'
import TreeCanvas from './skillTree/TreeCanvas'
import { indexTree, project, viewOf, type Item } from './skillTree/web/projection'
import { branchOf } from './skillTree/web/branches'
import Tree3D from './skillTree/web/Tree3D'
import SkillPanel, { AddPractice, Rules } from './skillTree/web/SkillPanel'
import '../skill-tree.css'
import './skillTree/web/grove.css'

const noChanges = new Set<string>()
let prefer3D = true

function fail(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}

export default function SkillTree() {
  const { toast } = useApp()
  const [saved, setTree] = useState<WebTree>()
  const [scenario, setScenario] = useState<Scenario | null>(null)
  const [day, setDay] = useState(200)
  const [adding, setAdding] = useState(false)
  const [potId, setPotId] = useState<string | null>(null)
  const preview = useMemo(() => scenario && history(scenario, day), [scenario, day])
  // 「成长推演」是独立的模拟预览，只在本地按规则推演，不读写真实数据
  const tree = useMemo(() => preview ? derive(preview, true) : saved, [preview, saved])
  const [failed, setFailed] = useState(false)
  const [three, setThree] = useState(prefer3D)
  const [unavailable, setUnavailable] = useState(false)
  const [rules, setRules] = useState(false)
  const [selected, setSelected] = useState<string | null>(null)
  const [hover, setHover] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [center, setCenter] = useState<{ id: string; token: number } | null>(null)
  /** 桌面端：还有多少篇旧日报在后台补种；以及上一次培育失败的原因 */
  const [pending, setPending] = useState(0)
  const [lastError, setLastError] = useState<string | null>(null)
  const token = useRef(0)
  const search = useRef<HTMLInputElement>(null)
  const stage = useRef<HTMLElement>(null)
  const fallback = useCallback(() => {
    setThree(false)
    setUnavailable(true)
  }, [])

  const load = useCallback(async () => {
    setFailed(false)
    try {
      const t = await api.getSkillTree()
      setPending(t.pendingReports ?? 0)
      if (t.pendingReports) setLastError(null)
      setTree(t)
    } catch (error) {
      setFailed(true)
      toast('读取技能树失败：' + fail(error), 'err')
    }
  }, [toast])
  useEffect(() => {
    void load()
    return api.onSkillsGrown((e) => {
      if (e.error) setLastError(e.error)
      if (typeof e.pending === 'number') setPending(e.pending)
      void load()
    })
  }, [load])

  // 还有日报在排队时定时来看一眼：慢模型一批要一两分钟，事件万一丢了也能自己恢复
  useEffect(() => {
    if (preview || pending <= 0) return
    const id = window.setInterval(() => void load(), 15000)
    return () => window.clearInterval(id)
  }, [preview, pending, load])

  const index = useMemo(() => tree && indexTree(tree, potId), [tree, potId])
  // 正在看的盆栽被移回主树（或已不在盆栽列表）时，自动回到主树。
  const potActive = !!potId && !!index?.pottedSet.has(potId)
  useEffect(() => {
    if (index && potId && !index.pottedSet.has(potId)) setPotId(null)
  }, [index, potId])
  const item = selected ? index?.byId.get(selected) : undefined
  const active = item?.id ?? null
  const view = useMemo(() => index && viewOf(index, active), [index, active])
  const layout = useMemo(() => tree && index && view && project(tree, index, view), [tree, index, view])
  const q = query.trim().toLowerCase()
  const hits = useMemo(() => !q || !index ? [] : [...index.byId.values()].filter(({ node }) => node.depth &&
    [node.name, ...(node.aliases ?? [])].some((s) => s.toLowerCase().includes(q)))
  , [q, index])
  const matches = useMemo(() => q ? new Set(hits.map((n) => n.id)) : null, [q, hits])
  const isLeaf = item?.node.depth === 3 || (item && !item.visible)

  // 窄屏时详情在画布下方。进入具体练习后把验收标准滚入视野，返回时回到树上。
  useEffect(() => {
    if (!stage.current || !matchMedia('(max-width: 1100px)').matches) return
    const target = isLeaf ? stage.current.parentElement?.nextElementSibling : stage.current
    if (isLeaf || stage.current.getBoundingClientRect().top < 0) target?.scrollIntoView({ block: 'start' })
  }, [active, isLeaf])

  function pick(id: string | null, locate = false) {
    setSelected(id)
    setQuery('')
    setHover(null)
    setCenter(locate && id ? { id, token: ++token.current } : null)
  }

  // 搜索命中可能在盆栽里：先切到对应的视图再选中。
  function pickHit(hit: Item) {
    setPotId(hit.node.depth > 0 && index?.pottedSet.has(hit.node.domainId) ? hit.node.domainId : null)
    pick(hit.id, true)
  }

  function simulate(mode: Scenario | null, n: number) {
    setScenario(mode)
    setDay(n)
    pick(null)
  }

  function switchMode(next: boolean) {
    prefer3D = next
    setThree(next)
    setHover(null)
    setCenter(null)
  }

  const toolbar = <div className="st-search" onBlur={(e) => {
    if (!e.currentTarget.contains(e.relatedTarget)) setQuery('')
  }}>
    <div className="st-search-box">
      <Search size={15} />
      <input ref={search} aria-label="搜索技能" placeholder="搜索技能或工具" value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return
          if (e.key === 'Escape') setQuery('')
          if (e.key === 'Enter' && hits[0]) pickHit(hits[0])
        }} />
      {query && <button className="st-search-clear" onClick={() => { setQuery(''); search.current?.focus() }} aria-label="清除搜索"><X size={13} /></button>}
    </div>
    {matches && <div className="st-search-pop">
      {!hits.length && <p className="st-search-empty">没找到相关的练习记录</p>}
      {hits.map((hit) => <button key={hit.id} className="st-search-item" onClick={() => pickHit(hit)}>
        <span className="st-search-item-name">{hit.node.name}</span>
        <span className="st-search-item-path">{hit.node.depth > 1 ? index!.byId.get(hit.parentId!)!.node.name : '领域'} · {hit.node.xp} 天{hit.visible ? '' : hit.node.state === 'pending' ? ' · 待成枝' : ' · 已隐去'}</span>
      </button>)}
    </div>}
  </div>

  const empty = !!saved && !preview && saved.nodes.filter((n) => n.depth && n.state !== 'pending' && n.state !== 'withered').length === 0

  return <div className="st-page ws-skills">
    <header className="page-head">
      <div>
        <h2 className="serif">技能树</h2>
        <p className="page-sub">沿树干从下往上看，越高的分枝出现得越晚。点选领域，逐层查看方向和技能。</p>
      </div>
      <div className="ws-tools">
        {!preview && <button className="ws-rules" onClick={() => setAdding(true)}><Plus size={15} />补记练习</button>}
        <button className="ws-rules" aria-pressed={!!preview} onClick={() => simulate(scenario ? null : 'switch', 200)}>
          <History size={15} />{scenario ? '退出推演' : '成长推演'}
        </button>
        <button className="ws-rules" onClick={() => setRules(true)}><BookOpen size={15} />成长规则</button>
        <div className="ws-switch" role="group" aria-label="技能树视图">
          <button aria-pressed={three} disabled={unavailable} onClick={() => switchMode(true)}><Box size={16} />3D 树景</button>
          <button aria-pressed={!three} onClick={() => switchMode(false)}><Network size={16} />2D 图谱</button>
        </div>
      </div>
    </header>
    {scenario && <div className="ws-simulation">
      <select aria-label="推演情景" value={scenario} onChange={(e) => simulate(e.target.value as Scenario, e.target.value === 'switch' ? 200 : e.target.value === 'season' ? 33 : 365)}>
        <option value="switch">转向嵌入式</option>
        <option value="specialize">持续深耕</option>
        <option value="season">枯萎与重生</option>
      </select>
      <span>模拟数据，不影响原树</span>
      {(scenario === 'switch' ? [[20, '20 天 · 交互'], [200, '200 天 · 转向后'], [201, '201 天 · 重拾']] :
        scenario === 'season' ? [[3, '3 天 · 成枝'], [33, '33 天 · 黄叶'], [93, '93 天 · 隐去'], [94, '94 天 · 重生']] :
        [[12, '12 天'], [90, '90 天'], [365, '365 天']]).map(([n, label]) =>
        <button key={n} aria-pressed={day === n} onClick={() => simulate(scenario, Number(n))}>{label}</button>)}
    </div>}
    {!preview && pending > 0 && <div className="st-pending" role="status">
      <LoaderCircle className="spin" size={14} /> 还有 {pending} 篇旧日报在补种，树会接着长
    </div>}
    {!preview && lastError && <div className="st-pending" role="status">上次培育遇到问题：{lastError}</div>}
    {unavailable && <div className="st-pending" role="status">当前环境无法显示 WebGL 画面，已切换到 2D 图谱。</div>}
    {failed && !tree ? <div className="empty-state">
      <h3>暂时读取不到练习记录</h3>
      <button className="btn" onClick={() => void load()}>重试</button>
    </div> : empty && pending > 0 ? <div className="empty-state" role="status" aria-live="polite">
      <LoaderCircle className="spin" size={28} />
      <h3>正在种第一棵树</h3>
      <p>还有 {pending} 篇日报等着长到树上。慢一些的模型一批要一两分钟，可以先去忙别的，长出来会提示你。</p>
    </div> : empty && lastError ? <div className="empty-state">
      <h3>这次没能长出来</h3>
      <p>原因：{lastError}。点一下重试，或者稍后再进这一页，会自动接着种。</p>
      <button className="btn btn-primary" onClick={() => void load()}>重试</button>
    </div> : !layout || !tree || !index || !view ? <div className="loading">正在整理练习记录…</div> :
      <div className="st-layout">
        <div className="st-stage-col">
        {index.pottedRoots.length > 0 && <div className="ws-grove-bar" role="group" aria-label="盆栽架">
          <button className="ws-grove-main" aria-pressed={!potActive} onClick={() => { setPotId(null); pick(null) }}>
            主树<small>{index.mainRoots.length}</small>
          </button>
          <span className="ws-grove-label">盆栽</span>
          {index.pottedRoots.map((r) => {
            const { icon: Icon, color } = branchOf(r.id)
            return <button key={r.id} className="ws-grove-chip" aria-pressed={potId === r.id}
              onClick={() => { setPotId(r.id); pick(null) }}>
              <i style={{ background: color }} /><Icon size={13} />{r.node.name}<small>{r.node.xp} 天</small>
            </button>
          })}
        </div>}
        <section ref={stage} className={'st-stage' + (three ? ' ws-landscape' : '')} aria-label="技能树画布">
          {three ? <Tree3D view={view} index={index} selected={active} hover={hover} onHover={setHover}
            matches={matches} toolbar={toolbar} onSelect={pick} onUnavailable={fallback} /> :
            <TreeCanvas layout={layout} selectedId={active} hoveredId={hover} onHover={setHover}
              onSelect={pick} onClear={() => pick(null)} matchIds={matches} toolbar={toolbar}
              centerReq={center} sproutIds={noChanges} flashIds={noChanges} />}
          <div className="st-foot">
            <span>{three ? <Rotate3d size={15} /> : <MousePointer2 size={14} />}{three ? '拖动旋转' : '拖动平移'} · 滚轮缩放</span>
            <span>{index.bonsai ? '盆栽视图 · 点选方向查看技能'
              : three ? (['Ⅰ 领域 · 点选查看方向', 'Ⅱ 方向 · 点选查看技能', 'Ⅲ 技能 · 点选查看证据'][view.parent.node.depth]) : '叶片越大，练习天数越多'}</span>
          </div>
        </section>
        </div>
        <SkillPanel key={active ?? 'all'} tree={tree} layout={index} preview={preview} selected={active} potId={potId}
          onSelect={(id) => pick(id, true)} onHover={setHover} onChange={(t) => { setTree(t); setHover(null) }}
          onOpenPot={(id) => { setPotId(id); pick(null) }} />
      </div>}
    {adding && index && <AddPractice index={index} onClose={() => setAdding(false)} onSave={(t, id) => {
      setTree(t)
      setAdding(false)
      pick(id)
      if (t.nodes.find((n) => n.id === id)?.state === 'pending') toast('已保存练习，达到上级门槛后会自动长出')
    }} />}
    {rules && <Rules preview={!!preview} onClose={() => setRules(false)} onReset={(t) => { setTree(t); pick(null); setRules(false) }}
      onReorganize={isDemo ? undefined : (t) => { setTree(t); pick(null); setRules(false) }} />}
  </div>
}
