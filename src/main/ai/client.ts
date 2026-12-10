// OpenAI 兼容的 Chat 客户端（GLM Coding Plan 端点 / 任意兼容端点）
import type { AISettings } from '../../shared/types'

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export interface StreamOptions {
  ai: AISettings
  messages: ChatMessage[]
  onToken?: (token: string) => void
  signal?: AbortSignal
  timeoutMs?: number
}

function endpoint(baseUrl: string): string {
  const b = baseUrl.replace(/\/+$/, '')
  return b.endsWith('/chat/completions') ? b : `${b}/chat/completions`
}

export class AIError extends Error {
  constructor(message: string, public status?: number) {
    super(message)
  }
}

export async function streamChat(opts: StreamOptions): Promise<string> {
  const { ai, messages, onToken } = opts
  const timeout = AbortSignal.timeout(opts.timeoutMs ?? 300_000)
  const signal = opts.signal ? AbortSignal.any([opts.signal, timeout]) : timeout

  let res: Response
  try {
    res = await fetch(endpoint(ai.baseUrl), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${ai.apiKey}`
      },
      body: JSON.stringify({
        model: ai.model,
        messages,
        stream: true,
        temperature: ai.temperature ?? 0.7
      }),
      signal
    })
  } catch (e) {
    throw new AIError(`网络请求失败：${e instanceof Error ? e.message : String(e)}`)
  }

  if (!res.ok) {
    let detail = ''
    try {
      detail = await res.text()
    } catch {
      /* ignore */
    }
    let msg = detail
    try {
      const j = JSON.parse(detail) as { error?: { message?: string } | string; message?: string }
      msg = (typeof j.error === 'object' ? j.error?.message : (j.error as string)) || j.message || detail
    } catch {
      /* 保留原文 */
    }
    throw new AIError(`AI 接口返回 ${res.status}：${msg.slice(0, 500)}`, res.status)
  }

  const contentType = res.headers.get('content-type') || ''
  // 某些网关不支持流式，直接返回 JSON
  if (!contentType.includes('event-stream')) {
    const text = await res.text()
    try {
      const j = JSON.parse(text) as { choices?: { message?: { content?: string } }[] }
      const content = j.choices?.[0]?.message?.content ?? ''
      onToken?.(content)
      return content
    } catch {
      throw new AIError(`无法解析 AI 响应：${text.slice(0, 300)}`)
    }
  }

  const reader = res.body?.getReader()
  if (!reader) throw new AIError('AI 响应无内容')
  const decoder = new TextDecoder('utf-8')
  let buffer = ''
  let full = ''
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop() ?? ''
      for (const line of lines) {
        const s = line.trim()
        if (!s.startsWith('data:')) continue
        const payload = s.slice(5).trim()
        if (!payload || payload === '[DONE]') continue
        try {
          const j = JSON.parse(payload) as { choices?: { delta?: { content?: string } }[] }
          const delta = j.choices?.[0]?.delta?.content
          if (delta) {
            full += delta
            onToken?.(delta)
          }
        } catch {
          /* 忽略损坏的分片 */
        }
      }
    }
  } finally {
    reader.releaseLock()
  }
  if (!full.trim()) throw new AIError('AI 返回了空内容，请检查模型名称或 API 配置')
  return full
}

export async function chatOnce(
  ai: AISettings,
  messages: ChatMessage[],
  timeoutMs = 180_000
): Promise<string> {
  return streamChat({ ai, messages, timeoutMs })
}

export async function testConnection(ai: AISettings): Promise<{ ok: boolean; message: string; model?: string }> {
  try {
    const text = await chatOnce(
      { ...ai, temperature: 0 },
      [{ role: 'user', content: '请只回复两个字：连通' }],
      60_000
    )
    return { ok: true, message: `连接成功，模型 ${ai.model} 已响应：${text.slice(0, 20)}`, model: ai.model }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    return { ok: false, message: msg }
  }
}
