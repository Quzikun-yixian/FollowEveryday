import {
  CanvasTexture,
  Color,
  DoubleSide,
  InstancedMesh,
  MeshLambertMaterial,
  Object3D,
  PlaneGeometry,
  RepeatWrapping,
  Vector3
} from 'three'
import { canvas2D, fbm, noise } from './noise'
import type { Species } from './styles'

// Long fibres twist around knots. The same height field drives the bark's relief.
export function barkMap() {
  const ctx = canvas2D(384, 768)
  const image = ctx.createImageData(384, 768)
  for (let y = 0; y < 768; y++)
    for (let x = 0; x < 384; x++) {
      const s = x / 384,
        t = y / 768
      const wobble = fbm(s * 7, t * 6, 4)
      const u = s + 0.065 * wobble
      const cracks = fbm(u * 22, t * 8, 5)
      const grain = fbm(u * 88, t * 16, 4)
      const groove = Math.pow(Math.abs(Math.sin(u * 63 + grain * 2.6)), 0.35)
      const value = 20 + 130 * groove * (cracks > 0.35 ? 1 : 0.5) + grain * 96 + noise(x, y) * 20
      const moss = Math.max(0, wobble - 0.59) * 100
      image.data.set([value - moss, value + moss, value - moss, 255], (y * 384 + x) * 4)
    }
  ctx.putImageData(image, 0, 0)
  const map = new CanvasTexture(ctx.canvas)
  map.wrapS = map.wrapT = RepeatWrapping
  map.anisotropy = 4
  return map
}

// Masks and veins are botanically distinct, including the split fan of a ginkgo,
// palmate lobes of a maple, and notched petals around a cherry blossom's stamens.
export function blades(skin: Species) {
  const c = canvas2D(192, 224)
  c.scale(192, 224)
  c.beginPath()
  const flower = skin === 'cherry'
  const fan = skin === 'ginkgo'
  const maple = skin === 'maple'
  if (flower) {
    c.translate(0.5, 0.5)
    for (let i = 0; i < 5; i++) {
      c.moveTo(0, 0.06)
      c.bezierCurveTo(-0.24, -0.15, -0.245, -0.56, 0, -0.42)
      c.bezierCurveTo(0.245, -0.56, 0.24, -0.15, 0, 0.06)
      c.rotate(Math.PI * 0.4)
    }
    c.translate(-0.5, -0.5)
  } else if (maple) {
    const edge = [
      [0, 1],
      [0.05, 0.9],
      [0.31, 0.88],
      [0.24, 0.8],
      [0.39, 0.74],
      [0.19, 0.64],
      [0.48, 0.43],
      [0.38, 0.42],
      [0.42, 0.28],
      [0.14, 0.47],
      [0.17, 0.26],
      [0.09, 0.29],
      [0, 0.012]
    ]
    for (const sign of [-1, 1]) {
      c.moveTo(0.5, 1)
      for (const [x, y] of edge) c.lineTo(0.5 + x * sign, y)
    }
  } else if (fan) {
    c.moveTo(0.5, 1)
    c.bezierCurveTo(0.42, 0.75, 0.045, 0.57, 0.01, 0.25)
    c.quadraticCurveTo(0.22, 0.025, 0.46, 0.045)
    c.lineTo(0.5, 0.22)
    c.lineTo(0.54, 0.045)
    c.quadraticCurveTo(0.78, 0.025, 0.99, 0.25)
    c.bezierCurveTo(0.955, 0.57, 0.58, 0.75, 0.5, 1)
  } else {
    for (const sign of [-1, 1]) {
      c.moveTo(0.5, 1)
      for (let i = 0; i <= 160; i++) {
        const t = i / 160
        const lobe = skin === 'oak' ? 0.115 * Math.cos(31 * t) : 0.01 * Math.sin(t * 120)
        const r = (0.435 + lobe - 0.04 * t) * Math.pow(Math.sin(Math.PI * t), 0.74)
        c.lineTo(0.5 + sign * r, 1 - t)
      }
      c.closePath()
    }
  }
  const shade = c.createLinearGradient(0, 0, 0, 1)
  shade.addColorStop(0, '#fff')
  shade.addColorStop(1, '#a6a6aa')
  c.fillStyle = shade
  c.fill()
  c.clip()
  c.strokeStyle = 'rgba(255,255,235,.75)'
  if (flower) {
    const center = c.createRadialGradient(0.5, 0.5, 0.02, 0.5, 0.5, 0.35)
    center.addColorStop(0, '#ffb133')
    center.addColorStop(0.38, '#ed517f')
    center.addColorStop(1, '#fff0f800')
    c.fillStyle = center
    c.fillRect(0, 0, 1, 1)
    c.fillStyle = '#fffbd2'
    for (let i = 0; i < 15; i++) {
      const a = i * 2.4,
        r = 0.1 + (i % 3) * 0.031
      c.beginPath()
      c.arc(0.5 + r * Math.cos(a), 0.5 + r * Math.sin(a), 0.015, 0, Math.PI * 2)
      c.fill()
    }
  } else {
    for (let i = -12; i <= 12; i++) {
      c.beginPath()
      c.lineWidth = !i ? 0.019 : fan ? 0.0035 : 0.007
      c.moveTo(0.5, fan || maple ? 1 : Math.abs(i) / 12)
      if (fan || maple) c.quadraticCurveTo(0.5 + i * 0.026, 0.52, 0.5 + i * 0.054, 0.05 + Math.abs(i) * 0.017)
      else
        c.quadraticCurveTo(
          0.5 + Math.sign(i) * 0.17,
          Math.abs(i) / 12 - 0.09,
          0.5 + Math.sign(i) * 0.47,
          Math.abs(i) / 12 - 0.34
        )
      c.stroke()
    }
  }
  const geometry = new PlaneGeometry(1, 1, 2, 3)
  const p = geometry.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i),
      v = p.getY(i) + 0.5
    const curve = flower ? (u * u + (v - 0.5) ** 2) * 0.65 : 0.15 * Math.sin(v * 3.9) + u * u * 0.26
    p.setXYZ(i, u, v, curve)
  }
  geometry.computeVertexNormals()
  const map = new CanvasTexture(c.canvas)
  map.anisotropy = 2
  return { geometry, map }
}

