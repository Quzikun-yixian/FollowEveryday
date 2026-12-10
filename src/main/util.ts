// 主进程通用工具：日期、裁剪、子进程、目录遍历
import { execFile } from 'child_process'
import { promises as fs } from 'fs'
import * as path from 'path'
import type { TimeRange } from '../shared/types'

export function fmtDate(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/** 该日期是当年的第几天（报纸期数用） */
export function dayOfYear(dateStr: string): number {
  const d = parseDate(dateStr)
  const start = new Date(d.getFullYear(), 0, 0)
  return Math.floor((d.getTime() - start.getTime()) / 86_400_000)
}

export function parseDate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function addDays(d: Date, n: number): Date {
  const r = new Date(d)
  r.setDate(r.getDate() + n)
  return r
}

/** 某个“日子”（YYYY-MM-DD）对应的时间范围，支持自定义起始小时 */
export function dayRange(dateStr: string, startHour = 0): TimeRange {
  const d = parseDate(dateStr)
  const start = new Date(d)
  start.setHours(startHour, 0, 0, 0)
  const end = new Date(start)
  end.setDate(end.getDate() + 1)
  return { start: start.getTime(), end: end.getTime() }
}

export function fmtTime(ts: number): string {
  const d = new Date(ts)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export function fmtDateTime(ts: number): string {
  const d = new Date(ts)
  return `${fmtDate(d)} ${fmtTime(ts)}`
}

/** 头尾保留式裁剪 */
export function clip(text: string, max: number): string {
  if (!text) return ''
  const t = String(text).trim()
  if (t.length <= max) return t
  const head = Math.floor(max * 0.7)
  const tail = max - head
  return t.slice(0, head) + `\n…（中间省略 ${t.length - max} 字）…\n` + t.slice(-tail)
}

export function run(cmd: string, args: string[], cwd?: string, timeout = 15000): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(
      cmd,
      args,
      { cwd, timeout, maxBuffer: 32 * 1024 * 1024, windowsHide: true, encoding: 'utf8' },
      (err, stdout) => {
        if (err) reject(err)
        else resolve(String(stdout))
      }
    )
  })
}

const SKIP_DIRS = new Set([
  'node_modules', '.git', 'dist', 'build', 'out', 'target', '__pycache__',
  '.venv', 'venv', '.next', '.nuxt', 'coverage', 'DerivedData', '.idea',
  '.gradle', '.mvn', 'vendor_imports', '$RECYCLE.BIN', 'System Volume Information'
])

const SKIP_EXT = new Set([
  'png', 'jpg', 'jpeg', 'gif', 'webp', 'ico', 'bmp', 'mp4', 'mp3', 'wav', 'avi', 'mov',
  'zip', 'rar', '7z', 'tar', 'gz', 'exe', 'dll', 'so', 'dylib', 'bin', 'obj', 'o',
  'pyc', 'class', 'pdf', 'psd', 'ai', 'skp', 'sldprt', 'sldasm', 'slddrw', 'zst', 'zstd'
])

export interface WalkOptions {
  maxFiles?: number
  maxDepth?: number
  timeBudgetMs?: number
  skipDirs?: Set<string>
  skipDotDirs?: boolean
  exts?: string[]
}

export interface WalkEntry {
  path: string
  mtime: number
  ctime: number
  size: number
  isFile: boolean
}

/** 递归遍历目录（带预算限制） */
export async function walkDir(root: string, opts: WalkOptions = {}): Promise<WalkEntry[]> {
  const maxFiles = opts.maxFiles ?? 8000
  const maxDepth = opts.maxDepth ?? 12
  const budget = opts.timeBudgetMs ?? 5000
  const skipDirs = opts.skipDirs ?? SKIP_DIRS
  const deadline = Date.now() + budget
  const out: WalkEntry[] = []

  async function rec(dir: string, depth: number): Promise<void> {
    if (out.length >= maxFiles || depth > maxDepth || Date.now() > deadline) return
    let entries: import('fs').Dirent[]
    try {
      entries = await fs.readdir(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const e of entries) {
      if (out.length >= maxFiles || Date.now() > deadline) return
      const p = path.join(dir, e.name)
      if (e.isDirectory()) {
        if (skipDirs.has(e.name)) continue
        if (opts.skipDotDirs && e.name.startsWith('.')) continue
        await rec(p, depth + 1)
      } else if (e.isFile()) {
        if (opts.exts) {
          const ext = path.extname(e.name).slice(1).toLowerCase()
          if (!opts.exts.includes(ext)) continue
        }
        try {
          const st = await fs.stat(p)
          out.push({ path: p, mtime: st.mtimeMs, ctime: st.ctimeMs, size: st.size, isFile: true })
        } catch {
          /* 文件可能已被删除 */
        }
      }
    }
  }
  await rec(root, 0)
  return out
}

export function isCodeFile(name: string): boolean {
  const ext = path.extname(name).slice(1).toLowerCase()
  if (!ext) return false
  return !SKIP_EXT.has(ext)
}

export function relPath(root: string, full: string): string {
  return path.relative(root, full) || path.basename(full)
}

export function safeJson<T>(text: string): T | null {
  try {
    return JSON.parse(text) as T
  } catch {
    return null
  }
}

/** 从模型输出中鲁棒地提取 JSON 对象 */
export function extractJson(text: string): Record<string, unknown> | null {
  if (!text) return null
  let t = text.trim()
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i)
  if (fence) t = fence[1].trim()
  const s = t.indexOf('{')
  const e = t.lastIndexOf('}')
  if (s === -1 || e === -1 || e <= s) return null
  try {
    return JSON.parse(t.slice(s, e + 1)) as Record<string, unknown>
  } catch {
    return null
  }
}
