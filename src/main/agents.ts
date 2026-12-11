// AI Agent 数据源定义与自动探测（“一键配置对话地址”）
import { promises as fs } from 'fs'
import * as path from 'path'
import { AGENT_LABELS, type AgentId, type AgentScan, type BuiltinAgentId, type CustomAgentSetting, type Settings } from '../shared/types'

export const TRAE_EXPORT_NOTICE =
  'Trae 的聊天数据库是加密的，每日迹无法直接读取。请在 Trae 中手动导出聊天记录（另存为 .md / .txt / .jsonl 均可）放入一个新建文件夹，然后将该文件夹的地址填入上方。'

export interface AgentDef {
  id: Exclude<BuiltinAgentId, 'custom'>
  label: string
  /** 常见安装位置候选（按优先级），支持 ~ 展开 */
  candidates: (home: string) => string[]
  /** 原生对话内容加密、无法直接读取的 Agent：允许填写手动导出目录 */
  encrypted?: boolean
  notice?: string
}

export const AGENT_DEFS: AgentDef[] = [
  {
    id: 'trae',
    label: AGENT_LABELS.trae,
    // 原生对话数据库经 SQLCipher 加密，不能自动读取；改由用户填入手动导出聊天记录的文件夹
    candidates: () => [],
    encrypted: true,
    notice: TRAE_EXPORT_NOTICE
  },
  {
    id: 'codex',
    label: AGENT_LABELS.codex,
    candidates: (h) => [path.join(h, '.codex', 'sessions')]
  },
  {
    id: 'antigravity',
    label: AGENT_LABELS.antigravity,
    candidates: (h) => [
      path.join(h, '.gemini', 'antigravity'),
      'D:\\APP\\Antigravity-Data\\AgentData'
    ]
  },
  {
    id: 'dsh',
    label: AGENT_LABELS.dsh,
    candidates: (h) => [path.join(h, '.dsh', 'sessions')]
  },
  {
    id: 'kimi',
    label: AGENT_LABELS.kimi,
    candidates: (h) => [
      path.join(h, '.kimi-code', 'sessions'),
      path.join(h, '.kimi-code'),
      path.join(h, 'KimiData', 'kimi'),
      'D:\\KimiData\\kimi'
    ]
  },
  {
    id: 'claude',
    label: AGENT_LABELS.claude,
    candidates: (h) => [path.join(h, '.claude', 'projects')]
  }
]

async function exists(p: string): Promise<boolean> {
  try {
    const st = await fs.stat(p)
    return st.isDirectory()
  } catch {
    return false
  }
}

/** 快速估算某个目录下的会话数量（不解析内容） */
async function countConversations(id: AgentId, dir: string, isCustom = false): Promise<number> {
  let count = 0
  const seen = new Set<string>()
  const isDocBased = isCustom || id === 'trae' || id === 'custom'
  async function rec(d: string, depth: number): Promise<void> {
    if (depth > 6 || count > 2000) return
    let entries: import('fs').Dirent[]
    try {
      entries = await fs.readdir(d, { withFileTypes: true })
    } catch {
      return
    }
    for (const e of entries) {
      const p = path.join(d, e.name)
      if (e.isDirectory()) await rec(p, depth + 1)
      else if (e.isFile()) {
        const n = e.name.toLowerCase()
        const hit =
          (isDocBased && (n.endsWith('.jsonl') || n.endsWith('.md') || n.endsWith('.markdown') || n.endsWith('.txt'))) ||
          (id === 'codex' && (n.endsWith('.jsonl') || n.endsWith('.jsonl.zst') || n.endsWith('.jsonl.zstd'))) ||
          (id === 'antigravity' && n.endsWith('.db') && d.includes('conversations')) ||
          (id === 'dsh' && n.endsWith('.jsonl.zstd')) ||
          (id === 'kimi' && (n.endsWith('.jsonl') || n === 'session.json')) ||
          (id === 'claude' && n.endsWith('.jsonl'))
        if (hit && !seen.has(p)) {
          seen.add(p)
          count++
        }
      }
    }
  }
  await rec(dir, 0)
  return count
}

/** 兼容旧版单条 agents.custom 配置，迁移为 customAgents 列表 */
function resolveCustomAgents(settings: Settings): CustomAgentSetting[] {
  if (Array.isArray(settings.customAgents)) return settings.customAgents
  const legacy = settings.agents.custom
  if (legacy?.paths?.length) {
    return [{ id: 'custom-legacy', name: AGENT_LABELS.custom, enabled: legacy.enabled, paths: legacy.paths }]
  }
  return []
}

/** 探测所有 Agent：返回每个 Agent 的候选路径命中情况与状态 */
export async function detectAgents(settings: Settings): Promise<AgentScan[]> {
  const home = process.env.USERPROFILE || process.env.HOME || ''
  const out: AgentScan[] = []
  for (const def of AGENT_DEFS) {
    const setting = settings.agents[def.id]
    let paths = setting?.paths?.length ? setting.paths : []
    // 未显式配置时，自动采用命中的候选路径（加密 Agent 需由用户填手动导出目录）
    if (!paths.length && !def.encrypted) {
      for (const c of def.candidates(home)) {
        if (await exists(c)) {
          paths = [c]
          break
        }
      }
    }
    let found = false
    for (const p of paths) {
      if (await exists(p)) {
        found = true
        break
      }
    }
    let conversations = 0
    if (found) {
      for (const p of paths) {
        if (await exists(p)) conversations += await countConversations(def.id, p)
      }
    }
    out.push({
      id: def.id,
      label: def.label,
      enabled: setting?.enabled ?? found,
      paths,
      found,
      conversations,
      ...(def.encrypted ? { encrypted: true, notice: def.notice } : {})
    })
  }
  // 用户手动添加的自定义 AI 工具
  for (const c of resolveCustomAgents(settings)) {
    let found = false
    let conversations = 0
    for (const p of c.paths) {
      if (await exists(p)) {
        found = true
        conversations += await countConversations(c.id, p, true)
      }
    }
    out.push({
      id: c.id,
      label: c.name || '未命名 AI 工具',
      enabled: c.enabled,
      paths: c.paths,
      found,
      conversations,
      isCustom: true
    })
  }
  return out
}

/** 一键应用探测结果：命中的内置非加密 Agent 全部启用 */
export function applyDetected(
  settings: Settings,
  scans: AgentScan[]
): Settings {
  const agents = { ...settings.agents }
  for (const s of scans) {
    if (s.isCustom || s.id === 'custom' || s.encrypted) continue
    const id = s.id as BuiltinAgentId
    agents[id] = {
      enabled: s.found,
      paths: s.found ? s.paths : agents[id]?.paths ?? []
    }
  }
  return { ...settings, agents }
}
