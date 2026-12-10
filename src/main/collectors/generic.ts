// 通用 JSONL 会话解析（Kimi / Claude Code / 自定义目录共用）
// 兼容多种常见行格式：
//   { role, content }
//   { type: 'user'|'assistant', message: { role, content } }
//   { type: 'message', message: { role, content }, timestamp }
import { promises as fs, readFileSync } from 'fs'
import * as path from 'path'
import type { ConversationSlice, TimeRange, Turn } from '../../shared/types'
import { walkDir } from '../util'

export interface GenericParseOptions {
  agent: 'kimi' | 'claude' | 'custom'
  agentLabel: string
  /** 是否按行内 timestamp 过滤（自定义目录可能无时间戳，改用文件 mtime） */
  trustLineTime: boolean
}

function textOf(content: unknown): string {
  if (typeof content === 'string') return content
  if (Array.isArray(content)) {
    return content
      .map((c) => {
        if (typeof c === 'string') return c
        if (c && typeof c === 'object') {
          const o = c as { type?: string; text?: string }
          if (o.type === 'text' && typeof o.text === 'string') return o.text
        }
        return ''
      })
      .filter(Boolean)
      .join('\n')
  }
  return ''
}

interface ParsedLine {
  role?: string
  text: string
  at?: number
}

function parseLine(line: string): ParsedLine | null {
  let obj: Record<string, unknown>
  try {
    obj = JSON.parse(line) as Record<string, unknown>
  } catch {
    return null
  }
  if (!obj || typeof obj !== 'object') return null

  // Claude Code 风格
  const msg = obj.message as { role?: string; content?: unknown } | undefined
  const ts = typeof obj.timestamp === 'string' ? Date.parse(obj.timestamp) : NaN
  const at = Number.isFinite(ts) ? ts : undefined

  if (msg && typeof msg === 'object') {
    const role = (msg.role as string) || (obj.type as string)
    if (role === 'user' || role === 'assistant') {
      const text = textOf(msg.content).trim()
      if (!text) return null
      // 过滤工具结果、系统注入
      if (text.startsWith('<tool_use') || text.startsWith('<system-reminder') || text.startsWith('Caveat:')) return null
      return { role, text, at }
    }
    return null
  }

  // 通用风格
  const role = (obj.role as string) || (obj.type as string)
  if (role === 'user' || role === 'assistant') {
    const raw = obj.content ?? obj.message ?? obj.text
    const text = textOf(raw).trim()
    if (!text) return null
    return { role, text, at }
  }
  return null
}

export async function collectGeneric(
  paths: string[],
  range: TimeRange,
  opts: GenericParseOptions
): Promise<ConversationSlice[]> {
  const out: ConversationSlice[] = []
  for (const root of paths) {
    const files = await walkDir(root, { exts: ['jsonl'], maxFiles: 2000, timeBudgetMs: 6000 })
    for (const f of files) {
      if (f.mtime < range.start) continue
      let text: string
      try {
        text = readFileSync(f.path, 'utf8')
      } catch {
        continue
      }
      if (text.length > 60 * 1024 * 1024) continue
      const turns: Turn[] = []
      let cwd: string | undefined
      let firstUser = ''
      let firstAt: number | undefined
      let lastAt: number | undefined
      let lineInRange = false
      for (const line of text.split('\n')) {
        if (!line.trim()) continue
        // 捕获 cwd（Claude Code 每行都带）
        if (!cwd && line.includes('"cwd"')) {
          const m = line.match(/"cwd"\s*:\s*"((?:[^"\\]|\\.)*)"/)
          if (m) {
            try {
              cwd = JSON.parse(`"${m[1]}"`) as string
            } catch {
              /* ignore */
            }
          }
        }
        const p = parseLine(line)
        if (!p) continue
        if (p.role === 'user' && !firstUser) firstUser = p.text
        if (p.at !== undefined) {
          if (firstAt === undefined) firstAt = p.at
          lastAt = p.at
          if (p.at >= range.start && p.at < range.end) lineInRange = true
        }
        turns.push({ role: p.role as 'user' | 'assistant', text: p.text, at: p.at })
      }
      if (turns.length === 0) continue
      const fileInRange = f.mtime >= range.start && f.mtime < range.end
      const ok = opts.trustLineTime ? lineInRange : lineInRange || fileInRange
      if (!ok) continue
      const kept =
        opts.trustLineTime && lineInRange
          ? turns.filter((t) => t.at === undefined || (t.at >= range.start - 30 * 60_000 && t.at < range.end + 30 * 60_000))
          : turns
      out.push({
        agent: opts.agent,
        agentLabel: opts.agentLabel,
        id: path.basename(f.path),
        title: (firstUser || path.basename(f.path)).slice(0, 80),
        project: cwd,
        start: firstAt ?? f.mtime,
        end: lastAt ?? f.mtime,
        turns: kept,
        memory: [],
        source: f.path
      })
    }
  }
  return out
}
