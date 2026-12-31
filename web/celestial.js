import * as T from 'three'
import { V, solar, sun, probe, tint, clamp } from './astronomy.js'

const tau = Math.PI * 2
export const shader = (values, vertexShader, fragmentShader, extra = {}) =>
  new T.ShaderMaterial({
    uniforms: Object.fromEntries(Object.entries(values).map(([k, value]) => [k, { value }])),
    vertexShader,
    fragmentShader,
    ...extra,
  })
const sphere = new T.SphereGeometry(1, 112, 76)
const quad = new T.PlaneGeometry(2, 2)
export const add = { transparent: true, blending: T.AdditiveBlending, depthWrite: false }
const vs = `varying vec3 norm;varying vec3 eye;varying vec2 v;
void main(){
 v=uv;norm=normalize(mat3(modelMatrix)*normal);
 eye=cameraPosition-(modelMatrix*vec4(position,1.)).xyz;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`
export const planeVS = `varying vec2 v;
void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`
const plasmaFS = `
uniform sampler2D tex;
uniform float time;
uniform vec3 tint;
varying vec3 norm;varying vec3 eye;varying vec2 v;
void main(){
 vec2 p=v;
 vec3 q=texture2D(tex,p).rgb;
 vec2 warp=vec2(cos(time*.23+q.g*12.),sin(q.b*10.+time*.3))*.0016;
 float c=texture2D(tex,p+warp).r;
 float f=texture2D(tex,p*3.0-warp*.65).r;
 float hot=clamp(.79*c+.24*f+.11*sin(q.g*14.+q.b*11.+time*.18),0.,1.);
 float edge=1.-max(0.,dot(normalize(norm),normalize(eye)));
 float strand=smoothstep(.74,.98,hot);
 float val=.28+.97*hot+.11*strand+.23*pow(edge,2.);
 vec3 light=tint*vec3(val,pow(val,1.87),pow(val,3.0));
 light+=vec3(.28,.24,.12)*strand+pow(edge,6.)*vec3(.3,.56,.39);
 gl_FragColor=vec4(light,1.);
}`
const haloFS = `
uniform sampler2D tex;uniform float time;uniform vec3 tint;
varying vec2 v;
void main(){
 vec2 p=(v-.5)*6.;
 float d=length(p);float a=atan(p.y,p.x)/6.283185+.5;
 float x=max(.0,d-1.);
 float w=texture2D(tex,vec2(a,x*.15+time*.007)).b;
 vec2 st=vec2(a+.0015*w+x*.013,x*.15-time*.013);
 float s=texture2D(tex,st).r;
 float t=texture2D(tex,st*2.+vec2(.03,0.)).r;
 float flare=pow(clamp(.52*w+.39*s+.27*t,0.,1.),4.);
 float uv=pow(s,2.)*.78+pow(t,3.)*.33;
 float l=1.8*exp(-x*66.)+.48*exp(-x*12.)+1.47*flare*exp(-x*(5.+8.*w))
 +uv*exp(-x*8.)+.21*exp(-x*2.)+.34*pow(w,3.)*exp(-x*3.);
 l*=smoothstep(.965,1.001,d)*(1.-smoothstep(2.2,3.,d));
 gl_FragColor=vec4(tint*vec3(l,.81*l*l+.21*l,.59*l*l+.2*l),1.);
}`
export function star(textures, scene) {
  const g = new T.Group(),
    plasma = new T.Mesh(
      sphere,
      shader({ tex: textures.plasma, time: 0, tint: V(1.42, 0.79, 0.2) }, vs, plasmaFS),
    )
  const halo = new T.Mesh(
    quad,
    shader({ tex: textures.plasma, time: 0, tint: V(1, 0.58, 0.14) }, planeVS, haloFS, add),
  )
  const arcs = [],
    p = []
  // Curved magnetic loops in the visible limb plane. Adjacent field lines share footpoints.
  for (let j = 0; j < 24; j++) {
    let a = j * 2.407,
      span = 0.012 + ((j * 17) % 13) * 0.0076,
      h = (0.017 + ((j * 19) % 23) * 0.006) * (j % 4 === 1 ? 1 : 0.52)
    for (let m = 0; m < 15; m++) {
      let phase = m * 0.48
      for (let k = 0; k < 36; k++) {
        for (let u of [k / 36, (k + 1) / 36]) {
          let t = a + (u - 0.5) * span * 2 + 0.021 * Math.sin(u * 5 + phase) * Math.sin(Math.PI * u)
          let r = 0.99 + Math.sin(Math.PI * u) * (h + 0.009 * Math.cos(phase + u * 6) + m * 0.0017)
          p.push(r * Math.cos(t), r * Math.sin(t), 0)
          arcs.push(a, u, phase)
        }
      }
    }
  }
  let geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  geo.setAttribute('loopData', new T.Float32BufferAttribute(arcs, 3))
  let loops = new T.LineSegments(
    geo,
    shader(
      { time: 0, tint: V(1, 0.31, 0.04) },
      `
 uniform float time;attribute vec3 loopData;varying float power;
 void main(){
 float a=loopData.x,t=loopData.y,m=loopData.z;
 power=.017+.20*pow(.5+.5*sin(m+time*.65+a*3.+t*4.),3.);
 float k=.88+.18*sin(time*.44+3.*a)+.06*cos(m+time+t*10.);
 vec3 p=normalize(position)*(1.+(length(position)-1.)*k);
 gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
 }`,
      `varying float power;uniform vec3 tint;
 void main(){gl_FragColor=vec4(tint*power,1.);}`,
      add,
    ),
  )
  g.add(plasma, halo, loops)
  scene.add(g)
  return function (cam, pos, r, time, ci = null) {
    const distance = cam.position.distanceTo(pos) / r
    g.visible = distance < 350 && distance > 1.01
    if (!g.visible) return
    g.position.copy(pos)
    g.scale.setScalar(r)
    plasma.rotation.set(0.05, 0.024 * time, -0.2)
    const c = ci === null ? [1.42, 0.79, 0.21] : tint(ci).map((x) => x * 1.23)
    for (let m of [plasma, halo, loops]) {
      m.material.uniforms.time.value = time
      m.material.uniforms.tint.value.set(...c)
    }
    // A tangent ring spans the apparent, not the equatorial, radius of the photosphere.
    const r0 = 1 / Math.sqrt(1 - 1 / (distance * distance))
    halo.lookAt(cam.position)
    loops.quaternion.copy(halo.quaternion)
    halo.scale.setScalar(3 * r0)
    loops.rotateZ(time * 0.018)
    loops.scale.setScalar(r0)
    loops.visible = distance < 19
    halo.visible = distance < 80
  }
}
const atmoFS = `varying vec3 norm;varying vec3 eye;varying vec2 v;uniform vec3 light;uniform vec3 colour;
 void main(){
 float mu=abs(dot(normalize(eye),normalize(norm)));
 float glow=pow(1.-mu,5.)*smoothstep(-.55,.55,dot(normalize(norm),light));
 gl_FragColor=vec4(colour*glow,1.);
 }`
