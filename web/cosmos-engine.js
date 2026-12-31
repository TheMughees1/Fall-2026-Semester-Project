import * as T from 'three'
import { data } from './ui.js'
import { clamp, lerp, smooth, LY, center, solar, V, sun, probe, tint, place } from './astronomy.js'
import { shader, planeVS, add, star, world, voyager } from './celestial.js'
const tau = Math.PI * 2
const { sin, cos, log10, pow, exp, min, max } = Math
function seeded(seed) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
}
async function loadTextures() {
  const table = {}
  await Promise.all(
    ['plasma', 'ether', 'spiral', 'clouds', 'day', 'night'].map(async (k) => {
      const img = new Image()
      const url = URL.createObjectURL(
        new Blob([data(k)], {
          type: 'image/' + (['day', 'night'].includes(k) ? 'jpeg' : k === 'clouds' ? 'png' : 'webp'),
        }),
      )
      try {
        img.src = url
        await img.decode()
      } finally {
        URL.revokeObjectURL(url)
      }
      const tex = new T.Texture(img)
      tex.wrapS = T.RepeatWrapping
      tex.wrapT = T.ClampToEdgeWrapping
      tex.needsUpdate = true
      table[k] = tex
    }),
  )
  return table
}
const pointVS = `attribute vec3 colour;
attribute float scale;
uniform float ratio;
uniform float growth;
uniform float alpha;
uniform float mode;
uniform float time;
uniform float shell;
varying vec4 rgb;
void main(){
 vec4 p=modelViewMatrix*vec4(position,1.);
 float range=length(p.xyz);
 float shift=mode==0.?1.:clamp(shell/range,.29,5.);
 float flicker=.93+.07*sin(position.x*5.+time*1.32);
 float k=scale*growth*shift;
 rgb=vec4(colour,alpha*flicker*min(1.,.3+k*.68));
 if(mode==1.){
  k=scale*clamp(pow(165000./max(1200.,range),.49),1.95,5.1);
  if(scale>=2.)k*=2.27;else k=clamp(k*1.73,2.96,7.);
  rgb.a*=smoothstep(6.,48.,range)*min(1.,k*1.36);
 }
 gl_Position=projectionMatrix*p;
 gl_PointSize=clamp(k*ratio,1.,64.);
}`
const pointFS = `varying vec4 rgb;
void main(){
 vec2 p=gl_PointCoord*2.-1.;
 float d=dot(p,p);
 if(d>1.) discard;
 float f=4.*exp(-36.*d)+.81*exp(-8.*d)+.12*exp(-2.*d);
 gl_FragColor=vec4(rgb.rgb*f,rgb.a*(1.-d));
}`
function points(group, coords, colors, sizes, mode = 0) {
  const geo = new T.BufferGeometry()
  for (let [key, arr, n] of [
    ['position', coords, 3],
    ['colour', colors, 3],
    ['scale', sizes, 1],
  ])
    geo.setAttribute(key, new T.Float32BufferAttribute(arr, n))
  const mat = shader({ ratio: 1, growth: 1, alpha: 1, time: 0, mode, shell: 1 }, pointVS, pointFS, add)
  const mesh = new T.Points(geo, mat)
  mesh.frustumCulled = false
  group.add(mesh)
  function set(time, alpha, growth = 1, shell = 1, ratio = 1) {
    mesh.visible = alpha > 0.001
    const u = mat.uniforms
    u.time.value = time
    u.alpha.value = alpha
    u.growth.value = growth
    u.shell.value = shell
    u.ratio.value = ratio
  }
  set.mesh = mesh
  return set
}
function background(scene, tex) {
  const random = seeded(340),
    sky = new T.Group()
  const space = new T.Mesh(
    new T.SphereGeometry(1, 54, 32),
    shader(
      { tex: tex.ether, density: 1 },
      planeVS,
      `
 varying vec2 v;uniform sampler2D tex;uniform float density;
 void main(){gl_FragColor=vec4(texture2D(tex,v).rgb*density+vec3(.003,.006,.012),1.);}`,
      { side: T.BackSide, depthWrite: false, depthTest: false },
    ),
  )
  space.renderOrder = -20
  sky.add(space)
  const p = [],
    c = [],
    s = []
  for (let i = 0; i < 19500; i++) {
    const a = tau * random(),
      y = random() * 2 - 1,
      r = Math.sqrt(1 - y * y)
    p.push(0.96 * r * sin(a), 0.96 * y, 0.96 * r * cos(a))
    let col = tint(random() * 1.82 - 0.36)
    let k = 0.35 + 0.55 * random()
    c.push(col[0] * k, col[1] * k, col[2] * k)
    s.push(0.45 + pow(random(), 5) * 2.1 + pow(random(), 33) * 5.2)
  }
  const field = points(sky, p, c, s)
  field.mesh.renderOrder = -10
  sky.rotation.set(0.24, 0, 0.22)
  scene.add(sky)
  return (cam, t, alpha, ratio) => {
    sky.position.copy(cam.position)
    sky.scale.setScalar(min(cam.far * 0.81, cam.near * 16000))
    sky.rotation.y = t * 0.0008
    space.material.uniforms.density.value = alpha
    field(t, alpha * 0.99, 1.53, 1, ratio)
  }
}
function galaxy(scene, tex) {
  const g = new T.Group()
  scene.add(g)
  g.position.copy(center)
  const radius = 50000 * LY
  const plate = new T.Mesh(
    new T.PlaneGeometry(2 * radius, 2 * radius),
    shader(
      { tex: tex.spiral, opacity: 1 },
      planeVS,
      `varying vec2 v;uniform sampler2D tex;uniform float opacity;
  void main(){gl_FragColor=vec4(texture2D(tex,v).rgb,opacity);}`,
      { ...add, side: T.DoubleSide },
    ),
  )
  plate.rotation.x = -Math.PI / 2
  g.add(plate)
  const p = [],
    c = [],
    s = [],
    random = seeded(1888),
    rand = () => random() + random() + random() - 1.5
  for (let i = 0; i < 148000; i++) {
    let r = 0.044 + 0.93 * random(),
      a = ((i % 4) * tau) / 4 + 0.395 + 4.4 * Math.log(r + 0.085) + rand() * (i % 3 ? 0.37 : 1.25)
    const core = i % 5 === 1
    if (core) {
      a = random() * tau
      r = 0.265 * random() ** 1.26
    }
    let thick = core ? 0.061 : 0.008 + (0.92 - r) * 0.036
    let x = r * cos(a),
      z = r * sin(a)
    p.push(x * radius, thick * rand() * radius, z * radius)
    let col = core
      ? [1, 0.715, 0.46]
      : i % 47 === 0
        ? [1, 0.22, 0.33]
        : i % 5 === 0
          ? [1, 0.88, 0.68]
          : [0.42 + 0.3 * random(), 0.58 + 0.25 * random(), 1]
    let k = core ? 0.225 : 1.35 - r
    if (i % 37 === 0) k *= 1.9
    c.push(...col.map((n) => n * k))
    s.push((core ? 0.99 : 0.69) + random() * 1.2 + (i % 47 === 0 ? random() * 8 : 0))
  }
  let group = points(g, p, c, s, 2)
  return (t, alpha, ratio, r) => {
    g.visible = alpha > 0.002
    if (!g.visible) return
    plate.material.uniforms.opacity.value = alpha * 1.23
    group(t, 0.51 * alpha, 1.68, radius * 1.57, ratio)
  }
}
function dust(scene) {
  const p = [],
    c = [],
    s = [],
    random = seeded(7691)
  for (let i = 0; i < 14800; i++) {
    let a = random() * tau,
      h = random() * 2 - 1
    let r = i % 2 === 1 ? 70 + random() * 205 : 197 + random() * 71
    let x = r * Math.sqrt(1 - h * h)
    p.push(x * sin(a), h * r, x * cos(a))
    c.push(0.36 + random() * 0.3, 0.61 + random() * 0.25, 1)
    s.push(0.66 + random() * 1.46 + pow(random(), 25) * 3)
  }
  return points(scene, p, c, s, 2)
}
function orbits(scene) {
  const g = new T.Group()
  scene.add(g)
  const stroke = new T.LineBasicMaterial({ color: 0x98c2f2, transparent: true, depthWrite: false })
  for (let planet of solar) {
    const pts = Array.from({ length: 240 }, (_, j) => place(planet.d, (tau * j) / 240))
    g.add(new T.LineLoop(new T.BufferGeometry().setFromPoints(pts), stroke))
  }
  const p = [],
    s = [],
    c = [],
    rand = seeded(499)
  for (let i = 0; i < 3200; i++) {
    p.push(
      ...place(
        i % 3 ? 12.8 + (rand() - 0.5) * 1.8 : 42 + (rand() - 0.5) * 5,
        rand() * tau,
        (rand() - 0.5) * 0.32,
      ).toArray(),
    )
    s.push(0.74 + rand())
    c.push(0.88, 0.81, 0.74)
  }
  const band = points(g, p, c, s, 2)
  return (t, k, ratio) => {
    g.visible = k > 0.005
    stroke.opacity = k * 0.36
    band(t, k * 0.29, 1, 39, ratio)
  }
}
function streaks(scene) {
  const random = seeded(178),
    p = [],
    c = []
  for (let i = 0; i < 830; i++) {
    let x = random() * 2 - 1,
      y = random() * 2 - 1,
      z = random()
    p.push(x, y, z, x, y, z)
    c.push(0, 1)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  geo.setAttribute('tail', new T.Float32BufferAttribute(c, 1))
  const line = new T.LineSegments(
    geo,
    shader(
      { time: 0, strength: 1 },
      `
   uniform float time,strength;attribute float tail;varying float k;
   void main(){
    float z=fract(time*.68+position.z);
    k=tail*strength*sin(z*3.14159)*.51;
    gl_Position=vec4(position.xy*(.15+z*z*1.6+tail*strength*.085*z),.01,1.);
   }`,
      `varying float k;void main(){gl_FragColor=vec4(.75,.84,1.,k);}`,
      { ...add, depthTest: false },
    ),
  )
  line.frustumCulled = false
  line.renderOrder = 8
  scene.add(line)
  return (t, k) => {
    line.visible = k > 0.01
    line.material.uniforms.time.value = t
    line.material.uniforms.strength.value = k
  }
}
const palette = [
  [0.78, 0.7, 0.61],
  [0.98, 0.73, 0.41],
  [1, 1, 1],
  [0.84, 0.31, 0.15],
  [1, 0.81, 0.67],
  [1, 0.84, 0.57],
  [0.44, 0.87, 0.91],
  [0.19, 0.4, 1],
]
export function cameraFor(camera, v, w, h) {
  const aspect = w / h
  camera.aspect = aspect
  camera.fov = (2 * Math.atan(Math.tan((21 * Math.PI) / 180) / Math.min(1, aspect * 1.05)) * 180) / Math.PI
  camera.near = Math.max(0.0002, v.r * 0.0008)
  camera.far = Math.max(4e6, v.r * 8)
  camera.position
    .set(sin(v.a) * cos(v.h), sin(v.h), cos(v.a) * cos(v.h))
    .multiplyScalar(v.r)
    .add(v.p)
  camera.lookAt(v.p)
  camera.setViewOffset(w, h, -v.x * w, -v.y * h, w, h)
  camera.updateMatrixWorld()
  return camera
}
export function coords(point, camera, w, h) {
  const pos = point.clone().project(camera)
  return [((pos.x + 1) * w) / 2, ((1 - pos.y) * h) / 2, pos.z >= -1 && pos.z < 1]
}
export async function createEngine(canvas, cat) {
  const tex = await loadTextures()
  let gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: true,
    powerPreference: 'high-performance',
  })
  if (!gl) throw Error('WebGL 2 unavailable')
  const renderer = new T.WebGLRenderer({ canvas, context: gl, antialias: true, alpha: false })
  renderer.setClearColor(0x030513)
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(),
    sky = background(scene, tex)
  const field = points(scene, cat.positions, cat.colors, cat.sizes, 1)
  const spiral = galaxy(scene, tex),
    shell = dust(scene),
    orbit = orbits(scene),
    rush = streaks(scene)
  const sol = star(tex, scene),
    other = star(tex, scene),
    dwarf = star(tex, scene)
  const bodies = solar.map((planet, i) => world(scene, tex, i, planet.r, palette[i]))
  const exo = world(scene, tex, 8, 0.156, [0.87, 0.38, 0.19])
  const craft = voyager(scene)
  const motes = points(scene, [0, 0, 0], [1, 0.685, 0.3], [1])
  const orb = points(
    scene,
    solar.flatMap((a) => a.point.toArray()),
    palette.flat(),
    solar.map((x) => (x.r < 0.3 ? 6 : 8)),
  )
  let width = 0,
    height = 0,
    ratio = 1,
    budget = 1
  function draw(v, t, w, h) {
    let res = Math.min(2, window.devicePixelRatio || 1, Math.sqrt(2800000 / (w * h))) * budget
    if (width !== w || height !== h || Math.abs(res - ratio) > 0.08) {
      width = w
      height = h
      ratio = res
      renderer.setSize(Math.round(w * ratio), Math.round(h * ratio), false)
    }
    cameraFor(cam, v, w, h)
    const range = cam.position.length(),
      g = smooth((log10(max(range, 1)) - 5.83) / 0.94)
    const pointsFade = smooth((log10(max(range, 1)) - 2.32) / 1.29) * (1 - g)
    sky(
      cam,
      t,
      1 - 0.65 * max(pointsFade, g) - 0.12 * smooth((range - 20) / 230) * (1 - max(pointsFade, g)),
      ratio,
    )
    field(t, pointsFade, 1, 1, ratio)
    spiral(t, g, ratio, range)
    const oort = smooth((range - 35) / 200) * (1 - smooth((range - 850) / 1500)) * smooth(v.r / 160)
    shell(t, oort * 0.81, 1.82, 580, ratio)
    shell.mesh.rotation.y = t * 0.009
    const sys = smooth((v.r - 4) / 14) * (1 - smooth((range - 110) / 340))
    orbit(t, sys, ratio)
    sol(cam, sun, 1, t)
    let focus = v.focus
    const focusPos = focus?.pos ?? V(0, 0, -1e8)
    other(cam, focusPos, 1, t, focus?.name === 'Proxima Centauri' ? 1.97 : (focus?.ci ?? 0.65))
    const comp = focus?.name === 'Sirius' ? focusPos.clone().add(V(1.81, 0.446, 0.4)) : V(0, 0, -1e8)
    dwarf(cam, comp, 0.135, t, -0.24)
    const ex = focusPos.clone().add(place(2.07, (t - 95) * 0.183 + 0.09, 0.17))
    exo(ex, focusPos, t, focus?.name === 'Proxima Centauri' && v.r < 18)
    const turn = v.orbit ?? 0
    for (let b of solar) {
      let q = place(b.d, b.a - turn / b.period)
      if (v.cover && b.k === 0) {
        const z = cam.position.clone().normalize().multiplyScalar(2.3)
        q = z.add(
          V(-0.34 + 0.085 * Math.sin(t * 0.12), -0.17 + 0.04 * Math.cos(t * 0.12), -0.11).applyQuaternion(
            cam.quaternion,
          ),
        )
      }
      b.current = q
      bodies[b.k](
        q,
        sun,
        t,
        range < 360 && ((v.r > 7.1 && !v.cover) || v.p.distanceTo(q) < 1.88 || (v.cover && b.k === 0)),
      )
      orb.mesh.geometry.attributes.position.setXYZ(b.k, q.x, q.y, q.z)
    }
    orb.mesh.geometry.attributes.position.needsUpdate = true
    orb(t, sys * 1.25, 1, 1, ratio)
    motes(
      t,
      smooth((range - 12) / 33) * (1 - smooth((range - 4000) / 18000)),
      8 + 23 * min(1, 150 / range),
      1,
      ratio,
    )
    craft.visible = range < 142 && cam.position.distanceTo(probe) < 82
    rush(t, v.rush || 0)
    renderer.render(scene, cam)
    return cam
  }
  return {
    draw,
    cam,
    quality(k) {
      budget = k
    },
    dispose() {
      scene.traverse((x) => {
        x.geometry?.dispose()
        x.material?.dispose()
      })
      Object.values(tex).forEach((t) => t.dispose())
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}
