// 极简 JSON 持久化（无需原生依赖）
import { promises as fs, readFileSync } from 'fs'
import * as path from 'path'

export class JsonStore<T> {
  private cache: T | null = null
  constructor(
    private dir: string,
    private name: string,
    private defaultValue: T
  ) {}

  private file(): string {
    return path.join(this.dir, `${this.name}.json`)
  }

  async load(): Promise<T> {
    if (this.cache) return this.cache
    try {
      const text = await fs.readFile(this.file(), 'utf8')
      this.cache = JSON.parse(text) as T
    } catch {
      this.cache = this.defaultValue
    }
    return this.cache
  }

  get(): T {
    if (this.cache) return this.cache
    try {
      const text = readFileSync(this.file(), 'utf8')
      this.cache = JSON.parse(text) as T
    } catch {
      this.cache = this.defaultValue
    }
    return this.cache
  }

  async save(data: T): Promise<void> {
    this.cache = data
    await fs.mkdir(this.dir, { recursive: true })
    const tmp = this.file() + '.tmp'
    await fs.writeFile(tmp, JSON.stringify(data, null, 2), 'utf8')
    await fs.rename(tmp, this.file())
  }

  async update(fn: (data: T) => T): Promise<T> {
    const current = await this.load()
    const next = fn(current)
    await this.save(next)
    return next
  }
}
