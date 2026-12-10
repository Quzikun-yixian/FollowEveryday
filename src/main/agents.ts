// AI Agent 数据源定义与自动探测（“一键配置对话地址”）
import { promises as fs } from 'fs'
import * as path from 'path'
import { AGENT_LABELS, type AgentId, type AgentScan, type Settings } from '../shared/types'

export interface AgentDef {
  id: AgentId
  label: string
  /** 常见安装位置候选（按优先级），支持 ~ 展开 */
  candidates: (home: string) => string[]
  /** 对话内容加密、无法读取的 Agent：只做检测与告知，不采集 */
  encrypted?: boolean
  notice?: string
}

export const AGENT_DEFS: AgentDef[] = [
  {
    id: 'trae',
    label: AGENT_LABELS.trae,
    // 仅用于检测安装；对话数据库经 SQLCipher 加密，无法读取
    candidates: (h) => [path.join(h, '.trae-cn'), path.join(h, '.trae'), 'D:\\APP\\TRAE-Data\\Profile'],
    encrypted: true,
    notice:
      'Trae 的聊天数据库是加密的，每日迹无法直接读取。替代方案：在 Trae 中手动导出聊天记录（另存为 .md / .txt / .jsonl 均可）放入一个新建文件夹，然后在下方「自定义目录」里关联这个文件夹。'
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
async function countConversations(id: AgentId, dir: string): Promise<number> {
  let count = 0
  const seen = new Set<string>()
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
          (id === 'trae' && n.startsWith('session_memory') && n.endsWith('.jsonl')) ||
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

/** 探测所有 Agent：返回每个 Agent 的候选路径命中情况与状态 */
export async function detectAgents(settings: Settings): Promise<AgentScan[]> {
  const home = process.env.USERPROFILE || process.env.HOME || ''
  const out: AgentScan[] = []
  for (const def of AGENT_DEFS) {
    const setting = settings.agents[def.id]
    let paths = setting?.paths?.length ? setting.paths : []
    // 未显式配置时，自动采用命中的候选路径
    if (!paths.length) {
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
    // 加密 Agent：只告知，不启用、不统计会话
    if (def.encrypted) {
      out.push({
        id: def.id,
        label: def.label,
        enabled: false,
        paths: [],
        found,
        conversations: 0,
        encrypted: true,
        notice: def.notice
      })
      continue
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
      conversations
    })
  }
  // 自定义目录
  const custom = settings.agents.custom
  out.push({
    id: 'custom',
    label: AGENT_LABELS.custom,
    enabled: custom?.enabled ?? false,
    paths: custom?.paths ?? [],
    found: (custom?.paths ?? []).length > 0,
    conversations: 0
  })
  return out
}

/** 一键应用探测结果：命中的 Agent 全部启用 */
export function applyDetected(
  settings: Settings,
  scans: AgentScan[]
): Settings {
  const agents = { ...settings.agents }
  for (const s of scans) {
    if (s.id === 'custom' || s.encrypted) continue
    agents[s.id] = {
      enabled: s.found,
      paths: s.found ? s.paths : agents[s.id]?.paths ?? []
    }
  }
  return { ...settings, agents }
}
