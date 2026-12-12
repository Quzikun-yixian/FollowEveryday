import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, ArrowUpRight, ChevronRight, Clock3, Flower2, LoaderCircle, Pencil, Route, Scissors, Sparkles, Target, X } from 'lucide-react'
import { SKILL_LEVELS, type SkillEvidence, type Report } from '../../../../../shared/types'
import { api, isDemo } from '../../../api'
import type { WebTree } from '../../../../../shared/skills/hierarchy'
import { fmtDate } from '../../../util'
import { MIN_DAYS, SPARSE_DAYS, SPARSE_SKILLS, WITHER_DAYS } from '../../../mock/skillHierarchy'
import { ACTIVE_DAYS, CYCLE, domainKey, specialties } from '../../../mock/skillDiscovery'
import { useApp } from '../../../App'
import MarkdownView from '../../../components/MarkdownView'
import { abilityById } from '../../../mock/skillCatalog'
import { type Item as LayoutNode, type Index } from './projection'
import { branchOf } from './branches'

interface Props {
  tree: WebTree
  layout: Index
  preview: Report[] | null
  selected: string | null
  /** 正在查看的盆栽领域；null 表示主树 */
  potId: string | null
  onSelect: (id: string | null) => void
  onHover: (id: string | null) => void
  onChange: (tree: WebTree) => void
  /** 切换到某个盆栽（null 回到主树） */
  onOpenPot: (id: string | null) => void
}

// 把一级领域在主树与盆栽之间移栽；成功后切到对应视图。
function usePotAction(props: Props) {
  const { toast } = useApp()
  const [busy, setBusy] = useState(false)
  async function move(id: string, potted: boolean) {
    const name = props.layout.byId.get(id)?.node.name ?? ''
    setBusy(true)
    try {
      props.onChange(await api.updateSkill(id, { potted }))
      props.onOpenPot(potted ? id : null)
      toast(potted ? `已将「${name}」移栽到盆栽` : `已将「${name}」移回主树`)
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'err')
    } finally { setBusy(false) }
  }
  return { busy, move }
}

