import type { Report, SkillEvidence } from '../types'
import { abilities, domainIds, domains, isIntent, type Domain } from './catalog'

export interface Recognition {
  id: string
  name: string
  domain: string
  fieldName?: string
  aliases: string[]
  criterion: string
  direction?: string
}

export const normalizeKey = (s: string) => s.normalize('NFKC').toLowerCase().replace(/\s+/g, '')
const byName = new Map(domainIds.map((id) => [normalizeKey(domains[id]), id]))

// ID 由语义名称生成，补录日报或改变排序不会改变已有分枝。
export function domainKey(name: string): string {
  return byName.get(normalizeKey(name)) ?? 'field/' + normalizeKey(name)
}
export function domainName(id: string): string {
  return domains[id as Domain] ?? id.slice('field/'.length)
}

export function namedSkill(field: string, name: string, direction?: string): Recognition {
  const domain = domainKey(field)
  const known = abilities.find((a) => a.domain === domain && normalizeKey(a.name) === normalizeKey(name))
  if (known) return { ...known, direction }
  return {
    id: 'skill/' + encodeURIComponent(domain) + '/' + (direction ? encodeURIComponent(normalizeKey(direction)) + '/' : '') + normalizeKey(name),
    name,
    direction,
    domain,
    fieldName: domains[domain as Domain] ? undefined : field.trim(),
    aliases: [],
    criterion: '能独立完成「' + name + '」，说明操作步骤、结果及如何检验。'
  }
}

// 标签只能帮助已有实践确定归属。工具、活动、成果物和没有动作的名词不单独创建技能。
const generic = /^(今天|每日|项目|工作|其他|日常|学习|练习|任务|示例|比赛|会议|工具|资料|汇报|课程|第.+天|.+项目|.+大赛|.+报告|.+草稿|.+笔记|.+文件|.+工具|.+材料|.+清单|.+比赛|.+帖子|.+文档)$/
const operation = /(?:编程|调试|开发|优化|分析|设计|校准|编曲|演奏|训练|拍摄|构图|调色|剪辑|建模|渲染|绘制|写作|翻译|推导|测量|检验|制作|加工|测试|演算|管理|修复|识别|预测|标注|排版|雕刻|拉坯|配音|演讲|写生|拟合|估计|设计验证)$/
const fieldSuffix = /^(.{1,8}?(?:工程|开发|设计|艺术|摄影|绘画|制作|科学|研究|分析|运营|管理|运动|音乐|写作|编程|数学|物理|文学|语言|教学|训练|工艺|翻译|教育))(.{2,})$/

export function discover(text: string, report: Report): Recognition | undefined {
  if (isIntent(text)) return
  const full = text.trim().match(/^([^｜|]{2,16})[｜|]([^｜|]{2,16})[｜|](?:完成|练习|验证|实现)了?([^，,。；;]{2,18})/)
  if (full && !generic.test(full[1]) && !generic.test(full[3])) {
    return namedSkill(full[1].trim(), full[3].trim(), full[2].trim())
  }
  const known = abilities.find((a) => a.match.test(text))
  if (known) return known
  const line = text.trim().normalize('NFKC')
  const explicit = line.match(/^(?:【([^】]{2,16})】|([^:|，。]{2,16})[:|])\s*(.+)$/)
  const action = (explicit?.[3] ?? line).match(/^(?:今天|独立|已经|成功|首次|继续|反复|再次)*(完成|练习|训练|掌握|实现|练完|优化|调试|验证|设计|编写)了?\s*(.{2,32}?)(?:[，,。；;！!]|$)/)
  if (!action) return
  let subject = action[2].replace(/^(?:一[项次套组个篇]|第[零一二三四五六七八九十\d]+次|\d+分钟的)/, '').trim()
  const practice = /(?:专项)?(?:练习|训练|实操|实践)$/.test(subject) || /练习|训练|练完/.test(action[1])
  subject = subject.replace(/(?:专项)?(?:练习|训练|实操|实践)$/, '').trim()
  const hints = (report.knowledge?.tags ?? []).filter((s) => s.length >= 2 && s.length <= 14 && !generic.test(s))
  const tagged = hints.filter((tag) => subject.startsWith(tag) && subject.length > tag.length + 1)
    .sort((a, b) => b.length - a.length)[0]
  const pair = subject.match(fieldSuffix)
  const field = (explicit?.[1] || explicit?.[2] || tagged || pair?.[1] ||
    (hints.length === 1 && /[\u4e00-\u9fa5]/.test(hints[0]) ? hints[0] : ''))?.trim()
  if (!field || generic.test(field)) return
  if (subject.startsWith(field)) subject = subject.slice(field.length).replace(/^的/, '').trim()
  if (generic.test(subject) || subject.length < 2 || subject.length > 18 || /[\d]{3,}$/.test(subject)) return
  if (!operation.test(subject) && !practice) {
    if (!/^(优化|调试|设计|验证)$/.test(action[1])) return
    subject += action[1]
  }
  if (normalizeKey(field) === normalizeKey(subject)) return
  return namedSkill(field, subject)
}

export const ACTIVE_DAYS = 30
export const CYCLE = 30

// 专项是同一份证据的不同切面，不参与总天数或新技能计数。
const methods: [RegExp, string][] = [
  [/DMA.{0,6}(传输|收发|搬运)/i, 'DMA 传输'],
  [/I[2²]C.{0,12}(驱动|读写|传输|调试)/i, 'I²C 读写'],
  [/SPI.{0,12}(驱动|读写|传输|调试)/i, 'SPI 通信'],
  [/(串口|UART).{0,16}(驱动|收发|中断|读写)/i, '串口收发'],
  [/交互原型|页面原型/, '原型设计'],
  [/交互流程|用户流程/, '流程设计'],
  [/事实库|约束|证据的分量/, '事实约束'],
  [/模板|自定义要求/, '输出格式设计'],
  [/(?:回归|单元|集成|端到端)测试/, '']
]

export function specialties(evidence: SkillEvidence[]) {
  const groups = new Map<string, { records: SkillEvidence[]; days: Set<string> }>()
  for (const record of evidence) {
    const match = methods.find(([pattern]) => pattern.test(record.text))
    // 任意领域均可通过「专项」标注自己的方法，无需修改目录。
    const name = record.text.match(/(?:专项[：:]|【专项】)\s*([^，,。；;\n]{2,16})(?=[，,。；;\n]|$)/)?.[1]?.trim()
      || (match && (match[1] || record.text.match(match[0])?.[0]))
    if (!name) continue
    const group = groups.get(name) ?? { records: [] as SkillEvidence[], days: new Set<string>() }
    group.records.push(record)
    group.days.add(record.date)
    groups.set(name, group)
  }
  const parts = [...groups].filter(([, group]) => group.days.size >= 3)
    .sort((a, b) => b[1].days.size - a[1].days.size)
  return parts.length > 1 ? new Map(parts) : new Map<string, { records: SkillEvidence[]; days: Set<string> }>()
}
