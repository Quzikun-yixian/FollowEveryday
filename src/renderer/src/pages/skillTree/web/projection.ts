import type { WebTree } from '../../../../../shared/skills/hierarchy'
import { TRUNK, type WebNode } from '../../../mock/skillHierarchy'
import { buildLayout } from '../layout'
import { branchOf } from './branches'

export interface Item {
  id: string
  node: WebNode
  parentId: string | null
  children: string[]
  visible: boolean
  recent: number
  last: string
  quiet: boolean
}

// potId 指定要查看的盆栽领域；为空时看主树（不含已移入盆栽的领域）。
export function indexTree(tree: WebTree, potId?: string | null) {
  const pottedSet = new Set(tree.pottedDomains ?? [])
  const all: Item[] = tree.nodes.map((node) => ({
    id: node.id, parentId: node.parentId, node, children: [],
    visible: node.state === 'active' || node.state === 'yellow',
    recent: node.recent, last: node.last, quiet: node.state === 'yellow'
  }))
  const byId = new Map(all.map((item) => [item.id, item]))
  const allVisible = all.filter((n) => n.node.depth && n.visible)
  for (const n of allVisible) if (n.parentId) byId.get(n.parentId)!.children.push(n.id)
  const rank = (a: Item, b: Item) => b.recent - a.recent || b.node.xp - a.node.xp ||
    b.last.localeCompare(a.last) || a.id.localeCompare(b.id)
  for (const n of all) n.children.sort((a, b) => rank(byId.get(a)!, byId.get(b)!))
  const allRoots = allVisible.filter((n) => n.node.depth === 1).sort(rank)
  const pottedRoots = allRoots.filter((r) => pottedSet.has(r.id))
  const mainRoots = allRoots.filter((r) => !pottedSet.has(r.id))
  const activePot = potId && pottedSet.has(potId) && byId.get(potId)?.visible ? potId : null
  const bonsai = !!activePot
  const inScope = (id: string): boolean => activePot ? id === activePot : !pottedSet.has(id)
  const roots = activePot ? [byId.get(activePot)!] : mainRoots
  const nodes = allVisible.filter((n) => inScope(n.node.domainId))
  // 主干只是虚拟视图：它的子节点就是当前范围（主树或某一棵盆栽）里的一级领域。
  const trunk = { ...byId.get(TRUNK)!, children: roots.map((r) => r.id) }
  const offTree = all.filter((n) => !n.visible && byId.get(n.parentId!)?.visible && inScope(n.node.domainId))
  return { byId, nodes, roots, allRoots, mainRoots, pottedRoots, pottedSet, activePot, bonsai, trunk, offTree }
}
export type Index = ReturnType<typeof indexTree>

// 不再分页：当前层的全部分枝一起展示。
export function viewOf(index: Index, selected: string | null, _requestedPage = 0) {
  void _requestedPage
  const current = selected && index.byId.get(selected)
  const fallback = index.bonsai ? index.byId.get(index.activePot!)! : index.trunk
  const item = current && current.visible ? current : fallback
  const parent = item.node.depth === 3 ? index.byId.get(item.parentId!)! : item
  return { parent, ids: parent.children, pages: 1, page: 0 }
}
export type View = ReturnType<typeof viewOf>

// 2D 图谱始终画出当前范围（主树或某一棵盆栽）里的全部可见节点。
export function project(tree: WebTree, index: Index, _view: View) {
  const nodes = index.nodes.map(({ node }) =>
    node.depth === 1 ? { ...node, parentId: null } : node)
  const layout = buildLayout({ ...tree, nodes })
  for (const n of layout.nodes) {
    n.color = index.byId.get(n.id)?.quiet ? '#95764d' : branchOf(n.domainId).color
  }
  return layout
}
