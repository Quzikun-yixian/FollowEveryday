import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  LatheGeometry,
  Mesh,
  MeshLambertMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  Vector2,
  type Texture
} from 'three'
import { seeded } from '../../../../mock/data'
import { noise } from './noise'
import { settings, type Setting } from './styles'

const tau = 2 * Math.PI

// The entire clearing is three-dimensional, with a scalloped bank below the
// grass line. All grass roots and stones sample the same surface as the soil.
export function clearing(key: Setting, pot: boolean, grain: Texture, clock: { value: number }) {
  const theme = settings[key],
    snow = key === 'snow'
  const rnd = seeded('meadow-v2')
  const group = new Group()
  const radius = pot ? 1.82 : 9.65
  const y = (x: number, z: number) => {
    const r = Math.hypot(x, z)
    if (pot) return 0.15 - r * r * 0.049 + noise(x * 4, z * 4) * 0.06
    return (
      0.086 -
      0.009 * r * r -
      (r / radius) ** 4 * 1.43 -
      8 * Math.max(0, (r / radius - 0.85) / 0.15) ** 2 +
      (0.24 * noise(x * 0.86, z * 0.68) + 0.46 * noise(x * 0.32 + 8, z * 0.42) - 0.27) * Math.min(1, r * 0.46)
    )
  }
  const earth = new PlaneGeometry(radius * 2, radius * 2, 112, 112)
  const attr = earth.getAttribute('position')
  const colors = []
  for (let i = 0; i < attr.count; i++) {
    // Map the square grid onto a disc. The pot's soil ends inside the lip.
    const u = attr.getX(i) / radius,
      v = -attr.getY(i) / radius
    const x = radius * u * Math.sqrt(1 - v * v * 0.5),
      z = radius * v * Math.sqrt(1 - u * u * 0.5)
    attr.setXYZ(i, x, y(x, z), z)
    const mix = Math.min(0.87, Math.hypot(x, z) * 0.165)
    const color = new Color(theme.shadow).lerp(new Color(theme.grass), mix * (0.54 + noise(x * 1.3, z) * 0.43))
    colors.push(color.r, color.g, color.b)
  }
  earth.setAttribute('color', new Float32BufferAttribute(colors, 3))
  earth.computeVertexNormals()
  const turf = new Mesh(
    earth,
    new MeshStandardMaterial({ vertexColors: true, roughness: 0.9, bumpMap: grain, bumpScale: 0.1 })
  )
  turf.receiveShadow = true
  group.add(turf)
  if (pot) {
    function turn(profile: number[][], hex: string, metalness: number) {
      const lathe = new LatheGeometry(
        profile.map(([r, h]) => new Vector2(r, h)),
        96
      )
      const mesh = new Mesh(
        lathe,
        new MeshStandardMaterial({ color: hex, roughness: 0.28, metalness, side: DoubleSide })
      )
      mesh.receiveShadow = mesh.castShadow = true
      group.add(mesh)
    }
    turn(
      [
        [0, -1.08],
        [1.42, -1.08],
        [1.44, -0.98],
        [1.4, -0.94],
        [1.58, -0.87],
        [1.75, -0.72],
        [1.94, -0.28],
        [2.05, -0.22],
        [2.09, -0.13],
        [2.05, -0.06],
        [1.89, -0.05],
        [1.77, -0.09],
        [1.75, -0.26]
      ],
      '#407e79',
      0.16
    )
    for (const [r, h] of [
      [2.085, -0.16],
      [1.88, -0.43],
      [1.44, -1.04]
    ]) {
      turn(
        [
          [r - 0.01, h - 0.02],
          [r + 0.012, h],
          [r + 0.02, h + 0.024]
        ],
        '#e9b464',
        0.42
      )
    }
    turn(
      [
        [0, -1.1],
        [2.92, -1.1],
        [3.09, -1.19],
        [3.08, -1.36],
        [2.83, -1.46],
        [2.66, -3.2]
      ],
      '#473d42',
      0.08
    )
  }

  // Round the scree and vary mineral color, relief and baked occlusion at ground level.
  const stone = new IcosahedronGeometry(1, 2)
  const position = stone.getAttribute('position')
  const tint = []
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      z = position.getZ(i),
      h = position.getY(i)
    const swell = 0.93 + 0.16 * noise(x * 3 + h, z * 3)
    position.setXYZ(i, x * swell, h * swell, z * swell)
    const light = (0.59 + 0.28 * h) * (0.77 + noise(x * 13, z * 11) * 0.54)
    tint.push(light, light, light)
  }
  stone.setAttribute('color', new Float32BufferAttribute(tint, 3))
  const rocks = new InstancedMesh(
    stone,
    new MeshStandardMaterial({
      roughness: key === 'bamboo' ? 0.37 : 0.89,
      vertexColors: true,
      bumpMap: grain,
      bumpScale: 0.063
    }),
    pot ? 44 : 224
  )
  const obj = new Object3D()
  for (let i = 0; i < rocks.count; i++) {
    const a = rnd() * tau,
      r = pot ? 0.65 + rnd() : 1.23 + rnd() ** 1.35 * 6.2
    const x = Math.sin(a) * r,
      z = Math.cos(a) * r
    const size = (0.066 + rnd() ** 3 * 0.37) * (pot ? 0.38 : Math.min(1.75, r * 0.36))
    obj.position.set(x, y(x, z) - size * 0.21, z)
    obj.rotation.set(rnd() * 0.62, rnd() * tau, rnd() * 0.42)
    obj.scale.set(size * 1.43, size * (0.57 + rnd() * 0.43), size * 0.84)
    obj.updateMatrix()
    rocks.setMatrixAt(i, obj.matrix)
    rocks.setColorAt(
      i,
      new Color(theme.rock).lerp(new Color(theme.grass), rnd() * 0.42).multiplyScalar(0.5 + rnd())
    )
  }
  rocks.receiveShadow = rocks.castShadow = true
  group.add(rocks)

  const vertices: number[] = [],
    tints: number[] = [],
    flex: number[] = []
  const blade = (x: number, h: number, z: number, a: number, size: number, width: number, tone: Color) => {
    const dx = Math.sin(a),
      dz = Math.cos(a)
    vertices.push(
      x - dz * width,
      h,
      z + dx * width,
      x + dz * width,
      h,
      z - dx * width,
      x + dx * size * 0.5,
      h + size,
      z + dz * size * 0.5
    )
    for (const k of [0.39, 0.46, 1.4]) tints.push(tone.r * k, tone.g * k, tone.b * k)
    flex.push(0, 0, size)
  }
  const flowers = new InstancedMesh(
    new IcosahedronGeometry(1),
    new MeshLambertMaterial({
      emissive: theme.night ? theme.flower : '#61451d',
      emissiveIntensity: theme.night ? 0.96 : 0.27
    }),
    pot ? 160 : 1650
  )
  flowers.count = 0
  const amount = pot ? 990 : snow ? 1250 : 7450
  for (let i = 0; i < amount; i++) {
    const a = rnd() * tau,
      r = pot ? 0.44 + rnd() * 1.35 : 0.98 + rnd() * 7.42
    const x = Math.sin(a) * r,
      z = Math.cos(a) * r,
      h = y(x, z) - 0.015
    const tint = new Color(theme.shadow).lerp(new Color(theme.grass), (0.3 + rnd() * 0.68) * Math.min(1, r * 0.57))
    const size = (0.068 + rnd() ** 2 * 0.32) * (pot ? 0.53 : 1)
    for (let j = 0; j < 5; j++) blade(x, h, z, j * 2.4 + a, size * (0.38 + rnd() * 0.84), 0.019, tint)
    if (!snow && rnd() < 0.106 && noise(x * 0.63, z * 0.63) > 0.38) {
      const color = new Color(rnd() < 0.63 ? theme.flower : key === 'moon' ? '#af8dff' : '#ffc238')
      const scale = (0.019 + rnd() * 0.049) * (pot ? 0.64 : 1)
      for (let j = 0; j < 3 && flowers.count < flowers.instanceMatrix.count; j++) {
        obj.position.set(
          x + Math.sin(a + 2.1 * j) * 0.05,
          h + size * 0.88 + rnd() * 0.074,
          z + Math.cos(a + j * 2) * 0.043
        )
        obj.rotation.set(rnd(), a, rnd())
        obj.scale.set(scale, scale * 0.61, scale)
        obj.updateMatrix()
        flowers.setMatrixAt(flowers.count, obj.matrix)
        flowers.setColorAt(flowers.count++, color)
      }
    }
  }
  const blades = new BufferGeometry()
  blades.setAttribute('position', new Float32BufferAttribute(vertices, 3))
  blades.setAttribute('color', new Float32BufferAttribute(tints, 3))
  blades.setAttribute('flex', new Float32BufferAttribute(flex, 1))
  blades.computeVertexNormals()
  const grassMat = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide })
  grassMat.onBeforeCompile = (shader) => {
    shader.uniforms.clock = clock
    shader.vertexShader =
      'uniform float clock; attribute float flex;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\ntransformed.x += flex*.24*sin(clock*1.88 + position.x + position.z);'
      )
  }
  const grass = new Mesh(blades, grassMat)
  grass.receiveShadow = true
  group.add(grass, flowers)
  return group
}
