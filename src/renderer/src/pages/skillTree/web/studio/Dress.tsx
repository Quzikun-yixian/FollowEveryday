import { useEffect, useRef, useState } from 'react'
import { Check, Eye, EyeOff, Maximize, Minimize, Mountain, Pause, Play, Trees, X } from 'lucide-react'
import { species, settings, type Look, type Setting, type Species } from './styles'

interface Props {
  look: Look
  onChange: (value: Look) => void
  labels: boolean
  toggleLabels: () => void
  expanded: boolean
  expand: () => void
}

export function Dress({ look, onChange, labels, toggleLabels, expanded, expand }: Props) {
  const [panel, setPanel] = useState<'scene' | 'skin' | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const scene = settings[look.scene],
    skin = species[look.skin]
  useEffect(() => {
    if (!panel) return
    const outside = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setPanel(null)
    }
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPanel(null)
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [panel])
  return (
    <div className="canopy-dock" ref={ref}>
      {panel && (
        <section className="canopy-options" aria-label={panel === 'scene' ? '场景选择' : '树木皮肤'}>
          <div className="canopy-title">
            <b>{panel === 'scene' ? '选择场景' : '树木皮肤'}</b>
            <button aria-label="关闭选择" onClick={() => setPanel(null)}>
              <X size={15} />
            </button>
          </div>
          <div className={'canopy-swatches ' + panel}>
            {panel === 'scene'
              ? (Object.keys(settings) as Setting[]).map((id) => {
                  const s = settings[id]
                  return (
                    <button
                      key={id}
                      aria-pressed={id === look.scene}
                      onClick={() => {
                        onChange({ ...look, scene: id })
                        setPanel(null)
                      }}
                    >
                      <i style={{ background: 'linear-gradient(' + s.sky.join(',') + ')', color: s.ridge }}>
                        <em style={{ background: s.sun, boxShadow: '0 0 10px ' + s.sun }} />
                      </i>
                      {s.name}
                      {id === look.scene && <Check size={12} />}
                    </button>
                  )
                })
              : (Object.keys(species) as Species[]).map((id) => {
                  const s = species[id]
                  return (
                    <button
                      key={id}
                      aria-pressed={id === look.skin}
                      onClick={() => {
                        onChange({ ...look, skin: id })
                        setPanel(null)
                      }}
                    >
                      <i
                        style={{
                          background:
                            'radial-gradient(circle at 35% 24%, ' +
                            s.sun +
                            ',' +
                            s.half +
                            ' 46%,' +
                            s.shade +
                            ' 90%)'
                        }}
                      />
                      {s.name}
                      {id === look.skin && <Check size={12} />}
                    </button>
                  )
                })}
          </div>
        </section>
      )}
      <div className="canopy-actions">
        <button
          aria-label="更换场景"
          title="更换场景"
          aria-expanded={panel === 'scene'}
          onClick={() => setPanel(panel === 'scene' ? null : 'scene')}
        >
          <Mountain size={16} />
          <span>{scene.name}</span>
        </button>
        <button
          aria-label="更换树木皮肤"
          title="更换树木皮肤"
          aria-expanded={panel === 'skin'}
          onClick={() => setPanel(panel === 'skin' ? null : 'skin')}
        >
          <Trees size={16} />
          <span>{skin.name}</span>
        </button>
        <i />
        <button
          aria-label={look.motion ? '暂停动效' : '开启动效'}
          title={look.motion ? '暂停动效' : '开启动效'}
          onClick={() => onChange({ ...look, motion: !look.motion })}
        >
          {look.motion ? <Pause size={15} /> : <Play size={15} />}
        </button>
        <button
          aria-label={labels ? '隐藏标签' : '显示标签'}
          title={labels ? '隐藏标签' : '显示标签'}
          onClick={toggleLabels}
        >
          {labels ? <Eye size={16} /> : <EyeOff size={16} />}
        </button>
        <button
          aria-label={expanded ? '退出观景' : '全屏观景'}
          title={expanded ? '退出观景' : '全屏观景'}
          onClick={expand}
        >
          {expanded ? <Minimize size={16} /> : <Maximize size={16} />}
        </button>
      </div>
    </div>
  )
}
