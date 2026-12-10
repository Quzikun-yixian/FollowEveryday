// Codex CLI 会话采集：~/.codex/sessions/**/rollout-*.jsonl(.zst)
// 格式：每行 { timestamp, type, payload }，UTC 时间戳
import { promises as fs, readFileSync } from 'fs'
import * as path from 'path'
import { zstdDecompressSync } from 'zlib'
import type { ConversationSlice, TimeRange, Turn } from '../../shared/types'
import { walkDir } from '../util'

interface CodexLine {
  timestamp?: string
  type?: string
  payload?: {
    type?: string
    role?: string
    content?: unknown
    message?: string
    cwd?: string
    [k: string]: unknown
  }
}

function extractText(content: unknown): string {
  if (typeof content === 'string') return content
  if (Array.isArray(content)) {
    return content
      .map((c) => {
        if (typeof c === 'string') return c
        if (c && typeof c === 'object') {
          const text = (c as { text?: string }).text
          return typeof text === 'string' ? text : ''
        }
        return ''
      })
      .filter(Boolean)
      .join('\n')
  }
  return ''
}

const NOISE_PREFIXES = ['<environment_context', '<permissions', '<user_instructions', '<turn_aborted', '## My request for']

export async function collectCodex(paths: string[], range: TimeRange): Promise<ConversationSlice[]> {
  const out: ConversationSlice[] = []
  for (const root of paths) {
    const files = await walkDir(root, {
      exts: ['jsonl', 'zst', 'zstd'],
      maxFiles: 3000,
      timeBudgetMs: 8000
    })
    for (const f of files) {
      // 文件最后修改早于范围起点 → 不可能包含范围内消息
      if (f.mtime < range.start) continue
      let text: string
      try {
        const buf = readFileSync(f.path)
        const lower = f.path.toLowerCase()
        text = lower.endsWith('.zst') || lower.endsWith('.zstd')
          ? zstdDecompressSync(buf).toString('utf8')
          : buf.toString('utf8')
      } catch {
        continue
      }
      if (text.length > 120 * 1024 * 1024) continue
      const lines = text.split('\n')
      const turns: Turn[] = []
      let cwd: string | undefined
      let firstUser = ''
      let firstAt: number | undefined
      let lastAt: number | undefined
      let inRange = false
      for (const line of lines) {
        if (!line.trim()) continue
        let obj: CodexLine
        try {
          obj = JSON.parse(line) as CodexLine
        } catch {
          continue
        }
        const at = obj.timestamp ? Date.parse(obj.timestamp) : NaN
        if (obj.type === 'session_meta' && obj.payload?.cwd) {
          cwd = obj.payload.cwd
        }
        if (obj.type === 'response_item' && obj.payload?.type === 'message') {
          const role = obj.payload.role
          if (role !== 'user' && role !== 'assistant') continue
          const body = extractText(obj.payload.content).trim()
          if (!body) continue
          if (role === 'user' && NOISE_PREFIXES.some((p) => body.startsWith(p))) continue
          if (role === 'user' && body.startsWith('# AGENTS.md')) continue
          if (role === 'user' && !firstUser) firstUser = body
          if (Number.isFinite(at)) {
            if (firstAt === undefined) firstAt = at
            lastAt = at
            if (at >= range.start && at < range.end) inRange = true
          }
          turns.push({ role, text: body, at: Number.isFinite(at) ? at : undefined })
        } else if (obj.type === 'event_msg' && obj.payload?.type === 'user_message') {
          const body = (obj.payload.message ?? '').trim()
          if (!body || NOISE_PREFIXES.some((p) => body.startsWith(p))) continue
          if (!firstUser) firstUser = body
          if (Number.isFinite(at)) {
            if (firstAt === undefined) firstAt = at
            lastAt = at
            if (at >= range.start && at < range.end) inRange = true
          }
          // 避免与 response_item 重复：仅在尚无该时间附近 user 消息时加入
          const dup = turns.some((t) => t.role === 'user' && t.text === body)
          if (!dup) turns.push({ role: 'user', text: body, at: Number.isFinite(at) ? at : undefined })
        }
      }
      if (!inRange || turns.length === 0) continue
      // 只保留范围内的对话（前后各放宽 30 分钟上下文）
      const relaxed = { start: range.start - 30 * 60_000, end: range.end + 30 * 60_000 }
      const kept = turns.filter((t) => t.at === undefined || (t.at >= relaxed.start && t.at < relaxed.end))
      out.push({
        agent: 'codex',
        agentLabel: 'Codex CLI',
        id: path.basename(f.path),
        title: (firstUser || 'Codex 会话').slice(0, 80),
        project: cwd,
        start: firstAt,
        end: lastAt,
        turns: kept,
        memory: [],
        source: f.path
      })
    }
  }
  return out
}
