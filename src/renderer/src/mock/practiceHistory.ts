import type { Report } from '../../../shared/types'
import { addDays, fmtDate } from '../util'

// 独立推演使用同一个识别入口，只提供逐日成果，不预设领域、技能 ID 或等级。
export type Scenario = 'switch' | 'specialize' | 'season'

const interfaceWork = [
  '绘制了设置页的交互原型，补齐无数据时的引导',
  '优化了新用户的交互流程，并请同学走查',
  '完成了用户流程图，补上误操作的返回路径',
  '设计了表单出错后的交互原型，验证可恢复输入'
]
const boardWork = [
  '编写 STM32 的 UART 驱动，完成收发测试',
  '实现串口中断收发，核对接收到的字节',
  '调试 I2C 传感器驱动并复查读写结果',
  '验证 SPI 驱动在连续传输时的稳定性',
  '完成串口 DMA 传输，对比缓冲区数据'
]
const advanced = [
  '完成固件调试，依据串口日志定位启动异常',
  '实现 Modbus 帧解析，验证分段输入',
  '调整 FreeRTOS 任务优先级，测量高负载延迟',
  '验证低功耗模式下的定时唤醒',
  '嵌入式开发：完成信号滤波设计练习，对比滤波前后的噪声',
  '嵌入式开发：练习时序分析，复查总线时序图',
  '嵌入式开发：完成多传感器融合练习，核对姿态误差'
]

export function history(scenario: Scenario, length: number, end = new Date()): Report[] {
  const horizon = scenario === 'switch' ? 201 : scenario === 'season' ? 94 : 365
  return Array.from({ length: Math.min(length, horizon) }, (_, i) => {
    const time = addDays(end, i + 1 - horizon)
    const day = i + 1
    const design = scenario === 'switch' && (day <= 20 || day === 201)
    const practiceDay = scenario === 'switch' ? day - 20 : day
    const accomplishments = design ? [interfaceWork[i % interfaceWork.length]] : [boardWork[i % boardWork.length]]
    if (!design && practiceDay % 3 === 0 && practiceDay >= 15) {
      const available = Math.min(advanced.length, Math.floor(practiceDay / 15))
      accomplishments.push(advanced[(practiceDay / 3) % available])
    }
    if (scenario === 'season' && (day <= 3 || day === 94)) {
      accomplishments.splice(0, accomplishments.length, '完成尺寸链计算，核对装配间隙', '验证 CNC 加工路径，复查仿真结果')
    }
    const title = '模拟练习 · 第 ' + day + ' 天'
    return {
      id: 'preview-' + day, date: fmtDate(time), template: 'brief', title,
      content: '## ' + title + '\n\n' + accomplishments.map((s) => '- ' + s).join('\n'),
      createdAt: time.getTime(), model: 'demo',
      stats: { conversations: 0, turns: 0, memories: 0, files: 0, commits: 0, agentsActive: 0, agents: [] },
      knowledge: { tags: [], projects: [], accomplishments, problems: [], mood: '', energy: 'mid', goals: [] }
    }
  })
}
