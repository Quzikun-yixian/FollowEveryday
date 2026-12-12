import {
  Color, DataTexture, DoubleSide, InstancedMesh, LinearFilter, LinearMipmapLinearFilter,
  MeshLambertMaterial, Object3D, PlaneGeometry, Vector3
} from 'three'

// 一张共享的阔叶纹理。叶缘、主脉、侧脉都在叶面坐标中生成，缩小时使用 mipmap。
function leafTexture() {
  const w = 96, h = 128
  const pixels = new Uint8Array(w * h * 4)
  for (let y = 0; y < h; y++) {
    const t = (y + .5) / h
    const radius = .96 * Math.pow(Math.sin(t * Math.PI), .64) * (1.13 - .36 * t)
      * (1 + .018 * Math.sin(t * 59) + .012 * Math.sin(t * 123))
    for (let x = 0; x < w; x++) {
      const u = Math.abs((x + .5) / w * 2 - 1)
      const edge = u / radius
      const veins = Math.abs(Math.sin((t - .29 * u ** 1.45) * 21))
      const midrib = Math.max(0, 1 - u / (.06 - t * .032))
      const detail = midrib * .55 + Math.max(0, 1 - veins * 5) * .24 * (1 - u) +
        Math.max(0, edge - .87) * 1.4
      const v = .55 + .34 * t + .055 * Math.cos(u * 5) + .02 * Math.sin(x * 317 + y * 23)
      const i = (y * w + x) * 4
      pixels[i] = Math.min(255, 255 * (v + detail * 1.35))
      pixels[i + 1] = Math.min(255, 255 * (v + detail))
      pixels[i + 2] = Math.min(255, 255 * (v + detail * .44))
      pixels[i + 3] = edge <= 1 ? 255 : 0
    }
  }
  const map = new DataTexture(pixels, w, h)
  map.generateMipmaps = true
  map.minFilter = LinearMipmapLinearFilter
  map.magFilter = LinearFilter
  map.needsUpdate = true
  return map
}

// 叶片从叶柄向外弯曲，两侧沿中脉微微上卷。不同叶片共享几何体和纹理。
export function leafAssets() {
  const geometry = new PlaneGeometry(1, 1, 2, 3)
  const p = geometry.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i), t = p.getY(i) + .5
    p.setXYZ(i, u, t, .16 * Math.sin(t * Math.PI) + .29 * u * u - .13 * t)
  }
  geometry.computeVertexNormals()
  return { geometry, map: leafTexture() }
}

export function leafBatch(id: string, count: number, assets: ReturnType<typeof leafAssets>) {
  const mesh = new InstancedMesh(assets.geometry, new MeshLambertMaterial({
    map: assets.map, alphaTest: .43, side: DoubleSide
  }), count)
  mesh.name = id
  const transform = new Object3D()
  mesh.count = 0
  function add(p: Vector3, angle: number, inclination: number, roll: number, size: number, color: Color) {
    transform.position.copy(p)
    transform.rotation.set(inclination, angle, roll, 'YXZ')
    transform.scale.set(size * .84, size, size)
    transform.updateMatrix()
    mesh.setMatrixAt(mesh.count, transform.matrix)
    mesh.setColorAt(mesh.count, color)
    mesh.count++
  }
  return { mesh, add }
}
