// 技能树培育（桌面端 v2）：与网页版共享同一套 4 层（主干 → 领域 → 方向 → 技能）+ 门槛 + 黄叶/枯萎引擎
// 持久化模型：skills.json (version: 2) 只存叶子实践记录与用户编辑叠层；读取时用共享 hierarchy() 实时派生完整树。
import { promises as fs } from 'fs'
import * as path from 'path'
import { ipcMain, type WebContents } from 'electron'
import type { GrowthEntry, Report, SkillEvidence, SkillGrowthEvent } from '../shared/types'
import { domainIds } from '../shared/skills/catalog'
import { discover, domainName, namedSkill, normalizeKey } from '../shared/skills/discovery'
import {
  directionKey,
  directionOf,
  hierarchy,
  type Leaf,
  type PracticeInput,
  type SkillDestination,
  type SkillUpdatePatch,
  type WebTree
} from '../shared/skills/hierarchy'
import { streamChat } from './ai/client'
import { state } from './state'
import { JsonStore } from './store'
import { clip, fmtDate, parseDate } from './util'

type Notify = (e: SkillGrowthEvent) => void

export interface PersistedLeaf {
  id: string
  name: string
  domainId: string
  fieldName?: string
  direction: string
  note?: string
  aliases?: string[]
  evidence: SkillEvidence[]
}

export interface PersistedManualEntry {
  id: string
  skill: {
    id: string
    name: string
    domainId: string
    fieldName?: string
    direction: string
    note?: string
    aliases?: string[]
  }
  evidence: SkillEvidence
}

export interface PersistedSkillStore {
  version: 2
  leaves: PersistedLeaf[]
  renamed: Record<string, string>
  moved: Record<string, SkillDestination>
  archived: string[]
  potted: string[]
  manual: PersistedManualEntry[]
  appliedReportIds: string[]
  updatedAt: number
}

interface ExtractedPractice {
  domain: string
  direction: string
  skill: string
  evidence: string
  note?: string
  reportId?: string
  date?: string
}

interface GardenerV2Ops {
  practices: ExtractedPractice[]
  merge: { fromId: string; intoId: string; reason?: string }[]
  move: { skillId: string; domain: string; direction: string; reason?: string }[]
  summary: string
}

/** 补种时每次 AI 调用处理的日报数 */
const BATCH = 5

export function createEmptyV2Store(): PersistedSkillStore {
  return {
    version: 2,
    leaves: [],
    renamed: {},
    moved: {},
    archived: [],
    potted: [],
    manual: [],
    appliedReportIds: [],
    updatedAt: 0
  }
}

let store: JsonStore<PersistedSkillStore> | null = null
let migratedChecked = false

function getStore(): JsonStore<PersistedSkillStore> {
  if (!store) store = new JsonStore<PersistedSkillStore>(state.dataDir, 'skills', createEmptyV2Store())
  return store
}

let chain: Promise<unknown> = Promise.resolve()
function exclusive<T>(fn: () => Promise<T>): Promise<T> {
  const next = chain.then(fn, fn)
  chain = next.then(
    () => undefined,
    () => undefined
  )
  return next
}

/** 若检测到旧版 v1 skills.json，先备份为 skills.v1.backup.json，再初始化 v2 空结构等待重种 */
export async function loadV2Store(): Promise<PersistedSkillStore> {
  const raw = (await getStore().load()) as unknown as Partial<PersistedSkillStore> & { nodes?: unknown[] }
  if (raw && raw.version === 2 && Array.isArray(raw.leaves)) {
    return {
      version: 2,
      leaves: raw.leaves,
      renamed: raw.renamed ?? {},
      moved: raw.moved ?? {},
      archived: Array.isArray(raw.archived) ? raw.archived : [],
      potted: Array.isArray(raw.potted) ? raw.potted : [],
      manual: Array.isArray(raw.manual) ? raw.manual : [],
      appliedReportIds: Array.isArray(raw.appliedReportIds) ? raw.appliedReportIds : [],
      updatedAt: raw.updatedAt ?? 0
    }
  }
  if (!migratedChecked && raw && Array.isArray(raw.nodes) && raw.nodes.length > 0) {
    migratedChecked = true
    try {
      const src = path.join(state.dataDir, 'skills.json')
      const bak = path.join(state.dataDir, 'skills.v1.backup.json')
      await fs.copyFile(src, bak)
    } catch {
      /* 备份失败不阻塞主流程 */
    }
  }
  migratedChecked = true
  const fresh = createEmptyV2Store()
  await saveV2Store(fresh)
  return fresh
}

