// 关联文件夹的变化采集：mtime 扫描 + git 历史
import { promises as fs } from 'fs'
import * as path from 'path'
import type { CommitInfo, ExtCount, FileInfo, Project, ProjectFileStats, TimeRange } from '../../shared/types'
import { fmtDateTime, isCodeFile, relPath, run, walkDir } from '../util'

export async function detectGit(dir: string): Promise<boolean> {
  try {
    const out = await run('git', ['-C', dir, 'rev-parse', '--is-inside-work-tree'], dir, 8000)
    return out.trim() === 'true'
  } catch {
    return false
  }
}

interface NumStat {
  files: number
}

/** 解析 git log --numstat 输出 */
function parseGitLog(text: string): CommitInfo[] {
  const commits: CommitInfo[] = []
  let current: CommitInfo | null = null
  for (const line of text.split('\n')) {
    if (line.startsWith('@@COMMIT@@')) {
      const [, hash, timeStr, message] = line.split('\u001f')
      current = { hash: hash.slice(0, 8), time: Date.parse(timeStr), message, files: 0 }
      commits.push(current)
    } else if (current && /^\d+\t\d+\t/.test(line)) {
      current.files++
    }
  }
  return commits.filter((c) => Number.isFinite(c.time))
}

export async function collectProjectFiles(
  project: Project,
  range: TimeRange,
  quick = false
): Promise<ProjectFileStats> {
  const stats: ProjectFileStats = {
    projectId: project.id,
    name: project.name,
    path: project.path,
    isGit: project.isGit,
    created: 0,
    modified: 0,
    deleted: 0,
    uncommitted: 0,
    commits: [],
    files: [],
    byExt: []
  }

  // ---- git 提交历史 ----
  if (project.isGit) {
    try {
      const since = new Date(range.start).toISOString()
      const until = new Date(range.end).toISOString()
      const log = await run(
        'git',
        [
          '-C', project.path, 'log',
          `--since=${since}`, `--until=${until}`,
          '--date=iso-strict',
          '--pretty=format:@@COMMIT@@%H%x1f%ad%x1f%s',
          '--numstat',
          '-200'
        ],
        project.path,
        20000
      )
      stats.commits = parseGitLog(log)
    } catch {
      /* 非 git 或无提交 */
    }
    try {
      const status = await run('git', ['-C', project.path, 'status', '--porcelain=v1'], project.path, 15000)
      const lines = status.split('\n').filter(Boolean)
      stats.uncommitted = lines.length
      stats.deleted = lines.filter((l) => /^\s?D/.test(l)).length
    } catch {
      /* ignore */
    }
  }

  // ---- 文件系统扫描（mtime） ----
  try {
    const entries = await walkDir(project.path, {
      maxFiles: quick ? 2500 : 10000,
      timeBudgetMs: quick ? 2500 : 6000,
      skipDotDirs: true
    })
    const files: FileInfo[] = []
    const extMap = new Map<string, number>()
    for (const e of entries) {
      const ext = path.extname(e.path).slice(1).toLowerCase() || '无后缀'
      if (!isCodeFile(e.path)) continue
      const created = e.ctime >= range.start && e.ctime < range.end
      const modified = e.mtime >= range.start && e.mtime < range.end
      if (!created && !modified) continue
      if (created) stats.created++
      else stats.modified++
      extMap.set(ext, (extMap.get(ext) || 0) + 1)
      files.push({
        path: relPath(project.path, e.path),
        ext,
        mtime: e.mtime,
        size: e.size,
        change: created ? 'created' : 'modified'
      })
    }
    files.sort((a, b) => b.mtime - a.mtime)
    stats.files = files.slice(0, 80)
    stats.byExt = [...extMap.entries()]
      .map(([ext, count]) => ({ ext, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10)
  } catch (e) {
    stats.error = e instanceof Error ? e.message : String(e)
  }
  return stats
}

/** 项目卡片用的轻量活动预览（仅统计，不列文件） */
export async function projectActivity(project: Project, range: TimeRange): Promise<ProjectFileStats> {
  const s = await collectProjectFiles(project, range, true)
  return s
}

export function commitLabel(c: CommitInfo): string {
  return `[${fmtDateTime(c.time)}] ${c.message}（${c.files} 个文件）`
}