function Modal({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return <dialog className="ws-dialog" ref={ref} aria-label={title} onCancel={onClose}
    onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
    <article>
      <header><h3 className="serif">{title}</h3><button className="icon-btn" aria-label="关闭" onClick={onClose}><X size={17} /></button></header>
      {children}
    </article>
  </dialog>
}

export function AddPractice({ index, onClose, onSave }: {
  index: Index; onClose: () => void; onSave: (tree: WebTree, id: string) => void
}) {
  const { toast } = useApp()
  const [field, setField] = useState('')
  const [direction, setDirection] = useState('')
  const [skill, setSkill] = useState('')
  const [text, setText] = useState('')
  const [date, setDate] = useState(fmtDate(new Date()))
  const [busy, setBusy] = useState(false)
  const fields = [...index.byId.values()].filter((n) => n.node.depth === 1)
  const root = fields.find((r) => r.node.name === field.trim())
  const options = [...index.byId.values()].filter((n) => n.parentId === root?.id)
  const group = options.find((n) => n.node.name === direction.trim())
  return <Modal title="补记练习" onClose={onClose}>
    <p>按领域、方向、技能补记，分别需要 {MIN_DAYS.slice(1).join('、')} 个练习日。
      {isDemo ? '未成枝的证据会留在本次演示会话里。' : '记录和未成枝的证据都会保存在本机。'}</p>
    <form className="ws-edit" onSubmit={async (e) => {
      e.preventDefault()
      if (busy) return
      setBusy(true)
      try {
        const result = await api.recordPractice({ field: field.trim(), direction: direction.trim(), name: skill.trim(), text: text.trim(), date })
        onSave(result.tree, result.id)
      } catch (error) {
        toast(error instanceof Error ? error.message : String(error), 'err')
      } finally { setBusy(false) }
    }}>
      <label>练习日期<input type="date" value={date} onChange={(e) => setDate(e.target.value)} max={fmtDate(new Date())} required /></label>
      <label>领域<input placeholder="如 机械结构设计" list="ws-fields" value={field} maxLength={16} onChange={(e) => setField(e.target.value)} required /></label>
      <datalist id="ws-fields">{fields.map((n) => <option key={n.id}>{n.node.name}</option>)}</datalist>
      <label>方向<input placeholder="如 公差" list="ws-directions" value={direction} maxLength={16} onChange={(e) => setDirection(e.target.value)} required /></label>
      <datalist id="ws-directions">{options.map((r) => <option key={r.id}>{r.node.name}</option>)}</datalist>
      <label>具体技能<input placeholder="如 尺寸链计算" list="ws-abilities" value={skill} maxLength={18} onChange={(e) => setSkill(e.target.value)} required /></label>
      <datalist id="ws-abilities">{[...index.byId.values()].filter((n) => n.parentId === group?.id).map((n) => <option key={n.id}>{n.node.name}</option>)}</datalist>
      <label>实践证据<input placeholder="做了什么，如何检验结果？" value={text} maxLength={160} onChange={(e) => setText(e.target.value)} required /></label>
      <button className="btn btn-primary" disabled={busy || !field.trim() || !direction.trim() || !skill.trim() || !text.trim() || field.trim() === skill.trim()}>
        {busy && <LoaderCircle className="spin" size={14} />}{busy ? '正在记录…' : '确认并记录'}
      </button>
    </form>
  </Modal>
}

export function Rules({ onClose, onReset, onReorganize, preview }: {
  preview: boolean; onClose: () => void; onReset: Props['onChange']; onReorganize?: (tree: WebTree) => void
}) {
  const { toast } = useApp()
  const [busy, setBusy] = useState<'regrow' | 'reorg' | null>(null)
  const working = !!busy
  async function run(kind: 'regrow' | 'reorg', question: string, done: string, apply: (tree: WebTree) => void) {
    if (working || !window.confirm(question)) return
    setBusy(kind)
    try {
      apply(await (kind === 'regrow' ? api.regrowSkillTree() : api.reorganizeSkillTree()))
      toast(done)
    } catch (error) {
      toast(error instanceof Error ? error.message : String(error), 'err')
    } finally { setBusy(null) }
  }
  return <Modal title="成长规则" onClose={onClose}>
    <h4>一根主干，三级分枝</h4>
    <p>主干代表全部积累。领域需要 {MIN_DAYS[1]} 个不同练习日，方向需要 {MIN_DAYS[2]} 天，技能有 {MIN_DAYS[3]} 天具体实践即可。上级成枝后才展示下级，等待期间保留所有证据。一级分枝按达到门槛的时间从下向上排列。</p>
    <p>例如「机械结构设计 → 公差 → 尺寸链计算」。树上绘制领域和方向，选中方向再看技能标签。所有已经长出的领域都同时展示在同一棵树上，分枝数量不设上限。任何一个一级领域都可以「剪下移入盆栽」，单独养成一小盆盆景，随时再移回主树。离线识别有遗漏时，可以「补记练习」。</p>
    <h4>怎样记录成长？</h4>
    <p>同一项能力每天最多记一次，重复生成、换模板和周报不叠加。只练过一天的列为初次尝试，跨天再练才计入持续练习。领域和全树的天数分别按日期去重。</p>
    <div className="ws-levels">{SKILL_LEVELS.map((l) => <span key={l.level}>{l.name}<b>{l.min} 天</b></span>)}</div>
    <p>阶段反映有记录的练习天数。能否独立完成，还需要结合每项技能的验收标准和实际作品判断。推荐路线仅供安排练习。</p>
    <h4>长期专精和转向</h4>
    <p>距上次练习满 {ACTIVE_DAYS} 天会黄叶。满 {WITHER_DAYS} 天且积累不足 {SPARSE_DAYS} 天、少于 {SPARSE_SKILLS} 项技能的领域或方向会枯萎，移到「已隐去」。再次练习时恢复原枝。网页以今天为准，推演按模拟日期计算。</p>
    <p>达到「参天」后，每 {CYCLE} 个练习日记录一轮，轮数不限。</p>
    <p>同一技能下有两种以上方法各练至少 3 天时，详情会列出专精方向。可在补记证据中写「专项：人声降噪，完成……」。不同方向不重复增加技能天数。</p>
    {!preview && <><h4>整理与恢复</h4>
    <p>可为分枝改名，也可调整具体技能的领域、方向或修剪技能。
      {isDemo ? '网页/演示模式的调整只在本次打开期间有效。' : '改名、调整归属、补记练习和修剪都会保存在本机。'}</p>
    <button className="btn sm" disabled={working} onClick={() => void run('regrow',
      '恢复所有修剪的技能，并重置手动改名和分组？日报不会被删除。', '已重新培育', onReset)}>
      {busy === 'regrow' ? <LoaderCircle className="spin" size={13} /> : null}
      {busy === 'regrow' ? '正在重新培育…' : '重新培育'}
    </button>
    {!isDemo && onReorganize && <button className="btn sm" disabled={working}
      onClick={() => void run('reorg', '让 AI 重新梳理这棵树？它会调整枝条的归属，不会丢掉任何技能。', 'AI 已重新梳理这棵树', onReorganize)}>
      {busy === 'reorg' ? <LoaderCircle className="spin" size={13} /> : <Sparkles size={13} />}
      {busy === 'reorg' ? 'AI 正在梳理…' : 'AI 梳理'}
    </button>}</>}
  </Modal>
}

function Overview(props: Props) {
  const { layout, tree, onSelect, onHover } = props
  const pot = layout.bonsai ? layout.roots[0] : undefined
  const { busy, move } = usePotAction(props)
  const roots = layout.roots
  const maxDays = Math.max(1, ...roots.map((r) => r.recent))
  const hasHistory = roots.some((r) => r.recent < r.node.xp)
  const skills = layout.nodes.filter((n) => n.node.depth === 3)
  const repeated = skills.filter((n) => n.node.xp >= 2).length
  const recent = tree.log.slice(0, 3)
  // 最近练习里的条目可能属于盆栽领域：先切到对应视图再选中。
  const open = (id: string | null) => {
    const hit = id ? layout.byId.get(id) : undefined
    if (hit?.node.depth) props.onOpenPot(layout.pottedSet.has(hit.node.domainId) ? hit.node.domainId : null)
    onSelect(id)
  }
  return <>
    <header className="st-overview">
      <h3 className="serif">{pot ? '盆栽概览' : '成长概览'}</h3>
      <dl className="st-stats">
        <div><dt>练习天数</dt><dd>{pot ? pot.node.xp : tree.log.length}</dd></div>
        <div><dt>持续练习</dt><dd>{repeated}<small> 项</small></dd></div>
        <div><dt>初次尝试</dt><dd>{skills.length - repeated}<small> 项</small></dd></div>
      </dl>
    </header>
    <div className="st-side-body">
      <section className="st-sec">
        {pot ? <>
          <h4 className="st-sec-title">盆栽 · {pot.node.name}<span>{pot.children.length} 个方向</span></h4>
          <p className="ws-criterion">累计 {pot.node.xp} 天 · {pot.node.skillCount} 项技能 · 最近一次 {pot.last}</p>
          <div className="ws-root-list">
            {pot.children.map((dirId) => {
              const dir = layout.byId.get(dirId)!
              const { color } = branchOf(pot.id)
              return <button className={'ws-ability' + (dir.quiet ? ' quiet' : '')} key={dir.id}
                onClick={() => onSelect(dir.id)} onMouseEnter={() => onHover(dir.id)} onMouseLeave={() => onHover(null)}>
                <span className="ws-row-name" style={{ color: dir.quiet ? '#836339' : undefined }}>{dir.node.name}
                  <small>{(dir.quiet ? '黄叶 · ' : '') + dir.node.xp + ' 天'}</small>
                </span>
                <span className="ws-preview">{dir.children.map((sid) => layout.byId.get(sid)!.node.name).join(' · ')}</span>
                <span className="st-bar"><i style={{ background: color, width: Math.min(100, dir.recent / Math.max(1, pot.recent) * 100) + '%' }} /></span>
              </button>
            })}
          </div>
          <div className="st-actions">
            <button className="btn sm" onClick={() => onSelect(pot.id)}>领域详情</button>
            <button className="ws-pot-btn" disabled={busy || !!props.preview} onClick={() => void move(pot.id, false)}>
              <Flower2 size={13} />移回主树
            </button>
          </div>
        </> : <>
        <h4 className="st-sec-title">能力领域<span>{roots.length}</span>
          {hasHistory && <small className="ws-period">近 {ACTIVE_DAYS} 天 · 累计</small>}
        </h4>
        {!roots.length && <p className="ws-criterion">领域积累满 {MIN_DAYS[1]} 天就会成枝。</p>}
        <div className="ws-root-list">
        {roots.map((root) => {
          const { icon: Icon, color } = branchOf(root.id)
          return <button className={'ws-domain' + (root.quiet ? ' quiet' : '')} key={root.id} title={root.children.length + ' 个方向，最近一次 ' + root.last} onClick={() => onSelect(root.id)}
            onMouseEnter={() => onHover(root.id)} onMouseLeave={() => onHover(null)}>
            <i style={{ background: 'color-mix(in srgb, ' + color + ' 10%, white)', color }}><Icon size={17} /></i>
            <span>
              <span className="ws-row-name">{root.node.name}<small>
                {!hasHistory ? root.children.length + ' 个方向' : root.quiet ? '黄叶' : root.recent + ' 天'} · {root.node.xp} 天
              </small></span>
              <span className="st-bar"><i style={{ background: color, width: root.recent / maxDays * 100 + '%' }} /></span>
            </span>
            <ChevronRight size={14} />
          </button>
        })}
        </div>
        </>}
      </section>
      {!pot && layout.pottedRoots.length > 0 && <section className="st-sec">
        <h4 className="st-sec-title"><Flower2 size={14} />我的盆栽<span>{layout.pottedRoots.length}</span></h4>
        <div className="ws-root-list">
          {layout.pottedRoots.map((root) => {
            const { icon: Icon, color } = branchOf(root.id)
            return <button className={'ws-domain ws-pot-item' + (root.quiet ? ' quiet' : '')} key={root.id}
              onClick={() => props.onOpenPot(root.id)} onMouseEnter={() => onHover(root.id)} onMouseLeave={() => onHover(null)}>
              <i style={{ background: 'color-mix(in srgb, ' + color + ' 10%, white)', color }}><Icon size={17} /></i>
              <span><span className="ws-row-name">{root.node.name}<small>{root.children.length} 个方向 · {root.node.xp} 天</small></span></span>
              <ChevronRight size={14} />
            </button>
          })}
        </div>
      </section>}
      {(['pending', 'withered'] as const).map((state) => {
        const rows = layout.offTree.filter((n) => n.node.state === state)
        return !!rows.length && <details className="ws-off" key={state}>
          <summary>{state === 'pending' ? '待成枝' : '已隐去'} · {rows.length}</summary>
          {rows.map((n) => <button key={n.id} onClick={() => onSelect(n.id)}>
            {n.node.name}<small>{n.node.xp} 天</small>
          </button>)}
        </details>
      })}
      <section className="st-sec">
        <h4 className="st-sec-title"><Clock3 size={14} />最近练习</h4>
        {recent.map((entry) => <div className="ws-recent" key={entry.id}>
          <time className="st-log-date" dateTime={entry.date}>{entry.date.slice(5)}</time>
          <div>{[...entry.grown, ...entry.sprouted].map((id) =>
            <button key={id} onClick={() => open(id)}>{layout.byId.get(id)?.node.name}</button>)}</div>
        </div>)}
      </section>
    </div>
  </>
}

function Edit({ node, layout, onChange, onSelect, ...potProps }: Props & { node: LayoutNode }) {
  const { toast } = useApp()
  const { busy: potBusy, move } = usePotAction({ ...potProps, layout, onChange, onSelect })
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(node.node.name)
  const previous = node.node.depth === 3 ? node.node.domainId : null
  const [parent, setParent] = useState(previous)
  const [custom, setCustom] = useState('')
  const previousDirection = previous ? layout.byId.get(node.parentId!)!.node.name : ''
  const [direction, setDirection] = useState(previousDirection)
  const domain = parent === 'custom' ? domainKey(custom.trim()) : parent
  const options = [...layout.byId.values()].filter((n) => n.node.depth === 2 && n.parentId === domain)
  const [busy, setBusy] = useState(false)
  async function save() {
    setBusy(true)
    try {
      const destination = domain && (domain !== previous || direction !== previousDirection)
        ? { domain, fieldName: parent === 'custom' ? custom.trim() : undefined, direction } : undefined
      const t = await api.updateSkill(node.id, { name, destination })
      onChange(t)
      setEditing(false)
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'err')
    } finally { setBusy(false) }
  }
  return <div className="st-actions">
    {editing ? <form className="ws-edit" onSubmit={(e) => { e.preventDefault(); void save() }}>
      <input aria-label="新名称" value={name} maxLength={18} onChange={(e) => setName(e.target.value)} autoFocus />
      {parent && <select value={parent} aria-label="所属领域" onChange={(e) => {
        const nextParent = e.target.value
        setParent(nextParent)
        if (nextParent === 'custom') {
          setDirection('')
        } else {
          const nextDirs = [...layout.byId.values()].filter((n) => n.node.depth === 2 && n.parentId === nextParent)
          if (!nextDirs.some((n) => n.node.name === direction)) setDirection(nextDirs[0]?.node.name ?? '')
        }
      }}>
        {[...layout.byId.values()].filter((n) => n.node.depth === 1).map((r) => <option key={r.id} value={r.id}>{r.node.name}</option>)}
        <option value="custom">新增领域…</option>
      </select>}
      {parent === 'custom' && <input aria-label="新领域名称" value={custom} maxLength={16} onChange={(e) => setCustom(e.target.value)} placeholder="新领域名称" required />}
      {parent && <label>所属方向
        <input list="ws-move-options" maxLength={18} placeholder="选择或输入方向" value={direction}
          onChange={(e) => setDirection(e.target.value)} required />
        <datalist id="ws-move-options">{options.map((n) => <option key={n.id} value={n.node.name} />)}</datalist>
      </label>}
      <button className="btn sm btn-primary" disabled={busy || !name.trim() || (!!parent && !direction.trim()) || (parent === 'custom' && !custom.trim())}>保存</button>
      <button className="btn sm" type="button" onClick={() => { setEditing(false); setParent(previous); setDirection(previousDirection); setName(node.node.name) }}>取消</button>
    </form> : <>
      <button className="btn sm" onClick={() => setEditing(true)}><Pencil size={13} />{parent ? '改名或调整归属' : '改名'}</button>
      {node.node.depth === 1 && !busy && <button className="ws-pot-btn" disabled={potBusy}
        onClick={() => void move(node.id, !layout.pottedSet.has(node.id))}>
        {layout.pottedSet.has(node.id) ? <><Flower2 size={13} />移回主树</> : <><Scissors size={13} />剪下移入盆栽</>}
      </button>}
      {parent && <button className="btn sm danger" onClick={async () => {
        if (!window.confirm('隐藏「' + node.node.name + '」？可在成长规则中重新培育。')) return
        const tree = await api.updateSkill(node.id, { archived: true })
        onChange(tree)
        onSelect(tree.nodes.some((n) => n.id === parent) ? parent : null)
      }}><Scissors size={13} />修剪</button>}
    </>}
  </div>
}