export async function saveV2Store(data: PersistedSkillStore): Promise<void> {
  data.updatedAt = Date.now()
  await getStore().save(data)
}

// ---------------------------------------------------------------- 纯派生：Store → WebTree

function summaryText(sprouted: string[], grown: string[], names: Map<string, string>): string {
  return [
    sprouted.length ? '初次尝试「' + sprouted.map((id) => names.get(id) ?? id).join('、') + '」' : '',
    grown.length ? '继续练习「' + grown.map((id) => names.get(id) ?? id).join('、') + '」' : ''
  ]
    .filter(Boolean)
    .join('，')
}

export function buildDesktopTree(data: PersistedSkillStore, today = fmtDate(new Date())): WebTree {
  const archived = new Set(data.archived)
  const renamed = new Map(Object.entries(data.renamed))
  const moved = new Map(Object.entries(data.moved))

  type Bucket = {
    id: string
    name: string
    domainId: string
    fieldName?: string
    direction: string
    note?: string
    aliases: string[]
    days: Map<string, SkillEvidence[]>
  }

  const buckets = new Map<string, Bucket>()

  function addEvidence(
    skill: {
      id: string
      name: string
      domainId: string
      fieldName?: string
      direction: string
      note?: string
      aliases?: string[]
    },
    ev: SkillEvidence
  ): void {
    if (archived.has(skill.id) || !ev.date || !ev.text.trim()) return
    let bucket = buckets.get(skill.id)
    if (!bucket) {
      bucket = {
        id: skill.id,
        name: skill.name,
        domainId: skill.domainId,
        fieldName: skill.fieldName,
        direction: skill.direction,
        note: skill.note,
        aliases: [...(skill.aliases ?? [])],
        days: new Map()
      }
      buckets.set(skill.id, bucket)
    }
    const list = bucket.days.get(ev.date) ?? []
    if (!list.some((item) => item.text === ev.text)) list.push(ev)
    bucket.days.set(ev.date, list)
  }

  for (const leaf of data.leaves) {
    for (const ev of leaf.evidence) addEvidence(leaf, ev)
  }
  for (const entry of data.manual) {
    addEvidence(entry.skill, entry.evidence)
  }

  const leaves: Leaf[] = []
  const log = new Map<string, GrowthEntry>()
  const names = new Map<string, string>()

  for (const bucket of buckets.values()) {
    const entries = [...bucket.days].sort(([a], [b]) => a.localeCompare(b))
    if (entries.length === 0) continue
    const destination = moved.get(bucket.id)
    const domainId = destination?.domain ?? bucket.domainId
    const name = renamed.get(bucket.id) ?? bucket.name
    names.set(bucket.id, name)
    const fieldName =
      destination?.fieldName ?? (destination && domainId !== bucket.domainId ? undefined : bucket.fieldName)
    const direction = destination?.direction ?? bucket.direction
    const aliases = [...new Set([bucket.name, ...bucket.aliases])]
    leaves.push({
      id: bucket.id,
      name,
      aliases,
      note: bucket.note ?? `能独立完成「${name}」，说明操作步骤、结果及如何检验。`,
      fieldName,
      domainId,
      direction,
      parentId: null,
      born: entries[0][0],
      evidence: entries.flatMap(([, list]) => list),
      xp: entries.length
    })
    for (const [date, records] of entries) {
      const entry: GrowthEntry = log.get(date) ?? {
        id: 'day-' + date,
        date,
        reportIds: [],
        sprouted: [],
        grown: [],
        summary: '',
        at: parseDate(date).getTime()
      }
      for (const { reportId } of records) {
        if (reportId && !entry.reportIds.includes(reportId)) entry.reportIds.push(reportId)
      }
      const target = date === entries[0][0] ? entry.sprouted : entry.grown
      if (!target.includes(bucket.id)) target.push(bucket.id)
      log.set(date, entry)
    }
  }

  const history = [...log.values()].sort((a, b) => b.date.localeCompare(a.date))
  const asOf = [today, history[0]?.date ?? ''].sort().at(-1) || today
  return {
    nodes: hierarchy(leaves, asOf, renamed),
    asOf,
    pottedDomains: [...(data.potted ?? [])],
    updatedAt: data.updatedAt || Date.now(),
    appliedReportIds: [...data.appliedReportIds],
    log: history.map((entry) => ({ ...entry, summary: summaryText(entry.sprouted, entry.grown, names) }))
  }
}

