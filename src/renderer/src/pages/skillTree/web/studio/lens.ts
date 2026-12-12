import {
  LinearMipmapLinearFilter,
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector2,
  WebGLRenderTarget,
  type WebGLRenderer
} from 'three'
import { settings, type Setting } from './styles'

// Combine broad and narrow radii from a linear-light mip chain. The shafts sample
// actual occlusion from branches and leaves between each fragment and the light.
export function lens(renderer: WebGLRenderer) {
  const target = new WebGLRenderTarget(1, 1, {
    generateMipmaps: true,
    minFilter: LinearMipmapLinearFilter,
    samples: 2
  })
  const frame = new Vector2()
  const pass = new Scene()
  const eye = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const uniforms = {
    image: { value: target.texture },
    night: { value: 0 },
    source: { value: new Vector2() },
    aspect: { value: 1 }
  }
  const material = new ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: `
      varying vec2 vUv;
      void main(){
        vUv=uv;
        gl_Position=vec4(position.xy,0.,1.);
      }`,
    fragmentShader: `
      varying vec2 vUv;
      uniform sampler2D image;
      uniform float night, aspect;
      uniform vec2 source;
      float luma(vec3 c) { return dot(c,vec3(.2126,.7152,.0722)); }
      void main() {
        vec2 p=vUv;
        vec3 raw=texture2D(image,p).rgb;
        vec3 blur=textureLod(image,p,2.15).rgb;
        vec3 halo=textureLod(image,p,4.3).rgb;
        vec3 haze=textureLod(image,p,6.5).rgb;
        vec3 c=mix(raw,blur,.054);
        c+=max(blur-.43,0.)*.18+max(halo-.32,0.)*.22+max(haze-.22,0.)*.14;
        vec2 ray=source-p;
        float r=length(ray*vec2(aspect,1.));
        if(r<.83) {
          float jitter = fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
          vec3 glow=vec3(0.);
          for (int j=0; j<12; j++){
            vec2 s=p+ray*(float(j)+jitter)*.067;
            glow+=max(vec3(0.),textureLod(image,s,2.).rgb-.38);
          }
          c+=glow*(.037-.013*night)*(1.-smoothstep(.08,.83,r));
        }
        // Filmic roll-off, cool lifted shadows, warm highlights and subtle grain.
        float vig = smoothstep(.18,.72,length(p-.5));
        c*=1.-.31*vig;
        c = mix(vec3(luma(c)),c,1.08);
        c = max(vec3(0.),c)*vec3(1.05,1.018,.985);
        c = c*(1.34+c*.25)/(.99+.58*c);
        c += vec3(.002,.005,.009)*(1.-smoothstep(.0,.13,luma(c)));
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
        gl_FragColor.rgb+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)*.009;
      }`
  })
  const quad = new Mesh(new PlaneGeometry(2, 2), material)
  quad.frustumCulled = false
  pass.add(quad)
  return {
    draw(scene: Scene, camera: OrthographicCamera, key: Setting, source: Vector2) {
      renderer.getDrawingBufferSize(frame)
      const scale = Math.min(1, Math.sqrt(2500000 / (frame.x * frame.y)))
      target.setSize(Math.round(frame.x * scale), Math.round(frame.y * scale))
      uniforms.night.value = +settings[key].night
      uniforms.source.value.copy(source)
      uniforms.aspect.value = frame.x / frame.y
      renderer.setRenderTarget(target)
      renderer.render(scene, camera)
      renderer.setRenderTarget(null)
      renderer.render(pass, eye)
    },
    dispose() {
      target.dispose()
      quad.geometry.dispose()
      material.dispose()
    }
  }
}
