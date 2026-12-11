import { useEffect, useState } from 'react'
import { version as appVersion } from '../../../../package.json'
import { Bell, CheckCheck, Database, Eye, EyeOff, Loader2, PenLine, PlugZap, Plus, Radar, RefreshCw, Save, Trash2 } from 'lucide-react'
import type { AgentId, AgentScan, AISettings, BuiltinAgentId, CustomAgentSetting } from '../../../shared/types'
import { AGENT_LABELS } from '../../../shared/types'
import { api, isDemo, isDesktop } from '../api'
import { enterDemoMode, exitDemoMode } from '../demoMode'
import { useApp } from '../App'

/** 接口预设：选中后自动填 Base URL 与默认模型，模型名随时可以改 */
const PRESETS = [
  { id: 'coding', label: 'GLM Coding Plan（coding 专用端点）', baseUrl: 'https://open.bigmodel.cn/api/coding/paas/v4', model: 'glm-4.6' },
  { id: 'standard', label: 'GLM 标准端点（按量付费 key）', baseUrl: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-4.6' },
  { id: 'doubao', label: '豆包 · 火山方舟', baseUrl: 'https://ark.cn-beijing.volces.com/api/v3', model: 'doubao-seed-1-6-flash-250615' },
  { id: 'deepseek', label: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
  { id: 'kimi', label: 'Kimi（月之暗面）', baseUrl: 'https://api.moonshot.cn/v1', model: 'kimi-k2-0905-preview' },
  { id: 'custom', label: '自定义（任意 OpenAI 兼容接口）', baseUrl: '', model: '' }
]

/** 各预设的默认模型：只有当前模型为空、或仍是别家预设的默认值时，切换预设才跟着换 */
const PRESET_MODELS = new Set(PRESETS.map((p) => p.model).filter(Boolean))

export default function Settings() {
  const { appState, refresh, toast } = useApp()
  const s = appState?.settings

  const [ai, setAi] = useState<AISettings>(s?.ai ?? { baseUrl: '', apiKey: '', model: '', temperature: 0.7 })
  const [showKey, setShowKey] = useState(false)
  const [dayStartHour, setDayStartHour] = useState(s?.dayStartHour ?? 0)
  const [reminder, setReminder] = useState(s?.reminder ?? { enabled: true, time: '21:30' })
  const [scans, setScans] = useState<AgentScan[] | null>(null)
  const [testing, setTesting] = useState(false)
  const [saving, setSaving] = useState(false)
  const [detecting, setDetecting] = useState(false)
  const [addingTool, setAddingTool] = useState(false)
  const [newToolName, setNewToolName] = useState('')
  const [newToolPath, setNewToolPath] = useState('')

  // ---- 提示词自定义 ----
  type PromptDefaults = { system: string; templates: Record<string, string> }
  const [promptDefaults, setPromptDefaults] = useState<PromptDefaults | null>(null)
  const [promptOverrides, setPromptOverrides] = useState<{ system?: string; templates?: Record<string, string> }>({})
  const [promptKey, setPromptKey] = useState('system')

  useEffect(() => {
    if (s) {
      setAi(s.ai)
      setDayStartHour(s.dayStartHour)
      setReminder(s.reminder)
      setPromptOverrides(s.promptOverrides ?? {})
    }
  }, [s])

  useEffect(() => {
    api.getPromptDefaults().then(setPromptDefaults).catch(() => undefined)
  }, [])

  useEffect(() => {
    detect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function detect(): Promise<void> {
    setDetecting(true)
    try {
      setScans(await api.detectAgents())
    } finally {
      setDetecting(false)
    }
  }

  const preset = PRESETS.find((p) => p.id !== 'custom' && p.baseUrl === ai.baseUrl)?.id ?? 'custom'

  function applyPreset(id: string): void {
    const p = PRESETS.find((x) => x.id === id)
    if (!p) return
    setAi((a) => {
      const next = { ...a, baseUrl: p.baseUrl || a.baseUrl }
      if (p.model && (!a.model.trim() || PRESET_MODELS.has(a.model.trim()))) next.model = p.model
      return next
    })
  }

  async function test(): Promise<void> {
    setTesting(true)
    try {
      const r = await api.testAI(ai)
      toast(r.message, r.ok ? 'ok' : 'err')
    } catch (e) {
      toast(`测试失败：${e instanceof Error ? e.message : String(e)}`, 'err')
    } finally {
      setTesting(false)
    }
  }

  async function save(): Promise<void> {
    if (!ai.apiKey.trim()) {
      toast('API Key 还没填', 'err')
      return
    }
    if (scans === null) {
      toast('数据源还在检测中，稍候再保存', 'err')
      return
    }
    setSaving(true)
    try {
      const cleanPaths = (list: string[]): string[] => list.map((x) => x.trim()).filter(Boolean)
      const builtinIds = (Object.keys(AGENT_LABELS) as BuiltinAgentId[]).filter((id) => id !== 'custom')
      const agents = Object.fromEntries([
        ...builtinIds.map((id) => {
          const scan = scans.find((x) => x.id === id)
          return [id, { enabled: scan?.enabled ?? false, paths: cleanPaths(scan?.paths ?? []) }]
        }),
        ['custom', { enabled: false, paths: [] }]
      ]) as Record<BuiltinAgentId, { enabled: boolean; paths: string[] }>

      const customAgents: CustomAgentSetting[] = scans
        .filter((x) => x.isCustom)
        .map((x) => ({
          id: x.id,
          name: x.label.trim() || '未命名 AI 工具',
          enabled: x.enabled,
          paths: cleanPaths(x.paths)
        }))
      // 如果用户正在"添加新的 AI 工具"表单里填好了内容却直接点了保存，一并收纳进去
      const pendingName = newToolName.trim()
      const pendingPaths = cleanPaths(newToolPath.split('\n'))
      if (addingTool && (pendingName || pendingPaths.length > 0)) {
        customAgents.push({
          id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: pendingName || '未命名 AI 工具',
          enabled: true,
          paths: pendingPaths
        })
        setNewToolName('')
        setNewToolPath('')
        setAddingTool(false)
      }

      // 提示词：只保存与默认不同的覆盖项
      const cleaned: { system?: string; templates?: Record<string, string> } = {}
      if (promptOverrides.system?.trim() && promptOverrides.system !== promptDefaults?.system) {
        cleaned.system = promptOverrides.system
      }
      const templates: Record<string, string> = {}
      for (const [k, v] of Object.entries(promptOverrides.templates ?? {})) {
        if (v?.trim() && v !== promptDefaults?.templates?.[k]) templates[k] = v
      }
      if (Object.keys(templates).length) cleaned.templates = templates
      await api.saveSettings({ ai, agents, customAgents, dayStartHour, reminder, promptOverrides: cleaned })
      await refresh()
      await detect()
      toast('设置已保存')
    } catch (e) {
      toast(`保存失败：${e instanceof Error ? e.message : String(e)}`, 'err')
    } finally {
      setSaving(false)
    }
  }

  function updateScan(id: AgentId, patch: Partial<AgentScan>): void {
    setScans((list) => list?.map((x) => (x.id === id ? { ...x, ...patch } : x)) ?? list)
  }

  function addCustomTool(): void {
    const name = newToolName.trim()
    const paths = newToolPath
      .split('\n')
      .map((x) => x.trim())
      .filter(Boolean)
    if (!name) {
      toast('请先填写 AI 工具名称', 'err')
      return
    }
    if (!paths.length) {
      toast('请至少填写一个目录地址', 'err')
      return
    }
    const item: AgentScan = {
      id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label: name,
      enabled: true,
      paths,
      found: false,
      conversations: 0,
      isCustom: true
    }
    setScans((list) => [...(list ?? []), item])
    setNewToolName('')
    setNewToolPath('')
    setAddingTool(false)
    toast(`已添加「${name}」，记得点击右上角「保存全部设置」`)
  }

  function removeCustomTool(id: AgentId): void {
    setScans((list) => list?.filter((x) => x.id !== id) ?? list)
  }

  function enableAllFound(): void {
    setScans((list) => list?.map((x) => (x.found ? { ...x, enabled: true } : x)) ?? list)
  }

  // ---- 提示词读 / 写 / 重置 ----
  function promptValue(): string {
    if (promptKey === 'system') {
      return promptOverrides.system ?? promptDefaults?.system ?? ''
    }
    return promptOverrides.templates?.[promptKey] ?? promptDefaults?.templates?.[promptKey] ?? ''
  }

  function setPromptValue(value: string): void {
    setPromptOverrides((o) => {
      if (promptKey === 'system') return { ...o, system: value }
      return { ...o, templates: { ...(o.templates ?? {}), [promptKey]: value } }
    })
  }

  function resetPrompt(): void {
    setPromptOverrides((o) => {
      if (promptKey === 'system') {
        const { system: _drop, ...rest } = o
        return rest
      }
      const templates = { ...(o.templates ?? {}) }
      delete templates[promptKey]
      return { ...o, templates }
    })
    toast('已恢复默认，保存设置后生效')
  }

  return (
    <div className="settings">
      <header className="page-head">
        <div>
          <h2 className="serif">设置</h2>
          <p className="page-sub">AI 接口与数据源都保存在本机，随时可以换成你自己的。</p>
        </div>
        <button className="btn btn-primary" onClick={save} disabled={saving}>
          {saving ? <Loader2 size={16} className="spin" /> : <Save size={16} />}
          保存全部设置
        </button>
      </header>

      {/* 演示模式说明：让看的人一眼知道眼前的是示例数据还是真实数据 */}
      {isDemo && (
        <section className="panel demo-note">
          <strong>{isDesktop ? '演示模式已开启' : '你正在浏览 Web 演示版'}</strong>
          <p>
            界面与真实使用一致，数据为内置示例，「生成日报」的书写过程在本地模拟。桌面版会读取本机真实的 Codex / Claude
            Code 等对话、你导出的 Trae 聊天记录与文件变化，并调用你配置的 AI 接口生成。
          </p>
          {isDesktop && (
            <button className="btn btn-ghost sm" style={{ marginTop: 10 }} onClick={exitDemoMode}>
              退出演示模式，使用本机真实数据
            </button>
          )}
        </section>
      )}

      {/* AI 配置 */}
      <section className="panel">
        <h3 className="section-title"><PlugZap size={19} />AI 接口</h3>
        <div className="form-grid">
          <label className="field">
            <span>接口预设</span>
            <select value={preset} onChange={(e) => applyPreset(e.target.value)}>
              {PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Base URL</span>
            <input
              value={ai.baseUrl}
              onChange={(e) => setAi({ ...ai, baseUrl: e.target.value })}
              placeholder="https://open.bigmodel.cn/api/coding/paas/v4"
            />
          </label>
          <label className="field">
            <span>API Key</span>
            <div className="key-row">
              <input
                type={showKey ? 'text' : 'password'}
                value={ai.apiKey}
                onChange={(e) => setAi({ ...ai, apiKey: e.target.value })}
                placeholder="粘贴你的 API Key"
              />
              <button className="icon-btn" onClick={() => setShowKey(!showKey)} title={showKey ? '隐藏' : '显示'}>
                {showKey ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </label>
          <label className="field">
            <span>模型</span>
            <input
              value={ai.model}
              onChange={(e) => setAi({ ...ai, model: e.target.value })}
              placeholder="glm-4.6"
            />
          </label>
          <div className="field">
            <span>随机性 temperature：{ai.temperature.toFixed(1)}</span>
            <input
              type="range"
              aria-label="生成随机性"
              min={0}
              max={1}
              step={0.1}
              value={ai.temperature}
              onChange={(e) => setAi({ ...ai, temperature: Number(e.target.value) })}
            />
          </div>
          <div className="field align-end">
            <button className="btn btn-ghost" onClick={test} disabled={testing}>
              {testing ? <Loader2 size={15} className="spin" /> : <PlugZap size={15} />}
              测试连接
            </button>
          </div>
        </div>
        <p className="hint">
          GLM Coding Plan 的 key 选第一个预设，按量付费的 GLM key 选第二个；豆包、DeepSeek、Kimi
          的 key 选对应预设即可。其他厂商只要兼容 OpenAI 对话格式，选「自定义」填入 Base URL 和模型名。
        </p>
      </section>

      {/* 数据源 */}
      <section className="panel">
        <div className="panel-head-row">
          <h3 className="section-title"><Radar size={19} />AI 对话数据源</h3>
          <div className="panel-head-actions">
            <button className="btn btn-ghost sm" onClick={enableAllFound}>
              <CheckCheck size={14} /> 全部启用已发现
            </button>
            <button className="btn btn-ghost sm" onClick={detect} disabled={detecting}>
              {detecting ? <Loader2 size={14} className="spin" /> : <Radar size={14} />}
              一键检测对话地址
            </button>
          </div>
        </div>
        <p className="hint">
          自动在常见位置寻找各 AI 工具的会话记录。如果你把数据目录搬家了（比如 C 盘瘦身），把真实路径填进去即可。
        </p>
        <div className="agent-list">
          {(scans ?? []).map((a) => (
            <div key={a.id} className={`agent-row ${a.found ? 'found' : ''} ${a.isCustom ? 'custom' : ''}`}>
              {a.isCustom ? (
                <div className="agent-check agent-check-custom">
                  <input
                    type="checkbox"
                    aria-label={`启用 ${a.label}`}
                    checked={a.enabled}
                    onChange={(e) => updateScan(a.id, { enabled: e.target.checked })}
                  />
                  <input
                    type="text"
                    className="agent-name-input"
                    aria-label="自定义 AI 工具名称"
                    value={a.label}
                    placeholder="AI 工具名称"
                    onChange={(e) => updateScan(a.id, { label: e.target.value })}
                  />
                </div>
              ) : (
                <label className="agent-check">
                  <input
                    type="checkbox"
                    checked={a.enabled}
                    onChange={(e) => updateScan(a.id, { enabled: e.target.checked })}
                  />
                  <span className="agent-name">{a.label}</span>
                </label>
              )}
              <span className={`agent-status ${a.found ? 'ok' : 'miss'}`}>
                {a.found
                  ? `已发现 · 约 ${a.conversations} 个会话`
                  : a.encrypted
                    ? '待填入导出目录'
                    : '未找到'}
              </span>
              <div className="agent-paths-col">
                <div className="agent-paths-line">
                  <textarea
                    className="agent-paths"
                    aria-label={`${a.label} 数据目录`}
                    value={a.paths.join('\n')}
                    rows={Math.min(4, Math.max(1, a.paths.length))}
                    placeholder={
                      a.encrypted
                        ? '填入 Trae 手动导出聊天记录的文件夹路径（每行一个）'
                        : a.isCustom
                          ? '每行一个目录路径（支持 .jsonl / .md / .txt）'
                          : '留空则自动探测'
                    }
                    onChange={(e) =>
                      updateScan(a.id, {
                        paths: e.target.value.split('\n')
                      })
                    }
                  />
                  {a.isCustom && (
                    <button
                      type="button"
                      className="icon-btn danger"
                      title={`删除 ${a.label}`}
                      aria-label={`删除 ${a.label}`}
                      onClick={() => removeCustomTool(a.id)}
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
                {a.notice && <p className="agent-notice">{a.notice}</p>}
              </div>
            </div>
          ))}
          {scans === null && (
            <div className="loading-inline">
              <RefreshCw size={14} className="spin" /> 正在扫描常见位置…
            </div>
          )}
          {scans !== null &&
            (addingTool ? (
              <div className="add-agent-card">
                <div className="add-agent-head">
                  <strong>添加新的 AI 工具</strong>
                  <span className="hint" style={{ margin: 0 }}>
                    填写工具名称和对话所在目录（支持 .jsonl / .md / .txt），可添加多个。
                  </span>
                </div>
                <div className="add-agent-fields">
                  <label className="field">
                    <span>AI 工具名称</span>
                    <input
                      type="text"
                      value={newToolName}
                      onChange={(e) => setNewToolName(e.target.value)}
                      placeholder="例如：Cursor、豆包导出、本地工作笔记"
                      autoFocus
                    />
                  </label>
                  <label className="field">
                    <span>目录地址（每行一个）</span>
                    <textarea
                      className="agent-paths"
                      rows={2}
                      value={newToolPath}
                      onChange={(e) => setNewToolPath(e.target.value)}
                      placeholder="例如：D:\AI-Chats\Cursor"
                    />
                  </label>
                </div>
                <div className="add-agent-actions">
                  <button type="button" className="btn btn-primary sm" onClick={addCustomTool}>
                    <Plus size={14} /> 添加到列表
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost sm"
                    onClick={() => {
                      setAddingTool(false)
                      setNewToolName('')
                      setNewToolPath('')
                    }}
                  >
                    取消
                  </button>
                </div>
              </div>
            ) : (
              <button type="button" className="add-agent-trigger" onClick={() => setAddingTool(true)}>
                <Plus size={15} /> 添加新的 AI 工具
              </button>
            ))}
        </div>
      </section>

      {/* 日期与提醒 */}
      <section className="panel">
        <h3 className="section-title"><Bell size={19} />日期与提醒</h3>
        <div className="form-grid">
          <label className="field">
            <span>“一天”从几点开始</span>
            <select value={dayStartHour} onChange={(e) => setDayStartHour(Number(e.target.value))}>
              <option value={0}>0 点（标准自然日）</option>
              <option value={3}>凌晨 3 点（适合熬夜党）</option>
              <option value={6}>早上 6 点</option>
              <option value={9}>早上 9 点</option>
              <option value={12}>中午 12 点</option>
            </select>
          </label>
          <label className="field checkbox-field">
            <input
              type="checkbox"
              checked={reminder.enabled}
              onChange={(e) => setReminder({ ...reminder, enabled: e.target.checked })}
            />
            <span>每晚提醒我回看昨天（若还没生成）</span>
          </label>
          <label className="field">
            <span>提醒时间</span>
            <input
              type="time"
              value={reminder.time}
              onChange={(e) => setReminder({ ...reminder, time: e.target.value })}
              disabled={!reminder.enabled}
            />
          </label>
        </div>
      </section>

      {/* 提示词风格 */}
      <section className="panel">
        <div className="panel-head-row">
          <h3 className="section-title"><PenLine size={19} />提示词风格</h3>
          <div className="panel-head-actions">
            <button className="btn btn-ghost sm" onClick={resetPrompt}>
              <RefreshCw size={14} /> 恢复默认
            </button>
          </div>
        </div>
        <p className="hint">
          想换一种写法直接改这里。「系统提示」管选材和证据的分寸（建议别动这部分）；各模板管这类日报怎么写。
          支持 {'{{date}}'}（日期）、{'{{dayOfYear}}'}（当年第几天，报纸期数用）两个占位符。
        </p>
        <div className="form-grid">
          <label className="field">
            <span>编辑哪一段</span>
            <select value={promptKey} onChange={(e) => setPromptKey(e.target.value)}>
              <option value="system">系统提示（全局底线与语气）</option>
              <option value="review">深度复盘</option>
              <option value="brief">速览进度</option>
              <option value="newspaper">日报头条</option>
              <option value="weekly">每周回顾</option>
            </select>
          </label>
        </div>
        <textarea
          className="edit-area"
          aria-label="提示词内容"
          style={{ marginTop: 12, minHeight: 260 }}
          value={promptValue()}
          onChange={(e) => setPromptValue(e.target.value)}
          placeholder={promptDefaults ? '' : '正在读取默认提示词…'}
          spellCheck={false}
        />
      </section>

      {/* 数据 */}
      <section className="panel">
        <h3 className="section-title"><Database size={19} />本地数据</h3>
        <p className="hint">
          所有日报、设置都保存在本机用户数据目录，不上传任何服务器。生成日报时，当日的工作素材会发送给你配置的
          AI 接口。
        </p>
        <button className="btn btn-ghost sm" onClick={() => api.openDataDir()}>
          <Database size={14} /> 打开数据目录
        </button>
        {isDesktop && !isDemo && (
          <>
            <p className="hint">
              想先看看用起来是什么样？演示模式会用内置的示例数据填满界面，不读取本机的对话与文件，可随时退出。
            </p>
            <button className="btn btn-ghost sm" onClick={enterDemoMode}>
              进入演示模式（示例数据）
            </button>
          </>
        )}
      </section>

      <footer className="about">每日迹 FollowEveryday v{appVersion}</footer>
    </div>
  )
}
