import {
  AdditiveBlending,
  BufferGeometry,
  Float32BufferAttribute,
  NormalBlending,
  Points,
  ShaderMaterial
} from 'three'
import { seeded } from '../../../../mock/data'
import type { Setting } from './styles'

// Snow, airborne seeds, ember glints and fireflies follow different trajectories.
// Halos use the same depth test as their core so they disappear behind the trunk.
export function airborne(scene: Setting, time: { value: number }) {
  const snow = scene === 'snow',
    fireflies = scene === 'moon'
  const rain = scene === 'bamboo'
  const count = rain ? 890 : snow ? 720 : fireflies ? 138 : 185
  const rnd = seeded('wind')
  const coords = Array.from({ length: count * 3 }, () => rnd())
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(coords, 3))
  const material = new ShaderMaterial({
    uniforms: { time, rain: { value: +rain }, snow: { value: +snow }, glow: { value: +fireflies } },
    transparent: true,
    depthWrite: false,
    blending: snow ? NormalBlending : AdditiveBlending,
    vertexShader: `
      uniform float time, snow, glow, rain;
      varying float alpha;
      void main(){
        float k = position.x * 18.4;
        float stepY = fract(position.y + time*(.008 + .012*position.z - .071*snow));
        vec3 p = vec3(position.x*22.-11.,stepY*14.-1.,position.z*14.-7.);
        p.x += sin(k+time*.57)*.66 + cos(p.y*.53+time*.19)*.6;
        p.y *= 1.-glow*.57;
        p.y += glow*.41*sin(k*.32+time);
        vec4 viewP = modelViewMatrix*vec4(p,1.);
        gl_Position = projectionMatrix*viewP;
        float blur = smoothstep(1.,7.,abs(-viewP.z-18.));
        alpha = (.35+.65*pow(.5+.5*sin(time*1.58+position.y*170.),2.))*(1.-blur*.4);
        alpha *= smoothstep(0.,.09,stepY)*(1.-smoothstep(.9,1.,stepY));
        if(rain>.5) alpha*=.44;
        gl_PointSize = 16.*rain+ (4.+12.*glow+blur*7.+position.y*4.)*min(2.,projectionMatrix[1][1]*5.);
      }`,
    fragmentShader: `
      varying float alpha;
      uniform float glow,snow,rain;
      void main(){
        float d = length(gl_PointCoord-.5);
        float a = exp(-d*d*172.)+.29*exp(-d*d*19.);
        if (rain>.5) {
          vec2 q=gl_PointCoord-.5;
          a=exp(-abs(q.x+q.y*.16)*55.-q.y*q.y*8.);
        }
        vec3 tint = mix(vec3(1.,.84,.51),vec3(.6,1.,.43),glow);
        gl_FragColor = vec4(mix(tint,vec3(.95,.99,1.),snow+rain),alpha*a);
      }`
  })
  const motes = new Points(geometry, material)
  motes.frustumCulled = false
  return motes
}
