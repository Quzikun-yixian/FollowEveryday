import type { SkillNode, SkillTree } from '../types'
import { addDays, fmtDate, parseDate } from './date'
import { ACTIVE_DAYS, domainName, type Recognition } from './discovery'

export const TRUNK = 'trunk'
export const MIN_DAYS = [0, 3, 2, 1] as const
export const WITHER_DAYS = 90
export const SPARSE_DAYS = 6
export const SPARSE_SKILLS = 3

// 二级是可持续练习的方向。具体操作归到三级，不把工具名变成新领域。
const directions: Record<string, string> = {
  architecture: '应用工程', release: '应用工程', test: '质量保障', debug: '质量保障', performance: '质量保障',
  collect: '数据接入', storage: '数据管理', model: '数据管理',
  inference: '模型集成', prompt: '生成控制', extract: '生成控制',
  flow: '交互原型', visual: '信息呈现',
  cad: '结构建模', assembly: '结构建模', sizing: '结构建模', tolerance: '公差', fit: '公差', cam: 'CNC 加工',
  review: '文献研究', writing: '成果表达', present: '成果表达',
  driver: '外设接口', protocol: '通信协议', rtos: '实时系统', firmware: '固件工程', power: '功耗管理',
  schematic: '电路设计', pcb: '电路设计', pid: '闭环控制', training: '监督学习'
}

export function directionOf(skill: Recognition): string {
  if (skill.direction) return skill.direction
  if (directions[skill.id]) return directions[skill.id]
  const name = skill.name
  if (/滤波|传感器融合|信号处理/.test(name)) return '信号处理'
  if (/时序|中断|任务调度/.test(name)) return '实时系统'
  if (/混音|录音|降噪/.test(name)) return '音频处理'
  if (/拉坯|泥板成型|盘筑/.test(name)) return '坯体成型'
  if (/剪辑|调色|合成/.test(name)) return '后期制作'
  const topic = name.replace(/(?:参数整定|设计|开发|编写|计算|分析|调试|绘制|优化|练习)$/, '')
  // 缺少可区分的上位词时先归在一起，避免同一个词同时成为方向和技能。
  return topic.length >= 2 && topic !== name ? topic : '综合练习'
}

export function directionKey(domain: string, direction: string): string {
  return 'direction/' + encodeURIComponent(domain) + '/' + direction.normalize('NFKC').toLowerCase().replace(/\s+/g, '')
}

export type Depth = 0 | 1 | 2 | 3
export type State = 'pending' | 'active' | 'yellow' | 'withered'

export interface WebNode extends SkillNode {
  depth: Depth
  domainId: string
  state: State
  /** 达到该层及所有上级门槛的日期，用于确定分枝在树干上的位置。 */
  emerged: string
  last: string
  recent: number
  skillCount: number
  idle: number
}

export interface WebTree extends SkillTree {
  asOf: string
  nodes: WebNode[]
  /** 已剪下移栽到盆栽的一级领域 ID 列表 */
  pottedDomains?: string[]
}

export interface SkillDestination {
  domain: string
  fieldName?: string
  direction?: string
}

export interface SkillUpdatePatch {
  name?: string
  archived?: boolean
  potted?: boolean
  destination?: SkillDestination
}

export interface PracticeInput {
  field: string
  direction: string
  name: string
  text: string
  date: string
}

export interface Leaf extends SkillNode {
  domainId: string
  fieldName?: string
  direction: string
}

export function hierarchy(leaves: Leaf[], asOf: string, renamed: Map<string, string>): WebNode[] {
  const dates = new Map<string, Set<string>>()
  const nodes = new Map<string, WebNode>()
  const cutoff = fmtDate(addDays(parseDate(asOf), 1 - ACTIVE_DAYS))
  function create(id: string, depth: Depth, parentId: string | null, name: string, domainId: string) {
    let node = nodes.get(id)
    if (!node) {
      node = {
        id, depth, domainId, parentId, name: renamed.get(id) ?? name, aliases: [name],
        born: '', emerged: '', last: '', recent: 0, xp: 0, evidence: [], skillCount: 0, idle: 0, state: 'active'
      }
      nodes.set(id, node)
      dates.set(id, new Set())
    }
    return node
  }
  const trunk = create(TRUNK, 0, null, '全部领域', '')
  for (const leaf of leaves) {
    const domain = create(leaf.domainId, 1, TRUNK, leaf.fieldName || domainName(leaf.domainId), leaf.domainId)
    const direction = create(directionKey(domain.id, leaf.direction), 2, domain.id, leaf.direction, domain.id)
    const node = create(leaf.id, 3, direction.id, leaf.name, domain.id)
    node.evidence = leaf.evidence
    node.note = leaf.note
    node.aliases = leaf.aliases
    for (const part of [trunk, domain, direction, node]) {
      part.skillCount++
      for (const e of leaf.evidence) dates.get(part.id)!.add(e.date)
    }
  }
  // create 保证父节点先于子节点。所有层的统计均按日期取并集，不累加子节点天数。
  for (const node of nodes.values()) {
    const days = [...dates.get(node.id)!].sort()
    node.xp = days.length
    node.born = days[0] ?? ''
    node.last = days.at(-1) ?? ''
    node.recent = days.filter((day) => day >= cutoff).length
    if (!node.depth) continue
    const parent = nodes.get(node.parentId!)!
    const unlocked = days[MIN_DAYS[node.depth] - 1]
    node.idle = Math.max(0, Math.round((Date.parse(asOf) - Date.parse(node.last)) / 86400000))
    if (!unlocked || parent.state === 'pending') {
      node.state = 'pending'
      continue
    }
    node.emerged = unlocked > parent.emerged ? unlocked : parent.emerged
    const sparse = node.xp < SPARSE_DAYS && node.skillCount < SPARSE_SKILLS
    if (parent.state === 'withered' || (node.depth < 3 && node.idle >= WITHER_DAYS && sparse)) {
      node.state = 'withered'
    } else if (node.idle >= ACTIVE_DAYS) node.state = 'yellow'
  }
  return [...nodes.values()]
}