function Practice({ node, layout, onSelect, preview }: Props & { node: LayoutNode }) {
  const { appState } = useApp()
  const [limit, setLimit] = useState(5)
  const [source, setSource] = useState<SkillEvidence>()
  const report = source && (preview || appState?.reports)?.find((r) => r.id === source.reportId)
  const ability = abilityById.get(node.id)
  const next = ability?.next && layout.byId.get(ability.next)
  const days = node.node.xp
  const nextLevel = SKILL_LEVELS.find((s) => days < s.min)
  const [method, setMethod] = useState('')
  const parts = useMemo(() => specialties(node.node.evidence), [node])
  const evidence = parts.get(method)?.records ?? node.node.evidence
  return <>
    <p className="ws-criterion">{node.node.note}</p>
    <div className="ws-progress">
      <b>{days === 1 ? '初次尝试' : '持续练习'} · {days} 天</b>
      <div className="ws-steps">{SKILL_LEVELS.map((s) => <span key={s.level}
        className={days >= s.min ? 'reached' : ''} title={s.min + ' 天'}>{s.name}</span>)}</div>
      {nextLevel ? <small>再练 {nextLevel.min - days} 天进入「{nextLevel.name}」阶段</small> : <div className="ws-cycles">
        <span>已完成 {Math.floor(days / CYCLE)} 轮 · 下一目标 {days - days % CYCLE + CYCLE} 天</span>
        <progress value={days % CYCLE} max={CYCLE} aria-label="本轮练习天数" />
      </div>}
    </div>
    {parts.size > 0 && <div className="ws-methods">
      <h4 className="st-sec-title">专精方向</h4>
      {[...parts].map(([name, part]) => <button key={name} aria-pressed={name === method}
        onClick={() => { setMethod(name === method ? '' : name); setLimit(5) }}>
        {name} · {part.days.size} 天
      </button>)}
    </div>}
    <div className="ws-challenge">
      <h4 className="st-sec-title"><Target size={15} />下一步练习</h4>
      {ability?.challenge ?? '换一个新场景再做一次「' + node.node.name + '」，记录遇到的限制和改进前后的差别。'}
      {next && <button onClick={() => onSelect(next.id)}>接着练 · {next.node.name}<ChevronRight size={13} /></button>}
    </div>
    <section className="st-sec">
      <h4 className="st-sec-title">{method || '练习证据'}<span>{evidence.length} 条</span>
        {method && <button className="text-btn" onClick={() => setMethod('')}>全部证据</button>}
      </h4>
      {evidence.slice(-limit).reverse().map((e) => <button key={e.date + e.text} className="ws-evidence" onClick={() => setSource(e)}>
        <time dateTime={e.date}>{e.date}</time><ArrowUpRight size={13} /><span>{e.text}</span>
      </button>)}
      {evidence.length > limit && <button className="text-btn" onClick={() => setLimit(limit + 10)}>查看更早的记录</button>}
    </section>
    {source && <Modal title={source.date + (report ? ' · 日报证据' : ' · 手动补记')} onClose={() => setSource(undefined)}>
      <p className="st-note">成果摘录 · {source.text}</p>
      {report && <MarkdownView content={report.content} />}
    </Modal>}
  </>
}

