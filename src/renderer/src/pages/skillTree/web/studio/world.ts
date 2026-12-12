import {
  Color,
  InstancedMesh,
  Mesh,
  PCFShadowMap,
  type DirectionalLight,
  type Group,
  type HemisphereLight,
  type OrthographicCamera,
  type Scene,
  type WebGLRenderer
} from 'three'
import { type Index } from '../projection'
import { type Look, settings } from './styles'
import { backdrop } from './backdrop'
import { cultivate } from './arbor'
import { blades, barkMap } from './botany'
import { clearing } from './clearing'
import { lens } from './lens'
import { airborne } from './air'
import { noiseMap } from './noise'

export function createWorld(
  renderer: WebGLRenderer,
  scene: Scene,
  sun: DirectionalLight,
  rim: DirectionalLight,
  sky: HemisphereLight,
  initial: Look
) {
  const gl = renderer.getContext() as WebGL2RenderingContext
  let pending: WebGLSync | null = null
  const time = { value: 0 }
  const optics = lens(renderer)
  const bark = barkMap()
  const noise = noiseMap()
  let look = initial
  let leaves = blades(look.skin)
  let vista: ReturnType<typeof backdrop>
  let particles: ReturnType<typeof airborne>
  let land: Group | undefined
  let bonsai = false
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const disposeLeaves = () => {
    leaves.map.dispose()
    leaves.geometry.dispose()
  }
  function clearLand() {
    if (!land) return
    scene.remove(land)
    for (const part of land.children)
      if (part instanceof Mesh) {
        if (part instanceof InstancedMesh) part.dispose()
        part.geometry.dispose()
        part.material.dispose()
      }
    land = undefined
  }
  function clearSky() {
    if (!vista) return
    scene.remove(vista.mesh, particles)
    particles.geometry.dispose()
    particles.material.dispose()
    vista.dispose()
  }

  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  // Bake the canopy shadow per tree and sun position. Flutter and water don't
  // trigger another complete shadow pass.
  renderer.shadowMap.autoUpdate = false
  sun.castShadow = true
  sun.shadow.mapSize.set(1536, 1536)
  Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 49 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.normalBias = 0.023
  sun.shadow.bias = -0.00019
  sun.shadow.radius = 2.4
  sun.shadow.intensity = 0.79
  sun.target.position.set(0, 4, 0)
  scene.add(sun.target)

  function changeScene() {
    clearSky()
    clearLand()
    const key = look.scene
    const s = settings[key]
    const sign = s.orb[0] > 0.5 ? 1 : -1
    sun.position.set(11 * sign, key === 'lake' ? 11 : 16, -7)
    sun.color.set(s.light)
    sun.intensity = s.night ? 3.1 : 4.28
    rim.position.set(-sign * 5, 4, 7)
    rim.color.set(s.fill)
    rim.intensity = s.night ? 0.89 : 0.82
    sky.color.set(s.fill)
    sky.groundColor.copy(new Color(s.rock).lerp(sky.color, 0.32))
    sky.intensity = s.night ? 0.91 : 1.52
    vista = backdrop(key, noise, time)
    particles = airborne(key, time)
    scene.add(vista.mesh, particles)
    renderer.shadowMap.needsUpdate = true
  }
  function prepareGround(pot: boolean) {
    if (land && pot === bonsai) return
    clearLand()
    bonsai = pot
    land = clearing(look.scene, bonsai, noise, time)
    scene.add(land)
  }
  changeScene()
  return {
    model(index: Index) {
      prepareGround(index.bonsai)
      renderer.shadowMap.needsUpdate = true
      return cultivate(index, { time, bark, leaves, skin: look.skin })
    },
    change(next: Look) {
      const skin = next.skin !== look.skin
      const sceneChanged = next.scene !== look.scene
      look = next
      if (skin) {
        disposeLeaves()
        leaves = blades(next.skin)
      }
      if (sceneChanged) {
        changeScene()
        prepareGround(bonsai)
      }
      return skin
    },
    motion,
    animated() {
      return look.motion && !motion.matches
    },
    // A slow or software GPU should never queue an entire camera flight.
    // Poll without blocking input, rendering only the most recent view.
    readyForFrame() {
      if (!pending) return true
      if (gl.clientWaitSync(pending, 0, 0) === gl.TIMEOUT_EXPIRED) return false
      gl.deleteSync(pending)
      pending = null
      return true
    },
    draw(camera: OrthographicCamera, elapsed: number) {
      if (look.motion && !motion.matches) time.value += Math.min(0.09, elapsed)
      camera.updateMatrixWorld()
      vista.update(camera)
      optics.draw(scene, camera, look.scene, vista.sun)
      pending = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    },
    dispose() {
      if (pending) gl.deleteSync(pending)
      clearLand()
      clearSky()
      disposeLeaves()
      optics.dispose()
      sun.shadow.dispose()
      bark.dispose()
      noise.dispose()
    }
  }
}
