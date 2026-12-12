import {
  DirectionalLight, InstancedMesh, HemisphereLight, MathUtils, Mesh, MeshLambertMaterial,
  OrthographicCamera, Raycaster, Scene, Vector2, Vector3, WebGLRenderer, type Group
} from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { buildModel } from './treeModel'
import { leafAssets } from './leaves'
import type { createWorld } from './studio/world'
import type { Look } from './studio/styles'
import type { Index } from './projection'

export interface Marker {
  id: string
  x: number
  y: number
  left: number
  top: number
  width: number
}

// 在屏幕坐标中左右分栏，先从上到下排开，再从底部向上校正。连线始终指向真实的三维坐标。
export function placeMarkers(points: { id: string; x: number; y: number }[], w: number, h: number, focused: boolean) {
  const compact = w < 500
  const width = Math.min(focused ? 142 : compact ? 112 : 128, w * .44)
  const result: Marker[] = []
  points.sort((a, b) => a.x - b.x)
  const middle = Math.ceil(points.length / 2)
  const split = points.length % 2 && points[middle - 1].x > w / 2 ? middle - 1 : middle
  for (const [side, column] of [points.slice(0, split), points.slice(split)].entries()) {
    column.sort((a, b) => a.y - b.y)
    const inset = Math.max(5, w * .026)
    // 7–14+ 个标签：先保证最小间距，再在可用高度内均匀压缩，始终不越出画布。
    const minSpacing = column.length > 4 ? 34 : compact ? 44 : 58
    const spacing = Math.max(minSpacing, Math.min(compact ? 47 : 62, (h - 44) / Math.max(1, column.length - 1)))
    let last = 0
    column.forEach((p, i) => {
      const direction = column.length === 1 ? -1 : (i / (column.length - 1)) * 2 - 1
      const offset = direction * (focused ? 64 : 14)
      // 窄屏把标签移到树冠上、下方，给中间的树留出可旋转的区域。
      const preferred = compact ? (i === 0 ? 32 : h - (focused ? 70 : 36) - (column.length - i - 1) * spacing) : p.y + offset
      const top = MathUtils.clamp(Math.min(h - 26 - (column.length - 1 - i) * spacing,
        Math.max(26, preferred, last + (i ? spacing : 0))), 20, h - 20)
      last = top
      const x = side ? Math.max(p.x + 60, w * .84 - width / 2) : Math.min(p.x - 60 - width, w * .16 - width / 2)
      const left = MathUtils.clamp(x, inset, w - width - inset)
      result.push({ ...p, left, top, width })
    })
  }
  return result
}