// 选出领域内连续的最长建议路线。没有关系的技能、手动移入的技能单独列出。
function PracticeRoute({ skills, onSelect, onHover }: Pick<Props, 'onSelect' | 'onHover'> & { skills: LayoutNode[] }) {
  const byId = new Map(skills.map((s) => [s.id, s]))
  let route: LayoutNode[] = []
  for (const start of skills) {
    const path = [start]
    let id = abilityById.get(start.id)?.next
    while (id && byId.has(id) && !path.includes(byId.get(id)!)) {
      path.push(byId.get(id)!)
      id = abilityById.get(id)?.next
    }
    if (path.length > Math.max(1, route.length)) route = path
  }
  const others = skills.filter((s) => !route.includes(s))
  const row = (item: LayoutNode) => <button key={item.id} className={'ws-ability' + (item.quiet ? ' quiet' : '')} onClick={() => onSelect(item.id)}
    onMouseEnter={() => onHover(item.id)} onMouseLeave={() => onHover(null)}>
    <span className="ws-row-name">{item.node.name}<small>{(item.quiet ? '黄叶 · ' : '') + (item.node.xp > 1 ? item.node.xp + ' 天' : '初次尝试')}</small></span>
    <span className="ws-preview">{item.node.evidence.at(-1)?.text}</span>
  </button>
  return <>
    {route.length > 0 && <section className="st-sec">
      <h4 className="st-sec-title"><Route size={15} />建议练习路线</h4>
      <ol className="ws-route">{route.map((s) => <li key={s.id}>{row(s)}</li>)}</ol>
    </section>}
    {others.length > 0 && <section className="st-sec">
      <h4 className="st-sec-title">{route.length ? '相关练习' : '练习记录'}</h4>
      {others.map(row)}
    </section>}
  </>
}

