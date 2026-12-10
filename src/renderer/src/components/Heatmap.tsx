// GitHub 风格的活动热力图（纸质配色）
import { useMemo } from 'react'
import { addDays, fmtDate } from '../util'

interface Props {
  /** date -> 强度 0-4 */
  activity: Record<string, number>
  /** 有日报的日期 */
  reportDays: Set<string>
  weeks?: number
}

export default function Heatmap({ activity, reportDays, weeks = 26 }: Props) {
  const { columns, monthLabels } = useMemo(() => {
    const today = new Date()
    const end = addDays(today, 0)
    const endDow = (end.getDay() + 6) % 7 // 0=周一
    const last = addDays(end, 6 - endDow)
    const first = addDays(last, -(weeks * 7 - 1))
    const cols: { date: string; level: number; isReport: boolean; future: boolean }[][] = []
    const labels: { index: number; label: string }[] = []
    let lastMonth = -1
    for (let w = 0; w < weeks; w++) {
      const col: typeof cols[number] = []
      for (let d = 0; d < 7; d++) {
        const cur = addDays(first, w * 7 + d)
        const key = fmtDate(cur)
        if (d === 0) {
          const m = cur.getMonth()
          if (m !== lastMonth) {
            labels.push({ index: w, label: `${m + 1}月` })
            lastMonth = m
          }
        }
        col.push({
          date: key,
          level: activity[key] ?? 0,
          isReport: reportDays.has(key),
          future: cur.getTime() > today.getTime()
        })
      }
      cols.push(col)
    }
    return { columns: cols, monthLabels: labels.slice(0, 20) }
  }, [activity, reportDays, weeks])

  return (
    <div className="heatmap-wrap" style={{ ['--heat-weeks' as string]: weeks }}>
      <div className="heatmap-months">
        {monthLabels.map((m) => (
          <span key={`${m.label}-${m.index}`} style={{ gridColumn: m.index + 1 }}>
            {m.label}
          </span>
        ))}
      </div>
      <div className="heatmap-scroll">
        <div className="heatmap-weekdays" aria-hidden="true">
          {['一', '', '三', '', '五', '', '日'].map((day, i) => <span key={i}>{day}</span>)}
        </div>
        <div className="heatmap">
          {columns.map((col, i) => (
            <div className="heatmap-col" key={i}>
              {col.map((cell) => (
                <div
                  key={cell.date}
                  className={`heatmap-cell l${cell.level} ${cell.isReport ? 'has-report' : ''} ${cell.future ? 'future' : ''}`}
                  title={`${cell.date}${cell.level ? ` · 活动 ${cell.level} 级` : ''}${cell.isReport ? ' · 有日报' : ''}`}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className="heatmap-legend">
        <span>活动少</span>
        {[0, 1, 2, 3, 4].map((l) => (
          <div key={l} className={`heatmap-cell l${l}`} />
        ))}
        <span>多</span>
        <i className="legend-report" /> 有日报
      </div>
    </div>
  )
}