export function upsertLeafPractice(
  data: PersistedSkillStore,
  input: {
    domain: string
    direction: string
    skill: string
    evidence: SkillEvidence
    note?: string
    aliases?: string[]
  }
): { id: string; sprouted: boolean; added: boolean } {
  const domainText = input.domain.trim().slice(0, 16)
  const dirText = input.direction.trim().slice(0, 16)
  const skillText = input.skill.trim().slice(0, 18)
  const rec = namedSkill(domainText, skillText, dirText)
  const normSkill = normalizeKey(skillText)

  // 优先匹配同领域下同名或同别名的已有叶子，避免重复节点
  let existing =
    data.leaves.find((l) => l.id === rec.id) ??
    data.leaves.find(
      (l) =>
        l.domainId === rec.domain &&
        [l.name, ...(l.aliases ?? [])].some((x) => normalizeKey(x) === normSkill)
    )

  let sprouted = false
  if (!existing) {
    existing = {
      id: rec.id,
      name: rec.name,
      domainId: rec.domain,
      fieldName: rec.fieldName,
      direction: rec.direction || directionOf(rec),
      note: input.note?.trim() || rec.criterion,
      aliases: [...new Set([...(rec.aliases ?? []), ...(input.aliases ?? [])])],
      evidence: []
    }
    data.leaves.push(existing)
    sprouted = true
  } else {
    if (input.note?.trim() && !existing.note) existing.note = input.note.trim()
    if (input.aliases?.length) {
      existing.aliases = [...new Set([...(existing.aliases ?? []), ...input.aliases])].slice(0, 10)
    }
  }

  const evText = clip(input.evidence.text.trim(), 160)
  if (!evText || existing.evidence.some((e) => e.date === input.evidence.date && e.text === evText)) {
    return { id: existing.id, sprouted: false, added: false }
  }
  const hadDate = existing.evidence.some((e) => e.date === input.evidence.date)
  existing.evidence.push({ reportId: input.evidence.reportId, date: input.evidence.date, text: evText })
  return { id: existing.id, sprouted, added: !hadDate }
}

// ---------------------------------------------------------------- AI 园丁（3 级结构提取）