export default function SkillPanel(props: Props) {
  const { layout, selected, onSelect, onHover } = props
  const node = selected && layout.byId.get(selected)
  if (!node) return <aside className="st-side" aria-label="成长概览"><Overview {...props} /></aside>
  const ancestors: LayoutNode[] = []
  let cursor = node
  while (cursor.node.depth > 1) {
    cursor = layout.byId.get(cursor.parentId!)!
    ancestors.unshift(cursor)
  }
  const children = [...layout.byId.values()].filter((s) => s.parentId === node.id)
  const shown = children.filter((n) => n.visible)
  const pending = [...ancestors, node].find((s) => s.node.xp < MIN_DAYS[s.node.depth])
  return <aside className="st-side st-side-body st-selected" aria-label="技能详情">
    <button className="st-back" onClick={() => onSelect(null)}><ArrowLeft size={14} />成长概览</button>
    {ancestors.map((a) => <button key={a.id} className="st-back" onClick={() => onSelect(a.id)}><ChevronRight size={13} />{a.node.name}</button>)}
    <h3 className="serif">{node.node.name}</h3>
    <div className="ws-activity">{['主干', '一级领域', '二级方向', '三级技能'][node.node.depth]} · {node.quiet || !node.visible
      ? '上次练习 ' + node.last : '近 ' + ACTIVE_DAYS + ' 天练习了 ' + node.recent + ' 天'}</div>
    {pending && <p className="st-note">「{pending.node.name}」再练 {MIN_DAYS[pending.node.depth] - pending.node.xp} 天即可成枝。</p>}
    {node.node.state === 'withered' && <p className="st-note">已从树上隐去。下次练习时会恢复。</p>}
    {node.node.depth === 3 ? <Practice {...props} node={node} /> : <>
      <p className="ws-criterion">{node.node.skillCount} 项技能 · 累计 {node.node.xp} 天</p>
      {node.node.depth === 2 && !!shown.length && <PracticeRoute skills={shown} onSelect={onSelect} onHover={onHover} />}
      {node.node.depth === 1 && !!shown.length && <section className="st-sec">
        <h4 className="st-sec-title">细分方向<span>{shown.length}</span></h4>
        {shown.map((n) => <button key={n.id} className="ws-ability" onClick={() => onSelect(n.id)}
          onMouseEnter={() => onHover(n.id)} onMouseLeave={() => onHover(null)}>
          <span className="ws-row-name">{n.node.name}<small>{n.node.xp} 天</small></span>
          <span className="ws-preview">{n.children.map((id) => layout.byId.get(id)!.node.name).join(' · ')}</span>
        </button>)}
      </section>}
      {children.filter((c) => !c.visible).map((c) => <button key={c.id} className="ws-ability" onClick={() => onSelect(c.id)}>
        <span className="ws-row-name">{c.node.name}<small>{c.node.state === 'pending' ? '待成枝' : '已隐去'}</small></span>
      </button>)}
    </>}
    {!props.preview && <Edit {...props} node={node} />}
  </aside>
}
