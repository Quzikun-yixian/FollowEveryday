import { Cpu, Compass, SlidersHorizontal, BrainCircuit, Microchip, CircuitBoard, CodeXml, Database, DraftingCompass, Film, Megaphone, NotebookPen, PanelsTopLeft, type LucideIcon } from 'lucide-react'
import type { Domain } from '../../../mock/skillCatalog'

export const branches = {
  embedded: { icon: Cpu, color: '#4a6095' },
  code:   { icon: CodeXml,         color: '#287257' },
  data:   { icon: Database,        color: '#39738a' },
  ai:     { icon: CircuitBoard,    color: '#8a6820' },
  design: { icon: PanelsTopLeft,   color: '#b45c38' },
  mech:   { icon: DraftingCompass, color: '#687937' },
  study:  { icon: NotebookPen,     color: '#347d76' },
  ml: { icon: BrainCircuit, color: '#765189' },
  hardware: { icon: Microchip, color: '#4e704e' },
  control: { icon: SlidersHorizontal, color: '#a15942' },
  media: { icon: Film, color: '#9c4e63' },
  org: { icon: Megaphone, color: '#8a6340' }
} satisfies Record<Domain, { icon: LucideIcon; color: string }>

export function branchOf(domainId: string) {
  if (Object.hasOwn(branches, domainId)) return branches[domainId as Domain]
  let hash = 0
  for (const ch of domainId) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0
  const hue = hash % 360
  return {
    icon: Compass, color: 'hsl(' + hue + ', 42%, 34%)'
  }
}