function treeOutlineV2(data: PersistedSkillStore): string {
  if (!data.leaves.length) return '（还是空的，这是第一次栽种）'
  const byDomain = new Map<string, Map<string, PersistedLeaf[]>>()
  for (const leaf of data.leaves) {
    if (data.archived.includes(leaf.id)) continue
    const dName = leaf.fieldName || domainName(leaf.domainId)
    let dirs = byDomain.get(dName)
    if (!dirs) {
      dirs = new Map()
      byDomain.set(dName, dirs)
    }
    const list = dirs.get(leaf.direction) ?? []
    list.push(leaf)
    dirs.set(leaf.direction, list)
  }
  const lines: string[] = []
  for (const [dName, dirs] of byDomain) {
    lines.push(`- 领域：${dName}`)
    for (const [dirName, leaves] of dirs) {
      lines.push(`  - 方向：${dirName}`)
      for (const l of leaves) {
        const days = new Set(l.evidence.map((e) => e.date)).size
        lines.push(`    - [${l.id}] ${l.name}（${days}天）`)
      }
    }
  }
  return lines.join('\n')
}

function reportMaterial(r: Report, withBody: boolean): string {
  const k = r.knowledge
  const lines = [`## ${r.date}（reportId: ${r.id}）`]
  if (k?.projects?.length) lines.push(`- 涉及项目：${k.projects.join('、')}`)
  if (k?.tags?.length) lines.push(`- 标签：${k.tags.join('、')}`)
  if (k?.accomplishments?.length) {
    lines.push(`- 做成了什么：\n${k.accomplishments.map((a) => `  - ${clip(a, 180)}`).join('\n')}`)
  }
  if (withBody) lines.push(`- 日报节选：\n"""\n${clip(r.content, 1000)}\n"""`)
  return lines.join('\n')
}

const GARDENER_V2_SYSTEM = `你是「每日迹」的技能园丁。请从用户的每日日报中提取真实做过的技能实践，严格归入三层结构：
- domain（一级领域，2–8 字稳定大类）：优先复用现有领域或使用清晰领域名，如「嵌入式开发」「机械结构设计」「软件工程」「AI 应用」「交互设计」「数据工程」「硬件设计」「控制工程」「媒体制作」「研究表达」「组织与表达」。不要把项目名、工具名或具体零件名当作领域。
- direction（二级方向，2–8 字可持续练习方向）：如「固件工程」「外设接口」「公差」「结构建模」「CNC 加工」「应用工程」「质量保障」「提示词与工作流」「宣传片制作」「活动策划」。
- skill（三级具体技能，2–12 字可复用能力名词）：如「外设驱动开发」「固件开发与调试」「装配与干涉校核」「配合公差选取」「应用架构设计」「飞书与工具集成」。不要带版本号、项目名或纯日期活动名。

栽培守则：
1. 只认真实动手做过的证据。未完成、计划中、纯讨论或失败尝试不记录；拿不准就宁可不记。
2. 优先复用现有树中的领域、方向和技能名称，绝不制造同义重复。
3. 每条 practice 必须给出对应的 reportId、date（YYYY-MM-DD）和来自日报的简洁 evidence（不超过 120 字）。
4. 同一篇日报可以提取多条不同技能，但只提取真正体现能力练习的部分（每篇通常 1–5 条）。

只输出一个 JSON 对象，不要输出其它文字：
{"practices":[{"domain":"领域","direction":"方向","skill":"具体技能","evidence":"日报依据","note":"一句话检验标准","reportId":"日报id","date":"YYYY-MM-DD"}],"summary":"一句话说明本次变化（不超过40字）"}`

const PRUNER_V2_SYSTEM = `你是「每日迹」的技能园丁，请检查现有技能树（领域 → 方向 → 具体技能），找出明显同义重复的技能进行 merge，或把归类明显不当的技能 move 到更合适的领域与方向。
规则：
1. 不新增技能、不删除证据；拿不准的保持不动。
2. 只输出一个 JSON 对象：
{"merge":[{"fromId":"被合并技能id","intoId":"保留技能id","reason":"原因"}],"move":[{"skillId":"技能id","domain":"目标领域名","direction":"目标方向名","reason":"原因"}],"summary":"一句话说明梳理结果"}`