export function createCanopy(
  canvas: HTMLCanvasElement, index: Index,
  onView: (markers: Marker[], zoom: number) => void,
  studio?: { create: typeof createWorld; look: Look }
) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: !studio })
  if (!gl) return null
  const renderer = new WebGLRenderer({ canvas, context: gl, alpha: true, antialias: !studio })
  renderer.setPixelRatio(Math.min(devicePixelRatio, studio ? 1.6 : 2))
  const scene = new Scene()
  const camera = new OrthographicCamera(-5, 5, 5, -5, .1, 80)
  const home = new Vector3(0, homeY(index), 0)
  const controls = new OrbitControls(camera, canvas)
  controls.minPolarAngle = .48
  controls.maxPolarAngle = studio ? 1.55 : Math.PI * .55
  controls.minZoom = .6
  controls.maxZoom = 4
  controls.zoomSpeed = .8
  controls.enablePan = false
  const sun = new DirectionalLight(0xfff1d6, 2.32)
  sun.position.set(-5, 9, 4)
  const rim = new DirectionalLight(0xfff1c9, 1.45)
  rim.position.set(3, 4, -5)
  let currentIndex = index
  const ambient = new HemisphereLight(0xf6fff0, 0xe1dacd, 2.03)
  const world = studio?.create(renderer,scene,sun,rim,ambient,studio.look)
  const assets = world ? undefined : leafAssets()
  const makeModel = () => world ? world.model(currentIndex) : buildModel(currentIndex, assets)
  let {group, anchors} = makeModel()
  scene.add(group, sun, rim, ambient)

  let w = 1, h = 1
  let focus = ''
  let labels: string[] = []
  let frame = 0
  let flight = 0
  let ready = false
  let introDone = false
  let lastActive: string | null = null
  let lastMatches: Set<string> | null = null
  let currentKey = structureKey(currentIndex)

  // 盆栽矮小，重心下移让整只陶土花盆完整落在画面内；主树随领域增多略微上移视点中心。
  function homeY(idx: Index) {
    if (studio) return idx.bonsai ? 2.9 : idx.roots.length ? 5.12 + Math.min(1, Math.max(0, idx.roots.length - 6) * .14) : 1.95
    return idx.bonsai ? 2.45 : idx.roots.length ? 5.01 + Math.min(1.1, Math.max(0, idx.roots.length - 6) * 0.16) : 1.95
  }

  // 结构签名只包含影响网格的字段；改名不触发重建。主树与盆栽的地面不同，前缀确保切换时重建。
  function structureKey(idx: Index) {
    return (idx.bonsai ? 'bonsai:' : 'main:') + idx.roots.map((d) => `${d.id}:${d.node.emerged}:${d.recent}:${d.node.xp}:${d.quiet ? 1 : 0}:${d.children.join(',')}`
      + '|' + d.children.map((id) => {
        const n = idx.byId.get(id)!
        return `${n.id}:${n.node.emerged}:${n.recent}:${n.node.xp}:${n.quiet ? 1 : 0}:${n.children.join(',')}`
      }).join(',')).join(';')
  }
  function disposeGroup(g: Group) {
    for (const part of g.children) {
      const mesh = part as Mesh
      if (mesh instanceof InstancedMesh) mesh.dispose()
      else mesh.geometry.dispose()
      ;(mesh.material as MeshLambertMaterial).dispose()
    }
    g.clear()
  }

  // Ambient frames bypass React. Stop drawing when the tab or canvas is hidden.
  let animation = 0, previous = 0, visible = true, moved = false
  let interval = 1000 / 24
  function render(cameraMoved = true) {
    moved ||= cameraMoved
    window.clearTimeout(animation)
    if (frame || !ready || (world && (!visible || document.hidden))) return
    frame = requestAnimationFrame((now) => {
      frame = 0
      if (world && !world.readyForFrame()) {
        animation = window.setTimeout(() => render(false), 16)
        return
      }
      const elapsed = now - previous
      previous = now
      if (world) world.draw(camera, elapsed / 1000)
      else renderer.render(scene, camera)
      if (world?.animated() && visible && !document.hidden) {
        // Back off on software WebGL without limiting camera input.
        if (!moved && elapsed > interval * 2) interval = Math.min(140, interval + 12)
        animation = window.setTimeout(() => render(false), Math.max(4,interval-(performance.now()-now)-9))
      }
      if (!moved) return
      moved = false
      const points = labels.map((id, idx) => {
        const direct = anchors.get(id)
        const base = direct ?? anchors.get(focus)
        if (!base) return null
        const point = base.clone()
        if (!direct) {
          // 三级技能共用二级锚点，沿黄金角微微散开，避免引导线完全重叠。
          const a = idx * 2.39996 + 0.5
          const spread = labels.length > 1 ? 0.42 : 0
          const dy = labels.length > 1 ? ((idx / (labels.length - 1)) - 0.5) * 0.52 : 0
          point.add(new Vector3(Math.cos(a) * spread, dy, Math.sin(a) * spread))
        }
        point.project(camera)
        return { id, x: (point.x + 1) * w / 2, y: (1 - point.y) * h / 2 }
      }).filter((p): p is { id: string; x: number; y: number } => !!p)
      const reserve = world && w <= 640 ? 52 : 0
      onView(placeMarkers(points, w, h - reserve, !!focus), Math.round(camera.zoom * 100))
    })
  }
  function resize() {
    w = canvas.clientWidth
    h = canvas.clientHeight
    if (!w || !h) return
    const scale = world ? Math.min(w / (currentIndex.bonsai ? 10.7 : !currentIndex.roots.length ? 6.8 : w<500 ? 12.5 : 13.8),
      h / (currentIndex.bonsai ? 10.35 : !currentIndex.roots.length ? 6 : 13.36 + Math.min(2, Math.max(0,currentIndex.roots.length-6)*.28))) :
      (currentIndex.roots.length ? 1 : 2) * Math.min(w / (w < 500 ? 12.85 : 13.45), h / 12.28)
      * (currentIndex.bonsai ? 1.06
        : currentIndex.roots.length > 6 ? Math.max(0.82, 1 - (currentIndex.roots.length - 6) * 0.04) : 1)
    camera.left = -w / scale / 2
    camera.right = -camera.left
    camera.top = h / scale / 2
    camera.bottom = -camera.top
    camera.updateProjectionMatrix()
    renderer.setSize(w, h, false)
    render()
  }

  function stop() { cancelAnimationFrame(flight) }

  function frameBranch(id: string, ids: string[]) {
    stop()
    focus = id
    labels = ids
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    const instant = !ready || reduced
    // 首次加载用一段轻微的环绕动作交代立体感，结束后完全静止。
    if (!introDone && !id && !reduced) {
      introDone = true
      ready = true
      const startYaw = -0.22, endYaw = 0, pitch = 1.40, zoom = 1
      controls.target.copy(home)
      const start = performance.now()
      function step(now: number) {
        const t = MathUtils.smoothstep(now - start, 0, 900)
        camera.position.setFromSphericalCoords(18, pitch, MathUtils.lerp(startYaw, endYaw, t)).add(controls.target)
        camera.zoom = zoom
        camera.updateProjectionMatrix()
        controls.update()
        render()
        if (t < 1) flight = requestAnimationFrame(step)
      }
      step(start)
      return
    }
    introDone = true
    const closeUp = !!id
    const center = closeUp && anchors.has(id) ? anchors.get(id)!.clone().add(new Vector3(0, -.24, 0)) : home
    const target = controls.target.clone()
    const startZoom = camera.zoom
    const endZoom = !closeUp ? 1 : currentIndex.byId.get(id)?.node.depth === 2 ? 2.42 : currentIndex.roots.length < 3 ? 1.38 : 1.84
    const startYaw = controls.getAzimuthalAngle()
    const startPitch = controls.getPolarAngle()
    const turn = (closeUp ? Math.atan2(center.x, center.z) : 0) - startYaw
    const shortest = Math.atan2(Math.sin(turn), Math.cos(turn))
    const start = performance.now()
    ready = true
    function step(now: number) {
      const t = instant ? 1 : MathUtils.smoothstep(now - start, 0, 540)
      controls.target.lerpVectors(target, center, t)
      camera.position.setFromSphericalCoords(18, MathUtils.lerp(startPitch, closeUp ? 1.23 : 1.40, t), startYaw + shortest * t)
        .add(controls.target)
      camera.zoom = MathUtils.lerp(startZoom, endZoom, t)
      camera.updateProjectionMatrix()
      controls.update()
      render()
      if (t < 1) flight = requestAnimationFrame(step)
    }
    step(start)
  }

  function highlight(active: string | null, matches: Set<string> | null) {
    lastActive = active
    lastMatches = matches
    const marked = new Set<string>()
    function mark(id: string) {
      const item = currentIndex.byId.get(id)
      if (!item) return
      marked.add(item.node.domainId)
      if (item.node.depth === 1) item.children.forEach((key) => marked.add(key))
      else marked.add(item.node.depth === 3 ? item.parentId! : item.id)
    }
    if (matches) matches.forEach(mark)
    else if (active) mark(active)
    // 选中的领域可能尚未长在树上（待激活 / 已枯萎），此时不压暗整棵树。
    const hasHit = group.children.some((part) => part.name && marked.has(part.name))
    for (const part of group.children) {
      if (!part.name) continue
      const hit = marked.has(part.name)
      const material = (part as Mesh).material as MeshLambertMaterial
      const dim = (!!matches || hasHit) && !hit
      if (world) {
        material.userData.albedo ??= material.color.clone()
        material.color.copy(material.userData.albedo).multiplyScalar(dim ? .36 : hit ? 1.18 : 1)
      } else material.color.setHex(dim ? 0x87968b : 0xffffff)
      material.emissive.setHex(dim ? 0x151e18 : hit ? 0x080600 : 0)
    }
    render()
  }

  // 索引更新时复用渲染器与叶片资源，只在结构变化时重建网格。
  function setIndex(nextIndex: Index) {
    const hadRoots = currentIndex.roots.length > 0
    const bonsaiBefore = currentIndex.bonsai
    currentIndex = nextIndex
    home.set(0, homeY(nextIndex), 0)
    const nextKey = structureKey(nextIndex)
    if (nextKey !== currentKey) {
      currentKey = nextKey
      rebuild()
    }
    if (world || (nextIndex.roots.length > 0) !== hadRoots || nextIndex.bonsai !== bonsaiBefore) resize()
    else render()
  }

  function rebuild() {
    scene.remove(group)
    disposeGroup(group)
    const model = makeModel()
    group = model.group
    anchors = model.anchors
    scene.add(group)
    if (focus && !anchors.has(focus)) focus = ''
    highlight(lastActive,lastMatches)
  }

  function setLook(next: Look) {
    if (world?.change(next)) {
      const previous = anchors.get(focus)
      stop()
      rebuild()
      const anchor = anchors.get(focus)
      if (previous && anchor) {
        const delta = anchor.clone().sub(previous)
        camera.position.add(delta)
        controls.target.add(delta)
        controls.update()
      }
    }
    render()
  }

  function zoom(factor: number) {
    stop()
    camera.zoom = MathUtils.clamp(camera.zoom * factor, controls.minZoom, controls.maxZoom)
    camera.updateProjectionMatrix()
    controls.update()
    render()
  }

  const ray = new Raycaster()
  function pick(x: number, y: number) {
    const box = canvas.getBoundingClientRect()
    ray.setFromCamera(new Vector2(2 * (x - box.left) / w - 1, 1 - 2 * (y - box.top) / h), camera)
    const part = ray.intersectObjects(group.children, false)[0]?.object
    const node = part && currentIndex.byId.get(part.name)
    if (!node) return null
    const scopeId = currentIndex.byId.get(focus)?.node.domainId ?? (currentIndex.bonsai ? currentIndex.activePot : null)
    return node.node.domainId === scopeId ? node.id : node.node.domainId
  }

  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  resize()
  const redraw = () => render()
  const visibility = world && new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    redraw()
  })
  visibility?.observe(canvas)
  if (world) {
    document.addEventListener('visibilitychange', redraw)
    world.motion.addEventListener('change', redraw)
  }
  controls.addEventListener('change', redraw)
  controls.addEventListener('start', stop)

  function dispose() {
    stop()
    cancelAnimationFrame(frame)
    observer.disconnect()
    visibility?.disconnect()
    window.clearTimeout(animation)
    document.removeEventListener('visibilitychange', redraw)
    world?.motion.removeEventListener('change', redraw)
    controls.dispose()
    disposeGroup(group)
    world?.dispose()
    assets?.geometry.dispose()
    assets?.map.dispose()
    renderer.dispose()
  }
  return { frameBranch, setIndex, setLook, zoom, highlight, pick, dispose }
}
