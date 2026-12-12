import type { GrowthEntry, Report, SkillEvidence, SkillGrowthEvent } from '../../../shared/types'
import { domainIds } from './skillCatalog'
import { discover, domainName, namedSkill, type Recognition } from './skillDiscovery'
import { directionKey, directionOf, hierarchy, type Leaf, type SkillDestination, type SkillUpdatePatch, type WebNode, type WebTree } from './skillHierarchy'
import { fmtDate, parseDate } from '../util'

export type { WebNode, WebTree, SkillDestination, SkillUpdatePatch }

function edits() {
  return {
    moved: new Map<string, SkillDestination>(),
    renamed: new Map<string, string>(),
    archived: new Set<string>(),
    potted: new Set<string>(),
    manual: new Map<string, { skill: Recognition; evidence: SkillEvidence }>()
  }
}
const session = edits()

type Practice = { skill: Recognition; days: Map<string, SkillEvidence[]> }
function collect(reports: Report[], overlay: typeof session) {
  const matches = new Map<string, Practice>()
  const daily = reports.filter((r) => r.template !== 'weekly' && r.knowledge)
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt || a.id.localeCompare(b.id))

  function add(skill: Recognition, evidence: SkillEvidence) {
    if (overlay.archived.has(skill.id)) return
    const group = matches.get(skill.id) ?? { skill, days: new Map<string, SkillEvidence[]>() }
    const list = group.days.get(evidence.date) ?? []
    if (!list.some((e) => e.text === evidence.text)) list.push(evidence)
    group.days.set(evidence.date, list)
    matches.set(skill.id, group)
  }

  for (const report of daily) {
    for (const text of report.knowledge!.accomplishments) {
      const skill = discover(text, report)
      if (skill) add(skill, { date: report.date, reportId: report.id, text })
    }
  }
  for (const { skill, evidence } of overlay.manual.values()) add(skill, evidence)
  return { matches, daily }
}

function summary(sprouted: string[], grown: string[], names: Map<string, string>): string {
  return [
    sprouted.length ? '初次尝试「' + sprouted.map((id) => names.get(id)).join('、') + '」' : '',
    grown.length ? '继续练习「' + grown.map((id) => names.get(id)).join('、') + '」' : ''
  ].filter(Boolean).join('，')
}

export function derive(reports: Report[], preview = false, today = ''): WebTree {
  const overlay = preview ? edits() : session
  const { matches, daily } = collect(reports, overlay)
  const leaves: Leaf[] = []
  const log = new Map<string, GrowthEntry>()
  const names = new Map<string, string>()
  for (const { skill, days } of matches.values()) {
    const entries = [...days].sort(([a], [b]) => a.localeCompare(b))
    const destination = overlay.moved.get(skill.id)
    const domainId = destination?.domain ?? skill.domain
    const name = overlay.renamed.get(skill.id) ?? skill.name
    names.set(skill.id, name)
    leaves.push({
      id: skill.id, name, aliases: [skill.name, ...skill.aliases], note: skill.criterion,
      fieldName: destination?.fieldName ?? (destination && domainId !== skill.domain ? undefined : skill.fieldName),
      domainId, direction: destination?.direction ?? directionOf(skill),
      parentId: null, born: entries[0][0], evidence: entries.flatMap(([, list]) => list), xp: days.size
    })
    for (const [date, records] of entries) {
      const entry: GrowthEntry = log.get(date) ?? {
        id: 'day-' + date, date, reportIds: [], sprouted: [], grown: [], summary: '', at: parseDate(date).getTime()
      }
      for (const { reportId } of records) if (!entry.reportIds.includes(reportId)) entry.reportIds.push(reportId)
      const activity = date === entries[0][0] ? entry.sprouted : entry.grown
      activity.push(skill.id)
      log.set(date, entry)
    }
  }
  const history = [...log.values()].sort((a, b) => b.date.localeCompare(a.date))
  const asOf = [today, daily.at(-1)?.date ?? '', history[0]?.date ?? ''].sort().at(-1) || fmtDate(new Date())
  return {
    nodes: hierarchy(leaves, asOf, overlay.renamed), asOf, pottedDomains: [...overlay.potted], updatedAt: Date.now(),
    appliedReportIds: daily.map((r) => r.id),
    log: history.map((entry) => ({ ...entry, summary: summary(entry.sprouted, entry.grown, names) }))
  }
}