export type Blades = ReturnType<typeof blades>
export function leafCloud(id: string, count: number, assets: Blades, clock: { value: number }, width: number) {
  const mat = new MeshLambertMaterial({ map: assets.map, side: DoubleSide, alphaTest: 0.4 })
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.breeze = clock
    shader.vertexShader =
      'uniform float breeze;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vec3 root = instanceMatrix[3].xyz;
      float phase = dot(root,vec3(.92,.51,.34)) + breeze*1.58;
      float bend = sin(phase)*.21 + sin(2.3*phase+root.z*4.)*.096;
      transformed.z += bend*position.y*position.y;
      transformed.x += sin(phase*.75+root.x)*.095*position.y;
    `
      )
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      // Soft transmission through the back of a leaf and a grazing highlight.
      float edge = pow(1.-abs(normal.z),2.);
      outgoingLight += diffuseColor.rgb * (.19 + .27 * edge);
      #include <opaque_fragment>
    `
    )
  }
  const mesh = new InstancedMesh(assets.geometry, mat, count)
  mesh.name = id
  mesh.castShadow = mesh.receiveShadow = true
  const transform = new Object3D()
  mesh.count = 0
  function put(p: Vector3, angle: number, tilt: number, roll: number, length: number, color: Color) {
    transform.position.copy(p)
    transform.rotation.set(tilt, angle, roll, 'YXZ')
    transform.scale.set(length * width, length, length)
    transform.updateMatrix()
    mesh.setMatrixAt(mesh.count, transform.matrix)
    mesh.setColorAt(mesh.count++, color)
  }
  return { mesh, put }
}
