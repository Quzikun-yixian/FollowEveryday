// Antigravity 会话采集：读取 conversation_summaries.db（SQLite）
// - conversation_summaries：会话元信息（标题/工作区/时间）
// - conversations_fts：分块全文（user_body / agent_body）
import { DatabaseSync } from 'node:sqlite'
import { promises as fs, readFileSync, writeFileSync, mkdtempSync } from 'fs'
import * as os from 'os'
import * as path from 'path'
import type { ConversationSlice, TimeRange, Turn } from '../../shared/types'

/** 解析 Antigravity 的时间字符串：2026-12-02 07:04:02.6495562+00:00 */
export function parseAgyTime(s: unknown): number {
  if (typeof s !== 'string' || !s) return 0
  const m = s.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})(?:\.(\d+))?\s*(.*)$/)
  if (!m) {
    const t = Date.parse(s)
    return Number.isFinite(t) ? t : 0
  }
  const frac = (m[3] || '').slice(0, 3).padEnd(3, '0')
  let tz = (m[4] || '+00:00').trim()
  if (!tz) tz = '+00:00'
  const t = Date.parse(`${m[1]}T${m[2]}.${frac}${tz}`)
  return Number.isFinite(t) ? t : 0
}

function workspaceToPath(uris: unknown): string | undefined {
  if (typeof uris !== 'string' || !uris.trim()) return undefined
  try {
    const arr = JSON.parse(uris) as string[]
    const first = arr.find((u) => u.startsWith('file://'))
    if (!first) return undefined
    let p = decodeURIComponent(first.replace(/^file:\/\/\/?/, ''))
    if (/^[a-zA-Z]:/.test(p)) p = p[0].toUpperCase() + p.slice(1)
    return p
  } catch {
    return undefined
  }
}

function openDb(dbPath: string): DatabaseSync {
  try {
    return new DatabaseSync(dbPath, { readOnly: true })
  } catch {
    // 数据库被占用时，复制后读取
    const tmp = mkdtempSync(path.join(os.tmpdir(), 'fed-agy-'))
    const dst = path.join(tmp, 'db.sqlite')
    writeFileSync(dst, readFileSync(dbPath))
    for (const ext of ['-wal', '-shm']) {
      try {
        writeFileSync(dst + ext, readFileSync(dbPath + ext))
      } catch {
        /* 无 wal/shm */
      }
    }
    return new DatabaseSync(dst, { readOnly: true })
  }
}

interface SummaryRow {
  conversation_id: string
  title?: string
  preview?: string
  step_count?: number
  last_modified_time?: string
  last_user_input_time?: string
  workspace_uris?: string
}

interface FtsRow {
  chunk_index: number
  user_body?: string | null
  agent_body?: string | null
  last_step_created_at?: number | string | bigint | null
}

export function collectAntigravity(paths: string[], range: TimeRange): ConversationSlice[] {
  const out: ConversationSlice[] = []
  const seen = new Set<string>()
  for (const root of paths) {
    const dbPath = path.join(root, 'conversation_summaries.db')
    let db: DatabaseSync
    try {
      db = openDb(dbPath)
    } catch {
      continue
    }
    try {
      const summaries = db
        .prepare(
          `SELECT conversation_id, title, preview, step_count, last_modified_time, last_user_input_time, workspace_uris
           FROM conversation_summaries`
        )
        .all() as unknown as SummaryRow[]

      const ftsStmt = db.prepare(
        `SELECT chunk_index, user_body, agent_body, CAST(last_step_created_at AS TEXT) AS last_step_created_at
         FROM conversations_fts WHERE conversation_id = ? ORDER BY chunk_index`
      )

      for (const row of summaries) {
        if (!row.conversation_id || seen.has(row.conversation_id)) continue
        const modified = parseAgyTime(row.last_modified_time)
        const lastInput = parseAgyTime(row.last_user_input_time)
        const inRange = (t: number) => t >= range.start && t < range.end
        if (!inRange(modified) && !inRange(lastInput)) continue

        const chunks = ftsStmt.all(row.conversation_id) as unknown as FtsRow[]
        const turns: Turn[] = []
        let chunkInRange = false
        for (const c of chunks) {
          if (c.chunk_index < 0) continue
          const raw = c.last_step_created_at
          const cat =
            typeof raw === 'string'
              ? Number(raw) / 1e6
              : typeof raw === 'bigint'
                ? Number(raw) / 1e6
                : typeof raw === 'number'
                  ? raw / 1e6
                  : 0
          const cInRange = cat >= range.start && cat < range.end
          if (cInRange) chunkInRange = true
          if (!cInRange && chunks.length > 3) continue // 长会话只取相关分块
          const user = (c.user_body || '').trim()
          const agent = (c.agent_body || '').trim()
          if (user) {
            for (const msg of user.split('\n').map((s) => s.trim()).filter(Boolean)) {
              turns.push({ role: 'user', text: msg, at: cat || undefined })
            }
          }
          if (agent) turns.push({ role: 'assistant', text: agent, at: cat || undefined })
        }
        if (turns.length === 0 && !chunkInRange) {
          const preview = (row.preview || '').trim()
          if (!preview) continue
          turns.push({ role: 'user', text: preview })
        }
        seen.add(row.conversation_id)
        out.push({
          agent: 'antigravity',
          agentLabel: 'Antigravity',
          id: row.conversation_id,
          title: (row.title || turns.find((t) => t.role === 'user')?.text || 'Antigravity 会话').slice(0, 80),
          project: workspaceToPath(row.workspace_uris),
          start: lastInput || modified,
          end: modified,
          turns,
          memory: [],
          source: dbPath
        })
      }
    } finally {
      db.close()
    }
  }
  return out
}