function matchBrace(s: string, start: number): number {
  let depth = 0
  let inStr = false
  let esc = false
  for (let i = start; i < s.length; i++) {
    const c = s[i]
    if (inStr) {
      if (esc) esc = false
      else if (c === '\\') esc = true
      else if (c === '"') inStr = false
      continue
    }
    if (c === '"') inStr = true
    else if (c === '{') depth++
    else if (c === '}') {
      depth--
      if (depth === 0) return i
    }
  }
  return -1
}

function parseJsonObject(text: string): Record<string, unknown> | null {
  const cleaned = text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim()
  const fence = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i)
  const candidates = fence ? [fence[1], cleaned] : [cleaned]
  for (const s of candidates) {
    for (let start = s.indexOf('{'); start !== -1; start = s.indexOf('{', start + 1)) {
      const end = matchBrace(s, start)
      if (end === -1) continue
      try {
        const parsed = JSON.parse(s.slice(start, end + 1))
        if (parsed && typeof parsed === 'object') return parsed as Record<string, unknown>
      } catch {
        /* 尝试下一个左括号 */
      }
    }
  }
  return null
}

function normalizeV2Ops(raw: Record<string, unknown>): GardenerV2Ops {
  const arr = (v: unknown): Record<string, unknown>[] =>
    Array.isArray(v) ? (v.filter((x) => x && typeof x === 'object') as Record<string, unknown>[]) : []
  const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

  const practices: ExtractedPractice[] = []
  for (const p of arr(raw.practices)) {
    const domain = str(p.domain, 16)
    const direction = str(p.direction, 16)
    const skill = str(p.skill, 18)
    const evidence = str(p.evidence, 180)
    if (domain.length >= 2 && direction.length >= 2 && skill.length >= 2 && evidence) {
      practices.push({
        domain,
        direction,
        skill,
        evidence,
        note: str(p.note, 120) || undefined,
        reportId: str(p.reportId, 80) || undefined,
        date: str(p.date, 20) || undefined
      })
    }
  }

  const merge = arr(raw.merge)
    .map((m) => ({ fromId: str(m.fromId, 100), intoId: str(m.intoId, 100), reason: str(m.reason, 80) }))
    .filter((m) => m.fromId && m.intoId && m.fromId !== m.intoId)

  const move = arr(raw.move)
    .map((m) => ({
      skillId: str(m.skillId, 100),
      domain: str(m.domain, 16),
      direction: str(m.direction, 16),
      reason: str(m.reason, 80)
    }))
    .filter((m) => m.skillId && m.domain && m.direction)

  return { practices, merge, move, summary: str(raw.summary, 80) }
}

async function askGardenerV2(system: string, user: string): Promise<GardenerV2Ops | null> {
  const settings = await state.getSettings()
  if (!settings.ai.apiKey) return null
  const text = await streamChat({
    ai: { ...settings.ai, temperature: 0.25 },
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user }
    ],
    timeoutMs: 300_000
  })
  const obj = parseJsonObject(text)
  return obj ? normalizeV2Ops(obj) : null
}

// ---------------------------------------------------------------- 生长与补种

async function unappliedReports(data: PersistedSkillStore): Promise<Report[]> {
  return (await state.listReports())
    .filter((r) => r.template !== 'weekly' && !data.appliedReportIds.includes(r.id))
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
}

async function logFailure(scene: string, e: unknown): Promise<void> {
  const msg = e instanceof Error ? e.message : String(e)
  console.log(`[skills] ${scene}失败：`, msg)
  try {
    await fs.appendFile(
      path.join(state.dataDir, 'skills.log'),
      `${new Date().toISOString()} ${scene}失败：${msg.slice(0, 300)}\n`,
      'utf8'
    )
  } catch {
    /* ignore */
  }
}

