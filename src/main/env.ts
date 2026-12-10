// 读取项目根目录的 .env（用于首次种子化 API 配置；打包后以设置界面为准）
import { promises as fs } from 'fs'
import * as path from 'path'

export interface EnvConfig {
  apiKey?: string
  baseUrl?: string
  model?: string
}

export async function loadEnv(): Promise<EnvConfig> {
  // 开发态：process.cwd() 即项目根；打包态：可执行文件同级
  const candidates = [path.resolve(process.cwd(), '.env'), path.resolve(process.resourcesPath ?? '', '.env')]
  for (const file of candidates) {
    try {
      const text = await fs.readFile(file, 'utf8')
      const out: EnvConfig = {}
      for (const line of text.split(/\r?\n/)) {
        const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
        if (!m) continue
        const key = m[1]
        let val = m[2].replace(/^["']|["']$/g, '')
        if (key === 'GLM_API_KEY') out.apiKey = val
        else if (key === 'GLM_BASE_URL') out.baseUrl = val
        else if (key === 'GLM_MODEL') out.model = val
      }
      if (out.apiKey || out.baseUrl) return out
    } catch {
      /* 尝试下一个候选 */
    }
  }
  return {}
}
