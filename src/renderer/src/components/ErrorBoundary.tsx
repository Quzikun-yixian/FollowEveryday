import { Component, type ErrorInfo, type ReactNode } from 'react'

interface Props {
  children: ReactNode
}

interface State {
  error: Error | null
}

/** 渲染出错时不留白屏：给出说明和一键恢复 */
export default class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('界面渲染出错', error, info.componentStack)
  }

  render(): ReactNode {
    if (!this.state.error) return this.props.children
    return (
      <div className="crash-screen">
        <h1>页面出了点问题</h1>
        <p>刷新一下通常就能恢复。如果反复出现，可以到「设置」里检查数据源与接口配置。</p>
        <pre>{this.state.error.message}</pre>
        <div className="crash-actions">
          <button className="btn btn-primary" onClick={() => location.reload()}>
            刷新页面
          </button>
          <button className="btn btn-ghost" onClick={() => this.setState({ error: null })}>
            回到应用
          </button>
        </div>
      </div>
    )
  }
}