function applyDeterministicFallback(data: PersistedSkillStore, reports: Report[]): { sprouted: string[]; grown: string[] } {
  const sprouted = new Set<string>()
  const grown = new Set<string>()
  for (const r of reports) {
    for (const text of r.knowledge?.accomplishments ?? []) {
      const rec = discover(text, r)
      if (!rec) continue
      const res = upsertLeafPractice(data, {
        domain: rec.fieldName || domainName(rec.domain),
        direction: directionOf(rec),
        skill: rec.name,
        note: rec.criterion,
        aliases: rec.aliases,
        evidence: { reportId: r.id, date: r.date, text }
      })
      if (res.sprouted) sprouted.add(res.id)
      else if (res.added) grown.add(res.id)
    }
  }
  return { sprouted: [...sprouted], grown: [...grown] }
}

async function growBatch(reports: Report[], notify?: Notify): Promise<number> {
  const data = await loadV2Store()
  const fresh = reports.filter((r) => !data.appliedReportIds.includes(r.id))
  if (fresh.length === 0) return 0

  const settings = await state.getSettings()
  const sprouted = new Set<string>()
  const grown = new Set<string>()
  let summary = ''

  if (settings.ai.apiKey) {
    const prompt = `# 现有技能树\n${treeOutlineV2(data)}\n\n# 本批日报（共 ${fresh.length} 篇）\n\n${fresh
      .map((r) => reportMaterial(r, fresh.length === 1))
      .join('\n\n')}`
    const ops = await askGardenerV2(GARDENER_V2_SYSTEM, prompt)
    if (!ops) throw new Error('AI 没有返回可用的栽培结果')
    const reportById = new Map(fresh.map((r) => [r.id, r]))
    const fallbackReport = fresh[fresh.length - 1]
    for (const p of ops.practices) {
      const ref = (p.reportId && reportById.get(p.reportId)) || fresh.find((r) => r.date === p.date) || fallbackReport
      const res = upsertLeafPractice(data, {
        domain: p.domain,
        direction: p.direction,
        skill: p.skill,
        note: p.note,
        evidence: { reportId: ref.id, date: p.date || ref.date, text: p.evidence }
      })
      if (res.sprouted) sprouted.add(res.id)
      else if (res.added) grown.add(res.id)
    }
    summary = ops.summary
  } else {
    const fb = applyDeterministicFallback(data, fresh)
    fb.sprouted.forEach((id) => sprouted.add(id))
    fb.grown.forEach((id) => grown.add(id))
  }

  data.appliedReportIds.push(...fresh.map((r) => r.id))
  await saveV2Store(data)

  const tree = buildDesktopTree(data)
  const names = new Map(tree.nodes.map((n) => [n.id, n.name]))
  const finalSummary = summary || summaryText([...sprouted], [...grown], names)
  notify?.({
    summary: finalSummary,
    sprouted: sprouted.size,
    grown: grown.size,
    pending: (await unappliedReports(data)).length
  })
  return fresh.length
}

export function growAfterReport(report: Report, notify?: Notify): void {
  if (report.template === 'weekly') return
  void exclusive(async () => {
    try {
      await growBatch([report], notify)
    } catch (e) {
      await logFailure('日报培育', e)
      notify?.({ summary: '', sprouted: 0, grown: 0, error: e instanceof Error ? e.message : String(e) })
    }
  })
}

export async function backfillSkillTree(notify?: Notify): Promise<void> {
  const pending = await unappliedReports(await loadV2Store())
  let failures = 0
  for (let i = 0; i < pending.length; i += BATCH) {
    try {
      if ((await growBatch(pending.slice(i, i + BATCH), notify)) > 0) failures = 0
    } catch (e) {
      failures++
      await logFailure('补种', e)
      notify?.({
        summary: '',
        sprouted: 0,
        grown: 0,
        error: e instanceof Error ? e.message : String(e),
        pending: pending.length - i
      })
      if (failures >= 2) break
    }
  }
}

let backfillQueued = false
function queueBackfill(notify?: Notify): void {
  if (backfillQueued) return
  backfillQueued = true
  void exclusive(async () => {
    backfillQueued = false
    try {
      await backfillSkillTree(notify)
    } catch (e) {
      await logFailure('补种', e)
    }
  })
}

