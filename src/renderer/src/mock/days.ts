// Web 演示版的示例库
// 主角是一位用 Trae 开发「每日迹」的研究生：一边做这个作品，一边用 SolidWorks 做机器人课程设计、读力控文献。
// 从 26 天前到昨天每天都有记录；日期相对"今天"生成（见 data.ts），评审无论哪天打开，昨天都有内容可看。
// 每天只写"值得记下的细节"，深度复盘、速览进度、日报头条三种正文都由它们合成（见 data.ts 的 contentFor）。
import { DAYS_EARLY } from './days-early'
import { DAYS_RECENT } from './days-recent'
import type { ExtractedKnowledge, TemplateId } from '../../../shared/types'

export type DemoAgent = 'custom' | 'codex' | 'claude'
export type DemoTemplate = 'review' | 'brief' | 'newspaper'

export interface DemoCommit {
  msg: string
  files: number
}

export interface DemoFiles {
  project: string
  created?: number
  modified?: number
  deleted?: number
  uncommitted?: number
  commits?: DemoCommit[]
}

export interface DemoSession {
  agent: DemoAgent
  title: string
  turns: number
}

export interface DemoDay {
  /** 距今天数：1 = 昨天 */
  offset: number
  /** 当天已经生成并保存的那一篇 */
  template: TemplateId
  /** 主线一句话（周报表格用） */
  summary: string
  /** 当天值得记下的细节，一段一条；各模板的正文都由它们合成，首句要能单独成话 */
  details: string[]
  /** 日报头条的大标题；不写则取第一条成果 */
  headline?: string
  /** 复盘收尾的一句 */
  note?: string
  knowledge: ExtractedKnowledge
  sessions: DemoSession[]
  memories: number
  files: DemoFiles[]
}

export const DEMO_DAYS: DemoDay[] = [...DAYS_EARLY, ...DAYS_RECENT]