const planetFS = `
varying vec3 norm;varying vec3 eye;varying vec2 v;
uniform vec3 light; uniform sampler2D day,night,clouds,tex;
uniform float time;uniform int kind;uniform vec3 colour;uniform vec3 pole;
float ring(float r) {
 return smoothstep(1.29,1.35,r)*(1.-smoothstep(2.19,2.21,r))*(1.-.7*exp(-pow(abs(r-1.92)*27.,2.)));
}
void main(){
 vec3 N=normalize(norm),V=normalize(eye);
 float mu=clamp(dot(N,V),0.,1.),l=dot(N,light);
 float edge=1.-mu;
 float diff=smoothstep(-.19,.74,l);
 float rim=pow(edge,3.5);
 vec3 col;
 if(kind==2){
  vec3 raw=texture2D(day,v).rgb;
  vec3 cities=texture2D(night,v).rgb;
  float cl=texture2D(clouds,v+vec2(time*.001,0)).a;
  vec3 atmosphere=vec3(.11,.47,1.);
  float sea=smoothstep(.01,.14,raw.b-raw.r);
  float shine=pow(max(.0,dot(reflect(-light,N),V)),38.)*sea;
  vec3 dayc=mix(pow(raw,vec3(1.05))*vec3(1.12,1.25,1.35),vec3(1.),min(1.,cl*1.12));
  col=dayc*(.08+.99*pow(max(.0,l),.52)) + (1.-smoothstep(-.24,.08,l))*(cities*vec3(1.63,1.32,1.)+vec3(.008,.018,.05));
  col+=atmosphere*(.036+.1*edge+.63*rim)*(.28+diff);
  col+=vec3(.85,.46,.25)*shine*diff+vec3(.8,.26,.057)*exp(-abs(l)*12.)*(.24+1.5*rim);
  col+=vec3(.62,.8,1.)*pow(edge,9.)*smoothstep(-.46,.4,l);
 }else{
  vec3 gran=texture2D(tex,v).rgb;
  vec3 base=colour*(.69+gran.r*.44);
  if(kind==4||kind==5){
    float u=v.y+.002*gran.g+.004*gran.b;
    float cloud=.66+.15*sin(u*74.+sin(u*30.))+.065*sin(u*447.)+.036*cos(u*1143.)+.11*gran.g;
    base=mix(colour,vec3(.77,.87,1.),smoothstep(.27,.5,abs(u-.5))*.56)*cloud;
    if(kind==4)base+=vec3(.22,.105,.031)*sin(u*41.+sin(u*29.))+.09*gran.r;
  }
  if(kind==5){
    float reach=-dot(N,pole)/(dot(light,pole)+.0001);
    if(reach>0.)base*=1.-.69*ring(length(N+reach*light));
  }
  float scatter=kind==0||kind==8?.07:.31;
  col=base*(.044+pow(max(.0,l),.57))+
    (colour+.13)*scatter*rim*(.09+diff)+vec3(.48,.36,.19)*pow(edge,8.)*smoothstep(-.4,.25,l);
 }
 gl_FragColor=vec4(col,1.);
}`
export function world(scene, tex, index, r, colour) {
  let g = new T.Group()
  g.scale.setScalar(r)
  let light = V(),
    pole = V(0, 1, 0)
  let ball = new T.Mesh(
    sphere,
    shader(
      {
        kind: index,
        day: tex.day,
        night: tex.night,
        clouds: tex.clouds,
        tex: tex.plasma,
        time: 0,
        pole,
        light,
        colour: V(...colour),
      },
      vs,
      planetFS,
    ),
  )
  g.add(ball)
  if (index === 2) {
    let rim = new T.Mesh(
      sphere,
      shader({ light, colour: V(0.16, 0.57, 1.3) }, vs, atmoFS, { ...add, side: T.BackSide }),
    )
    rim.scale.setScalar(1.016)
    g.add(rim)
  }
  if (index === 5) {
    g.rotation.set(0.23, 0, -0.4)
    pole.applyQuaternion(g.quaternion)
    let rings = new T.Mesh(
      new T.RingGeometry(1.185, 2.25, 256),
      shader(
        { light, tex: tex.plasma },
        `
   varying vec3 p;void main(){p=mat3(modelMatrix)*position/.69;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        `
    varying vec3 p; uniform vec3 light;uniform sampler2D tex;
    void main(){
      float d=length(p);
      float w=smoothstep(1.19,1.54,d)*(1.-smoothstep(2.22,2.25,d));
      float stripe=.47+.23*texture2D(tex,vec2(d,.41)).r+.13*cos(d*232.)+.044*sin(d*940.)+.048*sin(d*634.);
      w*=.47+stripe;
      w*=1.-.86*exp(-pow(abs(d-1.94)*27.,4.));
      w*=1.-.48*exp(-pow(abs(d-2.165)*152.,2.));
      float shade=dot(p,light)<0.?smoothstep(.946,1.01,length(cross(p,light))):1.;
      vec3 c=mix(vec3(.55,.51,.47),vec3(1.,.89,.74),w);
      gl_FragColor=vec4(c*(.48+stripe)*(.07+.93*shade),min(1.,w));
    }`,
        { transparent: true, side: T.DoubleSide, depthWrite: false },
      ),
    )
    rings.rotation.x = -Math.PI / 2
    g.add(rings)
  }
  scene.add(g)
  return (pos, origin, time, visible) => {
    g.visible = !!visible
    if (!visible) return
    g.position.copy(pos)
    ball.rotation.y = index === 2 ? -2.86 + time * 0.012 : time * 0.034
    ball.material.uniforms.time.value = time
    light.copy(origin).sub(pos).normalize()
  }
}
export function voyager(scene) {
  const g = new T.Group()
  g.position.copy(probe)
  const silver = new T.MeshStandardMaterial({
    color: 0xbec9d4,
    metalness: 0.52,
    roughness: 0.44,
    side: T.DoubleSide,
  })
  const gold = new T.MeshStandardMaterial({ color: 0xebaa43, metalness: 0.58, roughness: 0.35 })
  const dark = new T.MeshStandardMaterial({ color: 0x202334, metalness: 0.33, roughness: 0.6 })
  const ink = new T.MeshStandardMaterial({ color: 0x080912, roughness: 0.86 })
  const dish = new T.MeshStandardMaterial({
    color: 0xe1dbcf,
    metalness: 0.38,
    roughness: 0.55,
    side: T.DoubleSide,
  })
  function part(geo, mat, x, y, z) {
    const mesh = new T.Mesh(geo, mat)
    mesh.position.set(x, y, z)
    g.add(mesh)
    return mesh
  }
  function drum(r, h, mat, x, y, z, n = 40) {
    let m = part(new T.CylinderGeometry(r, r, h, n), mat, x, y, z)
    m.rotation.x = Math.PI / 2
    return m
  }
  function box(x, y, z, a, b, c, mat) {
    return part(new T.BoxGeometry(a, b, c), mat, x, y, z)
  }
  function strut(start, end, r = 0.007, mat = silver) {
    const delta = end.clone().sub(start)
    const q = part(
      new T.CylinderGeometry(r, r, delta.length(), 6),
      mat,
      ...start.clone().lerp(end, 0.5).toArray(),
    )
    q.quaternion.setFromUnitVectors(V(0, 1), delta.normalize())
    return q
  }
  const profile = Array.from({ length: 24 }, (_, j) => new T.Vector2(0.02 + j * 0.025, j * j * 0.000278))
  let m = part(new T.LatheGeometry(profile, 80), dish, 0, 0, 0)
  m.rotation.x = Math.PI / 2
  for (let a of [0, 1, 2, 3]) {
    const k = (tau * a) / 4 + 0.73
    strut(V(0.54 * Math.cos(k), 0.54 * Math.sin(k), 0.128), V(0, 0, 0.43), 0.009, dark)
  }
  for (let i = 0; i < 9; i++) {
    let k = (i * tau) / 9
    strut(V(0.55 * Math.cos(k), 0.55 * Math.sin(k), 0.134), V(0, 0, -0.035), 0.011, silver)
  }
  drum(0.08, 0.14, ink, 0, 0, 0.433)
  drum(0.085, 0.026, gold, 0, 0, 0.482)
  drum(0.03, 0.098, silver, 0, 0, 0.536)
  drum(0.33, 0.18, ink, 0, 0, -0.185, 10)
  drum(0.34, 0.025, gold, 0, 0, -0.09, 10)
  drum(0.34, 0.02, silver, 0, 0, -0.276, 10)
  for (let i = 0; i < 10; i++) {
    let a = (i * tau) / 10
    box(
      0.32 * Math.cos(a),
      0.32 * Math.sin(a),
      -0.177,
      0.055,
      0.16,
      0.155,
      i % 3 ? dark : gold,
    ).rotation.z = a
  }
  // Disc and its concentric grooves on the instrument bus.
  for (let i = 0; i < 10; i++) {
    let r = i === 9 ? 0.017 : 0.118 - i * 0.009
    drum(r, 0.006, i % 2 ? gold : silver, 0.369, 0, -0.197).rotation.y = Math.PI / 2
    g.children.at(-1).position.x += i * 0.001
  }
  for (let i = 0; i < 11; i++) {
    let x = -0.22 - i * 0.103,
      y = 0.019 * i
    for (let j of [-1, 1]) {
      strut(V(x, y + 0.035 * j, -0.2), V(x - 0.103, y + 0.019 + 0.035 * j, -0.2), 0.005)
      strut(V(x, y + 0.035 * j, -0.2), V(x - 0.103, y + 0.019 - 0.035 * j, -0.2), 0.003, gold)
    }
  }
  box(-1.37, 0.21, -0.19, 0.23, 0.2, 0.19, gold)
  box(-1.41, 0.22, -0.076, 0.16, 0.11, 0.09, ink)
  for (let i = 0; i < 2; i++) drum(0.048, 0.13, ink, -1.34 - i * 0.144, 0.21, 0.04)
  strut(V(0.19, 0.21, -0.19), V(1.9, 1.15, -0.28), 0.007)
  for (let i = 0; i < 11; i++) {
    let x = 0.2 + i * 0.139,
      y = 0.21 + 0.077 * i
    strut(V(x, y + 0.052, -0.25), V(x + 0.139, y + 0.077 + 0.052, -0.25), 0.0045)
    strut(V(x, y + 0.052, -0.25), V(x + 0.139, y + 0.077, -0.19), 0.005)
  }
  box(1.9, 1.15, -0.28, 0.086, 0.038, 0.05, gold)
  strut(V(0.31, -0.15, -0.19), V(1.27, -0.41, -0.19), 0.038, dark)
  for (let j = 0; j < 3; j++) {
    let x = 0.64 + 0.21 * j,
      y = -0.255 - 0.054 * j
    box(x, y, -0.18, 0.196, 0.13, 0.123, ink).rotation.z = -0.24
    for (let k = 0; k < 7; k++)
      box(
        x + (k - 3) * 0.024,
        y - (k - 3) * 0.006,
        -0.18,
        0.008,
        0.175,
        0.159,
        k === 1 ? gold : dark,
      ).rotation.z = -0.24
  }
  for (let i of [-1, 1]) strut(V(0, -0.29, -0.17), V(i * 1.24, -2.04, -0.8), 0.005)
  g.rotation.set(-0.21, 0.16, -0.19)
  scene.add(g)
  const light = new T.DirectionalLight(0xffedde, 4.65)
  light.position.set(-4, 5, 3)
  scene.add(light)
  const fill = new T.DirectionalLight(0x91c9ff, 3.1)
  fill.position.set(2, 1, -2)
  scene.add(fill)
  scene.add(new T.AmbientLight(0xadbce5, 0.66))
  return g
}