// ---------------------------------------------------------------- 用户交互操作

async function getSkillTree(): Promise<WebTree> {
  const data = await loadV2Store()
  const tree = buildDesktopTree(data)
  tree.pendingReports = (await unappliedReports(data)).length
  return tree
}

async function regrow(notify?: Notify): Promise<WebTree> {
  const fresh = createEmptyV2Store()
  await saveV2Store(fresh)
  await backfillSkillTree(notify)
  return getSkillTree()
}

async function reorganize(): Promise<WebTree> {
  const settings = await state.getSettings()
  if (!settings.ai.apiKey) throw new Error('尚未配置 API Key，请到「设置」中填写')
  const data = await loadV2Store()
  if (data.leaves.length < 3) return buildDesktopTree(data)
  const ops = await askGardenerV2(PRUNER_V2_SYSTEM, `# 现有技能树\n${treeOutlineV2(data)}`)
  if (!ops) throw new Error('AI 没有返回可用的梳理结果')

  // 1) 合并同义技能
  for (const m of ops.merge) {
    const from = data.leaves.find((l) => l.id === m.fromId)
    const into = data.leaves.find((l) => l.id === m.intoId)
    if (!from || !into || from === into) continue
    into.aliases = [...new Set([...(into.aliases ?? []), from.name, ...(from.aliases ?? [])])].slice(0, 10)
    for (const ev of from.evidence) {
      if (!into.evidence.some((e) => e.date === ev.date && e.text === ev.text)) into.evidence.push(ev)
    }
    data.leaves = data.leaves.filter((l) => l.id !== from.id)
    delete data.renamed[from.id]
    delete data.moved[from.id]
  }
  // 2) 调整归属
  for (const mv of ops.move) {
    const leaf = data.leaves.find((l) => l.id === mv.skillId)
    if (!leaf) continue
    const rec = namedSkill(mv.domain, leaf.name, mv.direction)
    leaf.domainId = rec.domain
    leaf.fieldName = rec.fieldName
    leaf.direction = mv.direction
    delete data.moved[leaf.id]
  }
  await saveV2Store(data)
  return getSkillTree()
}

async function updateSkill(id: string, patch: SkillUpdatePatch): Promise<WebTree> {
  const data = await loadV2Store()
  const tree = buildDesktopTree(data)
  const node = tree.nodes.find((s) => s.id === id)
  if (node?.depth === 0 || (!node && !data.archived.includes(id))) throw new Error('找不到这一项')

  let parentId = node?.parentId ?? null
  let destination: SkillDestination | undefined
  if (patch.destination) {
    const { domain } = patch.destination
    const fieldName = patch.destination.fieldName?.trim() || undefined
    if (
      node?.depth !== 3 ||
      !(
        (domain.startsWith('field/') && (fieldName || domainName(domain).trim())) ||
        domainIds.some((k) => k === domain)
      )
    ) {
      throw new Error('请选择有效的领域')
    }
    const current = tree.nodes.find((n) => n.id === parentId)!
    const input = patch.destination.direction?.trim() ?? current.aliases?.[0] ?? current.name
    if (!input || input.length > 18) throw new Error('方向名称需为 1 到 18 个字符')
    const existing = tree.nodes.find((n) => n.depth === 2 && n.parentId === domain && n.name === input)
    const direction = existing?.aliases?.[0] ?? input
    destination = { domain, fieldName: domain.startsWith('field/') ? fieldName : undefined, direction }
    parentId = directionKey(domain, direction)
  }

  const name = patch.name?.trim() ?? node?.name
  if (name !== undefined) {
    if (!name || name.length > 18) throw new Error('名称需为 1 到 18 个字符')
    if (tree.nodes.some((n) => n.id !== id && n.parentId === parentId && n.name.toLowerCase() === name.toLowerCase())) {
      throw new Error('该分枝下已有同名项目')
    }
  }

  if (destination) data.moved[id] = destination
  if (patch.name !== undefined && name) data.renamed[id] = name
  if (patch.archived && node?.depth === 3) {
    if (!data.archived.includes(id)) data.archived.push(id)
  }
  if (patch.archived === false) {
    data.archived = data.archived.filter((x) => x !== id)
  }
  if (typeof patch.potted === 'boolean') {
    if (node?.depth !== 1) throw new Error('只有一级领域可以移栽到盆栽')
    if (patch.potted) {
      if (!data.potted.includes(id)) data.potted.push(id)
    } else {
      data.potted = data.potted.filter((x) => x !== id)
    }
  }
  await saveV2Store(data)
  return getSkillTree()
}

