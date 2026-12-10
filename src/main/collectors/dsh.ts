// DeepSeek Harness 会话采集：~/.dsh/sessions/**/session.v4.jsonl.zstd
// 实测正文帧无法用 Node 解压（可能带字典），仅可靠读取首行 session 元信息
import { promises as fs, readFileSync } from 'fs'
import * as path from 'path'
import { zstdDecompressSync } from 'zlib'
import type { ConversationSlice, TimeRange } from '../../shared/types'
import { walkDir } from '../util'

interface DshMeta {
  type?: string
  version?: number
  id?: string
  createdAt?: number
  cwd?: string
  agentPreset?: string
}

export async function collectDsh(paths: string[], range: TimeRange): Promise<ConversationSlice[]> {
  const out: ConversationSlice[] = []
  for (const root of paths) {
    const files = await walkDir(root, { exts: ['zstd', 'zst'], maxFiles: 1000, timeBudgetMs: 5000 })
    for (const f of files) {
      if (f.mtime < range.start) continue
      let meta: DshMeta | null = null
      try {
        const buf = readFileSync(f.path)
        const text = zstdDecompressSync(buf).toString('utf8')
        meta = JSON.parse(text.split('\n')[0]) as DshMeta
      } catch {
        continue
      }
      if (!meta) continue
      const createdAt = typeof meta.createdAt === 'number' ? meta.createdAt : f.mtime
      const inRange = createdAt >= range.start && createdAt < range.end
      const mtimeInRange = f.mtime >= range.start && f.mtime < range.end
      if (!inRange && !mtimeInRange) continue
      out.push({
        agent: 'dsh',
        agentLabel: 'DeepSeek Harness',
        id: meta.id || path.basename(path.dirname(f.path)),
        title: `DeepSeek Harness 会话${meta.agentPreset ? `（${meta.agentPreset}）` : ''}`,
        project: meta.cwd,
        start: createdAt,
        end: f.mtime,
        turns: [],
        memory: [],
        source: f.path,
        metaOnly: true
      })
    }
  }
  return out
}
