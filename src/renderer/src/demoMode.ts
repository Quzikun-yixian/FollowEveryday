// 演示模式：桌面端也能切到内置示例数据（录屏、路演时不必暴露本机真实对话）
// 浏览器里打开一律视为演示模式（见 api.ts 的 isDemo）；桌面端用这个开关手动切换
const KEY = 'fed-demo-mode'

export function isDemoMode(): boolean {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

export function enterDemoMode(): void {
  try {
    localStorage.setItem(KEY, '1')
  } catch {
    /* 存不下（隐私模式等）：刷新后会回到真实数据 */
  }
  location.reload()
}

export function exitDemoMode(): void {
  try {
    localStorage.removeItem(KEY)
  } catch {
    /* ignore */
  }
  location.reload()
}