async function moveSkill(id: string, parent: string | null, direction?: string): Promise<WebTree> {
  if (!parent) throw new Error('请选择有效的领域')
  return updateSkill(id, { destination: { domain: parent, direction } })
}

async function recordPractice(input: PracticeInput): Promise<{ tree: WebTree; id: string }> {
  const field = input.field.trim()
  const direction = input.direction.trim()
  const name = input.name.trim()
  const text = input.text.trim()
  const date = input.date.trim() || fmtDate(new Date())
  if (!field || !direction || !name || !text) throw new Error('请填写完整的练习信息')

  const data = await loadV2Store()
  const { nodes } = buildDesktopTree(data)
  const domain = nodes.find((n) => n.depth === 1 && n.name === field)
  const parent = nodes.find((n) => n.depth === 2 && n.parentId === domain?.id && n.name === direction)
  const previous = nodes.find((n) => n.depth === 3 && n.parentId === parent?.id && n.name === name)
  const fieldTitle = domain?.aliases?.[0] ?? field
  const skill = namedSkill(fieldTitle, name, parent?.aliases?.[0] ?? direction)
  if (previous) {
    skill.id = previous.id
    skill.name = previous.aliases?.[0] ?? previous.name
    skill.criterion = previous.note ?? skill.criterion
    skill.aliases = previous.aliases ?? []
  }

  data.archived = data.archived.filter((x) => x !== skill.id)
  const entryId = 'manual-' + Date.now() + '-' + data.manual.length
  data.manual.push({
    id: entryId,
    skill: {
      id: skill.id,
      name: skill.name,
      domainId: skill.domain,
      fieldName: skill.fieldName,
      direction: skill.direction || directionOf(skill),
      note: skill.criterion,
      aliases: skill.aliases
    },
    evidence: { reportId: entryId, date, text: clip(text, 160) }
  })
  await saveV2Store(data)
  return { tree: await getSkillTree(), id: skill.id }
}

function sendTo(sender: WebContents, event: SkillGrowthEvent): void {
  if (!sender.isDestroyed()) sender.send('skills:grown', event)
}

// ---------------------------------------------------------------- IPC

export function registerSkillIpc(): void {
  ipcMain.handle('skills:get', async (e) => {
    queueBackfill((event) => sendTo(e.sender, event))
    return getSkillTree()
  })
  ipcMain.handle('skills:regrow', async (e) => exclusive(() => regrow((event) => sendTo(e.sender, event))))
  ipcMain.handle('skills:reorganize', async () => exclusive(() => reorganize()))
  ipcMain.handle('skills:move', (_e, payload: { id: string; parentId: string | null; direction?: string }) =>
    exclusive(() => moveSkill(payload.id, payload.parentId, payload.direction))
  )
  ipcMain.handle('skills:update', (_e, payload: { id: string; patch: SkillUpdatePatch }) =>
    exclusive(() => updateSkill(payload.id, payload.patch))
  )
  ipcMain.handle('skills:recordPractice', (_e, payload: PracticeInput) => exclusive(() => recordPractice(payload)))
}