let source: () => Report[] = () => []
export function setReportSource(fn: () => Report[]) { source = fn }
// 网页浏览按今天判断休眠，历史推演和回放只使用当时已经发生的记录。
function currentTree() { return derive(source(), false, fmtDate(new Date())) }
export async function getSkillTree() { return currentTree() }

export async function reorganizeSkillTree() {
  session.moved.clear()
  return getSkillTree()
}

export async function regrowSkillTree() {
  session.renamed.clear()
  session.archived.clear()
  session.potted.clear()
  return reorganizeSkillTree()
}

export async function moveSkill(id: string, parent: string | null, direction?: string) {
  if (!parent) throw new Error('请选择有效的领域')
  return updateSkill(id, { destination: { domain: parent, direction } })
}

export async function updateSkill(id: string, patch: SkillUpdatePatch) {
  const { nodes } = await getSkillTree()
  const node = nodes.find((s) => s.id === id)
  if (node?.depth === 0 || (!node && !session.archived.has(id))) throw new Error('找不到这一项')
  let parentId = node?.parentId
  let destination: SkillDestination | undefined
  if (patch.destination) {
    const { domain } = patch.destination
    const fieldName = patch.destination.fieldName?.trim() || undefined
    if (node?.depth !== 3 || !(domain.startsWith('field/') && (fieldName || domainName(domain).trim()) || domainIds.some((k) => k === domain))) {
      throw new Error('请选择有效的领域')
    }
    const current = nodes.find((n) => n.id === parentId)!
    const input = patch.destination.direction?.trim() ?? current.aliases?.[0] ?? current.name
    if (!input || input.length > 18) throw new Error('方向名称需为 1 到 18 个字符')
    const existing = nodes.find((n) => n.depth === 2 && n.parentId === domain && n.name === input)
    const direction = existing?.aliases?.[0] ?? input
    destination = { domain, fieldName: domain.startsWith('field/') ? fieldName : undefined, direction }
    parentId = directionKey(domain, direction)
  }
  const name = patch.name?.trim() ?? node?.name
  if (name !== undefined) {
    if (!name || name.length > 18) throw new Error('名称需为 1 到 18 个字符')
    if (nodes.some((n) => n.id !== id && n.parentId === parentId && n.name.toLowerCase() === name.toLowerCase())) {
      throw new Error('该分枝下已有同名项目')
    }
  }
  // 改名和移动一起校验，失败时保留原路径和原名称。
  if (destination) session.moved.set(id, destination)
  if (patch.name !== undefined && name) session.renamed.set(id, name)
  if (patch.archived && node?.depth === 3) session.archived.add(id)
  if (patch.archived === false) session.archived.delete(id)
  if (typeof patch.potted === 'boolean') {
    if (node?.depth !== 1) throw new Error('只有一级领域可以移栽到盆栽')
    if (patch.potted) session.potted.add(id)
    else session.potted.delete(id)
  }
  return getSkillTree()
}

// 手工补记与日报使用相同的门槛。相同层级优先沿用原有 ID。
export function recordPractice(field: string, direction: string, name: string, text: string, date: string) {
  const { nodes } = currentTree()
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
  session.archived.delete(skill.id)
  const id = 'manual-' + session.manual.size
  session.manual.set(id, { skill, evidence: { reportId: id, date, text } })
  return { tree: currentTree(), id: skill.id }
}

const handlers = new Set<(event: SkillGrowthEvent) => void>()
export function onSkillsGrown(handler: (event: SkillGrowthEvent) => void) {
  handlers.add(handler)
  return () => { handlers.delete(handler) }
}

export function growthFor(report: Report, all: Report[]): SkillGrowthEvent {
  const before = collect(all.filter((r) => r.id !== report.id), session).matches
  const after = collect(all, session).matches
  const added = [...after.keys()].filter((id) => after.get(id)!.days.has(report.date) && !before.get(id)?.days.has(report.date))
  const sprouted = added.filter((id) => !before.has(id))
  const grown = added.filter((id) => before.has(id))
  const names = new Map([...after].map(([id, group]) => [id, session.renamed.get(id) ?? group.skill.name]))
  return { sprouted: sprouted.length, grown: grown.length, summary: summary(sprouted, grown, names) }
}

export function emitSkillsGrown(event: SkillGrowthEvent) {
  if (event.sprouted + event.grown) handlers.forEach((handler) => handler(event))
}
