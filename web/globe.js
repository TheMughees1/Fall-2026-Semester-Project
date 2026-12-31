// A georeferenced orthographic globe. The radar overlay and WebGL camera share one basis.
import * as THREE from 'three'
import { data } from './ui.js'
import { rad, clamp, wrap, vector, interpolate, advance, ident } from './flight-data.js'

const tau = Math.PI * 2,
  sin = Math.sin,
  cos = Math.cos
const planeOutline =
  'M0,-14 Q1.8,-13 1.9,-10 L2,-4 L12,3 L12,5 L2,2 L1.5,9 L5,12 L5,13 L0,11.5 L-5,13 L-5,12 L-1.5,9 L-2,2 L-12,5 L-12,3 L-2,-4 L-1.9,-10 Q-1.8,-13 0,-14Z'
const plane = new Path2D(planeOutline)
const imageCache = {}
async function loadTexture(name) {
  if (!imageCache[name])
    imageCache[name] = (async () => {
      const i = new Image(),
        u = URL.createObjectURL(new Blob([data(name)], { type: 'image/jpeg' }))
      try {
        i.src = u
        await i.decode()
        return i
      } finally {
        URL.revokeObjectURL(u)
      }
    })()
  return imageCache[name]
}
function makePlane() {
  const jet = new THREE.Group()
  const paint = (color) =>
    new THREE.MeshStandardMaterial({ color, roughness: 0.48, metalness: 0.23, side: THREE.DoubleSide })
  const ceramic = paint(0xf8fbff),
    dark = paint(0x0d233c),
    teal = paint(0x19decb),
    silver = paint(0xa9c5e4),
    gold = paint(0xffb032)
  function part(geometry, material, x = 0, y = 0, z = 0) {
    const m = new THREE.Mesh(geometry, material)
    m.position.set(x, y, z)
    jet.add(m)
    return m
  }
  function hull(x, y, z, a, b, c, mat = ceramic) {
    const m = part(new THREE.SphereGeometry(1, a < 0.015 ? 5 : 18, a < 0.015 ? 4 : 11), mat, x, y, z)
    m.scale.set(a, b, c)
    return m
  }
  function foil(points, mat) {
    const s = new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, z)))
    const g = new THREE.ExtrudeGeometry(s, {
      depth: 0.026,
      bevelEnabled: true,
      bevelSegments: 1,
      steps: 1,
      bevelSize: 0.008,
      bevelThickness: 0.008,
    })
    g.rotateX(Math.PI / 2)
    return part(g, mat)
  }
  hull(0, 0, 0, 0.109, 0.109, 0.97)
  hull(0, 0.05, 0.808, 0.075, 0.049, 0.084, dark)
  hull(0, 0.011, 0.165, 0.112, 0.1, 0.57)
  for (const side of [-1, 1]) {
    const panel = (pts) => pts.map(([x, z]) => [x * side, z])
    foil(
      panel([
        [0.04, 0.28],
        [0.28, 0.14],
        [0.94, -0.32],
        [0.94, -0.397],
        [0.29, -0.22],
        [0.07, -0.19],
      ]),
      ceramic,
    )
    foil(
      panel([
        [0.07, -0.56],
        [0.35, -0.83],
        [0.35, -0.91],
        [0.05, -0.81],
      ]),
      silver,
    ).position.y = 0.048
    hull(0.925 * side, 0.023, -0.35, 0.022, 0.052, 0.062, teal)
    hull(0.315 * side, -0.08, 0.085, 0.072, 0.073, 0.192, silver)
    hull(0.315 * side, -0.078, 0.23, 0.062, 0.058, 0.03, dark)
    hull(0.315 * side, -0.08, 0.204, 0.072, 0.07, 0.025, gold)
    for (let j = 0; j < 19; j++) hull(side * 0.094, 0.044, 0.56 - j * 0.055, 0.011, 0.011, 0.014, dark)
  }
  const fin = foil(
    [
      [0, -0.53],
      [0.232, -0.86],
      [0.232, -0.94],
      [0, -0.84],
    ],
    teal,
  )
  fin.rotation.z = Math.PI / 2
  fin.position.y = 0.046
  return jet
}
function glEngine(canvas) {
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    antialias: true,
    powerPreference: 'low-power',
    preserveDrawingBuffer: true,
  })
  if (!gl) return null
  const renderer = new THREE.WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true })
  renderer.setClearColor(0, 0)
  const scene = new THREE.Scene(),
    cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 18)
  cam.position.z = 6
  const uniforms = { atlas: { value: null }, night: { value: 0 } }
  const surface = new THREE.Mesh(
    new THREE.SphereGeometry(1, 160, 104),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: `varying vec3 earth; varying float rim;
  void main(){earth=normalize(position);rim=clamp((normalMatrix*normal).z,0.,1.);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 earth; varying float rim;
  uniform sampler2D atlas; uniform float night;
  void main(){
   vec3 p=normalize(earth);
   vec2 tex=vec2(atan(p.x,p.z)/6.28318530718+.5,asin(clamp(p.y,-1.,1.))/3.14159265359+.5);
   vec3 src=texture2D(atlas,tex).rgb;
   vec3 day=src*vec3(.76,.97,1.)+vec3(.005,.055,.085);
   vec3 dark=src*vec3(1.05,.99,1.04)+vec3(.018,.044,.095);
   vec3 col=mix(day,dark,night)*(.71+.29*rim);
   col+=vec3(.075,.37,.53)*pow(1.-rim,3.5)+vec3(.22,.56,.65)*pow(1.-rim,15.);
   gl_FragColor=vec4(col,1.);
  }`,
    }),
  )
  const jet = makePlane()
  const key = new THREE.DirectionalLight(0xfff9ef, 2.65)
  key.position.set(-3, 5, 6)
  scene.add(surface, jet, new THREE.AmbientLight(0xe2eeff, 1.48), key)
  return {
    load(img, night) {
      uniforms.atlas.value?.dispose()
      const t = new THREE.Texture(img)
      t.wrapS = THREE.RepeatWrapping
      t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy())
      t.needsUpdate = true
      uniforms.atlas.value = t
      uniforms.night.value = night ? 1 : 0
    },
    draw(map, f) {
      if (!uniforms.atlas.value) return
      const { w, h, R, dpr, lat, lon } = map
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        renderer.setPixelRatio(dpr)
        renderer.setSize(w, h, false)
      }
      cam.left = -w / (2 * R)
      cam.right = -cam.left
      cam.top = h / (2 * R)
      cam.bottom = -cam.top
      cam.updateProjectionMatrix()
      surface.rotation.set(rad * lat, -rad * lon, 0, 'XYZ')
      jet.visible = !!f && f.z > 0.12
      if (jet.visible) {
        const size = f.size / R
        const normal = new THREE.Vector3(f.xn, f.yn, f.z).normalize()
        const ahead = advance({ ...f.p, ground: false, gs: 480, dir: f.p.dir || 0 }, 10)
        const g = map.project(ahead)
        const dir = new THREE.Vector3(g.xn, g.yn, g.z).sub(normal).normalize()
        const side = new THREE.Vector3().crossVectors(normal, dir).normalize()
        jet.setRotationFromMatrix(new THREE.Matrix4().makeBasis(side, normal, dir))
        jet.position.copy(normal).multiplyScalar(1 + Math.max(0.0002, 0.3 * size))
        jet.scale.setScalar(size)
      }
      renderer.render(scene, cam)
    },
    dispose() {
      uniforms.atlas.value?.dispose()
      scene.traverse((o) => {
        o.geometry?.dispose()
        o.material?.dispose()
      })
      renderer.dispose()
    },
  }
}
// Software rasterizer for phones and computers on which WebGL is disabled.
function cpuEngine(canvas) {
  const c = canvas.getContext('2d')
  let texture, width, height, night
  return {
    load(i, dark) {
      const a = document.createElement('canvas')
      width = a.width = i.naturalWidth
      height = a.height = i.naturalHeight
      night = dark
      const x = a.getContext('2d', { willReadFrequently: true })
      x.drawImage(i, 0, 0)
      texture = x.getImageData(0, 0, width, height).data
    },
    draw(m) {
      if (!texture) return
      const k = m.interacting ? 0.65 : Math.min(1.65, m.dpr, 1550 / Math.max(m.w, m.h))
      let w = (canvas.width = Math.ceil(m.w * k)),
        h = (canvas.height = Math.ceil(m.h * k))
      const image = c.createImageData(w, h),
        o = image.data,
        r = m.R * k
      for (let y = 0; y < h; y++) {
        const b = (h * 0.5 - y) / r
        if (Math.abs(b) >= 1) continue
        const reach = r * Math.sqrt(1 - b * b),
          end = Math.min(w, w * 0.5 + reach)
        for (let x = Math.max(0, Math.ceil(w * 0.5 - reach)); x < end; x++) {
          const a = (x - w * 0.5) / r,
            z = Math.sqrt(Math.max(0, 1 - a * a - b * b))
          const lat = Math.asin(clamp(b * m.c + z * m.s, -1, 1)),
            lon = Math.atan2(a, z * m.c - b * m.s) + m.lon * rad
          let u = Math.floor(width * (lon / tau + 1.5)) % width,
            v = clamp(Math.floor(height * (0.5 - lat / Math.PI)), 0, height - 1)
          let idx = (v * width + u) * 4,
            d = (y * w + x) * 4,
            g = 0.71 + 0.29 * z,
            haze = (1 - z) ** 4,
            edge = haze * haze * haze
          o[d] = (texture[idx] * (night ? 1.05 : 0.76) + 4) * g + 19 * haze + 53 * edge
          o[d + 1] = (texture[idx + 1] * 0.97 + 13) * g + 94 * haze + 139 * edge
          o[d + 2] = (texture[idx + 2] + 23) * g + 134 * haze + 166 * edge
          o[d + 3] = 255
        }
      }
      c.putImageData(image, 0, 0)
    },
    dispose() {
      texture = null
    },
  }
}
function setupCanvas(c, w, h, dpr) {
  const ww = Math.round(w * dpr),
    hh = Math.round(h * dpr)
  if (c.width !== ww || c.height !== hh) {
    c.width = ww
    c.height = hh
  }
  let x = c.getContext('2d')
  x.setTransform(dpr, 0, 0, dpr, 0, 0)
  x.clearRect(0, 0, w, h)
  return x
}
function capsule(c, x, y, text, color, align = 'center') {
  const left = align === 'left' ? x : x - c.measureText(text).width / 2 - 8
  const w = c.measureText(text).width + 16
  c.fillStyle = '#081227ed'
  c.strokeStyle = color + 'bb'
  c.lineWidth = 1
  c.beginPath()
  c.roundRect(left, y - 11, w, 21, 6)
  c.fill()
  c.stroke()
  c.fillStyle = color
  c.textAlign = 'left'
  c.textBaseline = 'middle'
  c.fillText(text, left + 8, y)
}
export class Globe {
  constructor(stage, events) {
    this.stage = stage
    this.events = events
    this.surface = stage.querySelector('.earth')
    this.base = stage.querySelector('.base')
    this.over = stage.querySelector('.overlay')
    this.w = this.h = 1
    this.lat = 33
    this.lon = 33
    this.zoom = 1
    this.night = false
    this.airportsOn = true
    this.borders = true
    this.pointers = new Map()
    this.hits = []
    this.dirty = true
    this.gl = null
    this.lastJet = ''
    try {
      this.gl = glEngine(this.surface)
    } catch {
      this.surface.replaceWith((this.surface = this.surface.cloneNode()))
    }
    if (!this.gl) {
      const copy = this.surface.cloneNode()
      this.surface.replaceWith(copy)
      this.surface = copy
    }
    this.renderer = this.gl || cpuEngine(this.surface)
    if (!this.gl) this.softwareJet = softwareJet(224)
    const lines = JSON.parse(new TextDecoder().decode(data('boundaries')))
    this.edges = lines.map((line) => {
      let buf = new Float32Array(line.length * 3)
      line.forEach(([lon, lat], i) => buf.set(vector({ lat, lon }), i * 3))
      return buf
    })
    this.resize = () => {
      const r = stage.getBoundingClientRect()
      this.w = Math.max(1, Math.round(r.width))
      this.h = Math.max(1, Math.round(r.height))
      this.dpr = Math.min(2.25, Math.max(devicePixelRatio, 1.35))
      this.update()
    }
    this.observer = new ResizeObserver(this.resize)
    this.observer.observe(stage)
    this.resize()
    this.controls()
    this.style(false)
  }
  async style(night) {
    this.night = night
    try {
      const i = await loadTexture(night ? 'night' : 'day')
      if (!this.closed && this.night === night) {
        this.renderer.load(i, night)
        this.dirty = true
        this.ready = true
      }
    } catch {
      this.events.problem('Earth texture failed to load. Reopen the complete file.')
    }
  }
  update() {
    this.lat = clamp(this.lat, -89.85, 89.85)
    this.lon = wrap(this.lon)
    this.zoom = clamp(this.zoom, 0.84, 470)
    this.R = Math.min(this.w, this.h) * 0.447 * this.zoom
    this.s = sin(this.lat * rad)
    this.c = cos(this.lat * rad)
    if (this.zoom > 4) {
      this.surface.style.filter =
        'blur(' +
        Math.min(13, (this.zoom - 4) * 0.215) +
        'px) brightness(' +
        (this.night ? 0.61 : 0.74) +
        ')'
      this.surface.style.opacity = String(Math.max(0.35, 1 - this.zoom * 0.009))
    } else {
      this.surface.style.filter = ''
      this.surface.style.opacity = ''
    }
    this.sl = sin(this.lon * rad)
    this.cl = cos(this.lon * rad)
    this.dirty = true
  }
  project(p) {
    const a = p.lat * rad,
      d = (p.lon - this.lon) * rad,
      ca = cos(a),
      sa = sin(a),
      cd = cos(d)
    const xn = ca * sin(d),
      yn = sa * this.c - ca * cd * this.s,
      z = sa * this.s + ca * cd * this.c
    return { x: this.w / 2 + this.R * xn, y: this.h / 2 - this.R * yn, z, xn, yn }
  }
  point(x, y) {
    const a = (x - this.w / 2) / this.R,
      b = (this.h / 2 - y) / this.R
    if (a * a + b * b > 1) return null
    const z = Math.sqrt(1 - a * a - b * b)
    return {
      lat: Math.asin(clamp(b * this.c + z * this.s, -1, 1)) / rad,
      lon: wrap(this.lon + Math.atan2(a, z * this.c - b * this.s) / rad),
    }
  }
  fly(lat, lon, zoom) {
    this.target = { lat, lon, zoom: clamp(zoom, 0.84, 470) }
    if (
      Math.abs(lat - this.lat) + Math.abs(lon - this.lon) + Math.abs(zoom - this.zoom) < 0.001 ||
      matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      Object.assign(this, this.target)
      this.target = null
      this.update()
    }
  }
  tick() {
    if (this.target) {
      let t = this.target,
        k = this.gl ? 0.24 : 0.34
      this.lat += (t.lat - this.lat) * k
      this.lon += wrap(t.lon - this.lon) * k
      this.zoom *= Math.pow(t.zoom / this.zoom, k)
      this.interacting = true
      if (
        Math.abs(t.lat - this.lat) +
          Math.abs(wrap(t.lon - this.lon)) +
          Math.abs(Math.log(t.zoom / this.zoom)) <
        0.012
      ) {
        Object.assign(this, t)
        this.interacting = false
        this.target = null
      }
      this.update()
    }
  }
  controls() {
    const c = this.over
    const xy = (e) => {
      let r = c.getBoundingClientRect()
      return [e.clientX - r.left, e.clientY - r.top]
    }
    const span = () => {
      let [a, b] = this.pointers.values()
      return Math.hypot(a[0] - b[0], a[1] - b[1])
    }
    c.onpointerdown = (e) => {
      this.target = null
      c.setPointerCapture(e.pointerId)
      let pt = xy(e)
      this.pointers.set(e.pointerId, pt)
      this.down = pt
      this.moved = this.pointers.size > 1
    }
    c.onpointermove = (e) => {
      const now = xy(e),
        prev = this.pointers.get(e.pointerId)
      if (!prev) {
        c.style.cursor = this.hit(...now) ? 'pointer' : 'grab'
        return
      }
      if (this.pointers.size === 2) {
        let before = span()
        this.pointers.set(e.pointerId, now)
        this.zoom *= span() / Math.max(1, before)
        this.moved = true
      } else {
        this.pointers.set(e.pointerId, now)
        if (Math.hypot(now[0] - this.down[0], now[1] - this.down[1]) > 3) this.moved = true
        if (!this.moved) return
        this.lon -= (now[0] - prev[0]) / (this.R * rad * Math.max(0.15, this.c))
        this.lat += (now[1] - prev[1]) / (this.R * rad)
      }
      this.interacting = true
      this.events.pan()
      this.update()
    }
    c.onpointercancel = c.onpointerup = (e) => {
      if (!this.pointers.has(e.pointerId)) return
      this.pointers.delete(e.pointerId)
      if (!this.moved && e.type === 'pointerup') {
        const a = this.hit(...xy(e))
        if (a) this.events.select(a)
      }
      if (!this.pointers.size) {
        this.interacting = false
        this.update()
      }
    }
    c.onwheel = (e) => {
      e.preventDefault()
      this.target = null
      const [x, y] = xy(e),
        p = this.point(x, y)
      this.zoom *= Math.exp(-clamp(e.deltaY, -120, 120) * 0.00265)
      this.update()
      const q = this.point(x, y)
      if (p && q) {
        this.lat += p.lat - q.lat
        this.lon += wrap(p.lon - q.lon)
        this.events.pan()
      }
      this.interacting = true
      this.update()
      clearTimeout(this.wheel)
      this.wheel = setTimeout(() => {
        this.interacting = false
        this.dirty = true
      }, 160)
    }
    c.ondblclick = (e) => {
      const p = this.point(...xy(e))
      if (p) {
        this.events.pan()
        this.fly(p.lat, p.lon, this.zoom * 2.15)
      }
    }
    c.onkeydown = (e) => {
      const moves = { ArrowRight: [0, 1], ArrowLeft: [0, -1], ArrowUp: [1, 0], ArrowDown: [-1, 0] }
      const m = moves[e.key]
      if (m) {
        e.preventDefault()
        this.events.pan()
        this.fly(this.lat + (m[0] * 12) / this.zoom, this.lon + (m[1] * 12) / this.zoom, this.zoom)
      }
      if (e.key === '+' || e.key === '-')
        this.fly(this.lat, this.lon, this.zoom * (e.key === '+' ? 1.7 : 0.6))
    }
  }
  hit(x, y) {
    let best = null,
      limit = 14 ** 2
    for (const h of this.hits) {
      let d = (h.x - x) ** 2 + (h.y - y) ** 2
      if (d < limit) {
        limit = d
        best = h.id
      }
    }
    return best
  }
  landscape(airports, focus) {
    const { w, h, R, c, s, cl, sl } = this,
      ctx = setupCanvas(this.base, w, h, this.dpr)
    if (this.borders) {
      ctx.beginPath()
      for (const l of this.edges) {
        let prev = false
        for (let i = 0; i < l.length; i += 3) {
          let a = l[i],
            b = l[i + 1],
            z = l[i + 2],
            f = a * sl + z * cl
          if (b * s + f * c < 0.018) {
            prev = false
            continue
          }
          const x = w * 0.5 + (a * cl - z * sl) * R,
            y = h * 0.5 - (b * c - f * s) * R
          if (!prev) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
          prev = true
        }
      }
      ctx.strokeStyle = this.night ? '#92d8fe52' : '#e0fcff63'
      ctx.lineWidth = clamp(this.zoom * 0.095, 0.58, 1.25)
      ctx.stroke()
    }
    if (!this.ready || this.zoom < 1.095) {
      ctx.beginPath()
      ctx.arc(w / 2, h / 2, R, 0, tau)
      ctx.lineWidth = 1.3
      ctx.strokeStyle = '#96e7ffdb'
      ctx.stroke()
    }
    const list = []
    if (this.zoom > 4) {
      // Latitude and longitude graticule retains scale at airport zoom levels.
      const spacing =
        this.zoom > 170
          ? 0.05
          : this.zoom > 70
            ? 0.2
            : this.zoom > 35
              ? 0.5
              : this.zoom > 14
                ? 1
                : this.zoom > 7
                  ? 2
                  : 5
      ctx.lineWidth = 0.55
      ctx.strokeStyle = '#aaefff44'
      ctx.beginPath()
      let dlat = (1.5 * h) / (2 * R * rad),
        dlon = Math.min(179, (1.6 * w) / (2 * R * rad * Math.max(0.08, c)))
      let minLat = Math.max(-90, Math.floor((this.lat - dlat) / spacing) * spacing),
        maxLat = Math.min(90, this.lat + dlat)
      let minLon = Math.floor((this.lon - dlon) / spacing) * spacing,
        maxLon = this.lon + dlon
      for (let la = minLat; la <= maxLat; la += spacing) {
        for (let i = 0; i <= 48; i++) {
          let point = this.project({ lat: la, lon: minLon + (i / 48) * (maxLon - minLon) })
          if (i === 0) ctx.moveTo(point.x, point.y)
          else ctx.lineTo(point.x, point.y)
        }
      }
      for (let lo = minLon; lo < maxLon; lo += spacing) {
        for (let j = 0; j <= 12; j++) {
          let point = this.project({ lat: minLat + (j / 12) * (maxLat - minLat), lon: lo })
          if (j === 0) ctx.moveTo(point.x, point.y)
          else ctx.lineTo(point.x, point.y)
        }
      }
      ctx.stroke()
    }
    this.airHits = []
    if (this.airportsOn) {
      ctx.font = '650 11px Manrope, Arial'
      ctx.textBaseline = 'middle'
      ctx.textAlign = 'center'
      for (const a of airports) {
        if (this.zoom < 3 && !a.hub && a.code !== focus) continue
        if (this.zoom < 24 && !a.major && !a.hub && a.code !== focus) continue
        const { x, y, z } = this.project(a)
        if (z < 0.18 || x < 23 || x > w - 20 || y < 25 || y > h - 25) continue
        if (
          list.some(
            (t) =>
              Math.abs(t.x - x) < (this.zoom > 8 ? 144 : 65) &&
              Math.abs(t.y - y) < (this.zoom > 8 ? 82 : 44),
          ) &&
          a.code !== focus
        )
          continue
        list.push({ x, y })
        ctx.fillStyle = '#fff'
        ctx.beginPath()
        ctx.arc(x, y, 2.4, 0, tau)
        ctx.fill()
        const name = this.zoom > 12 && a.city ? a.city + ' · ' + a.code : a.code
        ctx.lineWidth = 3
        ctx.strokeStyle = '#0a1728'
        ctx.strokeText(name, x, y - 11)
        ctx.fillStyle = '#e8f7ff'
        ctx.fillText(name, x, y - 11)
        this.airHits.push({ x, y: y - 5, id: '@' + a.code })
      }
    }
  }
  arc(ctx, from, to, colour, dashed, space = 0) {
    let open = false
    ctx.beginPath()
    ctx.strokeStyle = colour
    ctx.lineWidth = dashed ? 1.7 : 2.8
    ctx.setLineDash(dashed ? [5, 5] : [])
    for (let i = 0; i <= 94; i++) {
      const t = i / 94,
        pt = this.project(interpolate(from, to, t))
      if (pt.z < 0.012) {
        open = false
        continue
      }
      const lift = 1 + Math.sin(Math.PI * t) * space
      let x = this.w / 2 + pt.xn * this.R * lift,
        y = this.h / 2 - pt.yn * this.R * lift
      if (!open) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
      open = true
    }
    ctx.stroke()
    ctx.setLineDash([])
  }
  draw(planes, chosen, airports, route, focus, marked, labels) {
    const { w, h, R } = this,
      ctx = setupCanvas(this.over, w, h, this.dpr)
    const selected = chosen
      ? { ...this.project(chosen), p: chosen, size: clamp(15 + this.zoom * 2.5, 16, 52) }
      : null
    const jetKey = chosen
      ? [chosen.id, chosen.lat.toFixed(5), chosen.lon.toFixed(5), chosen.dir].join('/')
      : ''
    if (this.dirty || (this.gl && this.lastJet !== jetKey)) this.renderer.draw(this, selected)
    if (this.dirty) this.landscape(airports, focus)
    this.lastJet = jetKey
    this.dirty = false
    ctx.font = 'bold 11px Manrope, Arial'
    if (route) {
      this.arc(ctx, route[0], route[1], '#ffda83', true, clamp(0.08 / this.zoom, 0, 0.06))
      for (let a of route) {
        let { x, y, z } = this.project(a)
        if (z < 0.05) continue
        ctx.fillStyle = '#ffda83'
        ctx.beginPath()
        ctx.arc(x, y, 4, 0, tau)
        ctx.fill()
        capsule(ctx, x, y + 19, a.code, '#ffe29c')
      }
    }
    if (chosen?.trail?.length > 1) {
      const points = chosen.trail.filter((a) => a.at <= chosen.at).concat(chosen)
      ctx.lineJoin = 'round'
      ctx.lineCap = 'round'
      ctx.strokeStyle = '#51ffea'
      ctx.lineWidth = 2.7
      ctx.beginPath()
      let prev = false
      for (const p of points) {
        const { x, y, z } = this.project(p)
        if (z <= 0) {
          prev = false
          continue
        }
        if (!prev) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
        prev = true
      }
      ctx.stroke()
    }
    this.hits = [...(this.airHits || [])]
    const cell = clamp(9 + this.zoom * 1.28, 10, 38),
      grid = new Set(),
      texts = []
    let shown = 0,
      total = 0
    for (let p of planes) {
      const { x, y, z } = this.project(p)
      if (z < 0.035 || x < 0 || y < 0 || x > w || y > h) continue
      total++
      if (
        p.id === chosen?.id ||
        (selected && Math.hypot(x - selected.x, y - selected.y) < selected.size * 1.42)
      )
        continue
      const key = Math.floor(x / cell) + '-' + Math.floor(y / cell),
        fav = marked.has(p.id)
      if (!fav && grid.has(key) && this.zoom < 140) continue
      grid.add(key)
      shown++
      const color = fav
        ? '#ff94cd'
        : p.stale
          ? '#adbbcc'
          : p.ground
            ? '#bacad9'
            : p.alt > 27000
              ? '#ffe2a1'
              : '#6de9ff'
      let size = clamp(0.4 + this.zoom * 0.036, 0.43, 0.9)
      if (fav) size *= 1.24
      this.hits.push({ x, y, id: p.id })
      ctx.save()
      ctx.translate(x, y)
      ctx.fillStyle = color
      ctx.strokeStyle = '#102238'
      ctx.lineWidth = 1.4 / size
      if (p.dir != null) {
        let a = (p.dir || 0) * rad,
          b = (p.lon - this.lon) * rad,
          t = p.lat * rad
        const east = sin(a),
          north = cos(a)
        let dx = east * cos(b) - north * sin(t) * sin(b),
          dy = north * (cos(t) * this.c + sin(t) * cos(b) * this.s) + east * sin(b) * this.s
        ctx.rotate(Math.atan2(dx, dy))
        ctx.scale(size, size)
        ctx.stroke(plane)
        ctx.fill(plane)
      } else {
        ctx.beginPath()
        ctx.arc(0, 0, 2.6, 0, tau)
        ctx.stroke()
        ctx.fill()
      }
      ctx.restore()
      if (
        labels &&
        texts.length < 16 &&
        (fav || this.zoom > 3) &&
        !texts.some((t) => Math.abs(t.x - x) < 148 && Math.abs(t.y - y) < 95)
      ) {
        texts.push({ x, y })
        capsule(ctx, x, y - 20, ident(p), color)
      }
    }
    if (selected && selected.z > 0.035) {
      const { x, y, size, p } = selected
      ctx.strokeStyle = '#58ffeb'
      ctx.lineWidth = 1.7
      ctx.beginPath()
      ctx.arc(x, y, size + 5, 0, tau)
      ctx.stroke()
      if (!this.gl) {
        const normal = new THREE.Vector3(selected.xn, selected.yn, selected.z).normalize()
        const g = this.project(advance({ ...p, ground: false, gs: 455, dir: p.dir || 0 }, 15))
        const dir = new THREE.Vector3(g.xn, g.yn, g.z).sub(normal).normalize()
        const side = new THREE.Vector3().crossVectors(normal, dir).normalize()
        const jet = this.softwareJet(new THREE.Matrix4().makeBasis(side, normal, dir))
        ctx.save()
        ctx.shadowColor = '#000b'
        ctx.shadowBlur = 6
        ctx.shadowOffsetY = 2
        ctx.drawImage(jet, x - size, y - size, 2 * size, 2 * size)
        ctx.restore()
      } else if (selected.z <= 0.12) {
        ctx.save()
        ctx.translate(x, y)
        const ahead = this.project(advance({ ...p, ground: false, gs: 455, dir: p.dir || 0 }, 15))
        ctx.rotate(Math.atan2(ahead.x - x, y - ahead.y))
        ctx.scale(size / 14, size / 14)
        ctx.fillStyle = '#ffffff'
        ctx.strokeStyle = '#20324b'
        ctx.lineWidth = 1.4
        ctx.stroke(plane)
        ctx.fill(plane)
        ctx.restore()
      }
      if (x > 0 && x < w && y > 0 && y < h) {
        this.hits.push({ x, y, id: p.id })
        ctx.font = '750 12px Manrope, Arial'
        capsule(
          ctx,
          clamp(x, 52, w - 52),
          y < size + 43 ? y + size + 25 : y - size - 22,
          ident(p),
          '#80fff1',
        )
        shown++
      }
    }
    return { shown, total }
  }
  dispose() {
    this.closed = true
    clearTimeout(this.wheel)
    this.observer.disconnect()
    this.renderer.dispose()
  }
}
// The home banner uses a miniature orthographic projection of the same Earth texture.
export async function banner(canvas) {
  const image = await loadTexture('day')
  if (!canvas.isConnected) return
  const m = { w: 460, h: 460, dpr: 1, R: 225, c: cos(0.54), s: sin(0.54), lon: 38 }
  const renderer = cpuEngine(canvas)
  renderer.load(image, false)
  renderer.draw(m)
  renderer.dispose()
}

// Project the same aircraft mesh without WebGL. A depth buffer keeps the wing,
// engine, fuselage and tail surfaces in the correct order as the camera moves.
let triangles
function meshParts() {
  if (triangles) return triangles
  let model = makePlane()
  model.updateMatrixWorld(true)
  triangles = []
  for (let object of model.children) {
    const g = object.geometry,
      idx = g.index?.array,
      vertex = g.attributes.position
    const points = []
    for (let i = 0; i < vertex.count; i++)
      points.push(new THREE.Vector3().fromBufferAttribute(vertex, i).applyMatrix4(object.matrixWorld))
    let color = object.material.color.clone().convertLinearToSRGB()
    const faces = []
    for (let k = 0; k < (idx ? idx.length : vertex.count); k += 3)
      faces.push(idx ? [idx[k], idx[k + 1], idx[k + 2]] : [k, k + 1, k + 2])
    triangles.push({ points, faces, r: color.r * 255, g: color.g * 255, b: color.b * 255 })
    g.dispose()
    object.material.dispose()
  }
  return triangles
}
function softwareJet(n) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = n
  const ctx = canvas.getContext('2d'),
    img = ctx.createImageData(n, n),
    out = img.data,
    zbuf = new Float32Array(n * n)
  let key = ''
  function render(matrix) {
    let id = matrix.elements.map((a) => Math.round(a * 500)).join('.')
    if (id === key) return canvas
    key = id
    zbuf.fill(-Infinity)
    out.fill(0)
    const scale = n * 0.483
    for (const part of meshParts()) {
      const p = part.points.map((v) => {
        const a = v.clone().applyMatrix4(matrix)
        return [n / 2 + a.x * scale, n / 2 - a.y * scale, a.z * scale]
      })
      for (const [i, j, k] of part.faces) {
        let [ax, ay, az] = p[i],
          [bx, by, bz] = p[j],
          [cx, cy, cz] = p[k]
        const dx = bx - ax,
          dy = by - ay,
          dz = bz - az,
          ex = cx - ax,
          ey = cy - ay,
          ez = cz - az
        const nx = dy * ez - dz * ey,
          ny = dz * ex - dx * ez,
          nz = dx * ey - dy * ex
        if (nz >= -0.0001) continue
        const light =
          0.54 + 0.6 * Math.max(0, (0.36 * nx + 0.69 * ny - 0.62 * nz) / Math.hypot(nx, ny, nz))
        const left = Math.max(0, Math.floor(Math.min(ax, bx, cx))),
          right = Math.min(n - 1, Math.ceil(Math.max(ax, bx, cx))),
          low = Math.max(0, Math.floor(Math.min(ay, by, cy))),
          high = Math.min(n - 1, Math.ceil(Math.max(ay, by, cy)))
        for (let y = low; y <= high; y++)
          for (let x = left; x <= right; x++) {
            const u = ((x - ax) * ey - (y - ay) * ex) / nz,
              v = ((y - ay) * dx - (x - ax) * dy) / nz
            if (u < 0 || v < 0 || u + v > 1) continue
            const z = az + u * dz + v * ez,
              off = y * n + x
            if (z < zbuf[off]) continue
            zbuf[off] = z
            out[off * 4] = part.r * light
            out[off * 4 + 1] = part.g * light
            out[off * 4 + 2] = part.b * light
            out[off * 4 + 3] = 255
          }
      }
    }
    ctx.putImageData(img, 0, 0)
    return canvas
  }
  return render
}
export function aircraftInspector(canvas) {
  const ctx = canvas.getContext('2d'),
    render = softwareJet(560)
  let yaw = -1,
    tilt = 0.55,
    drag = null,
    auto = !matchMedia('(prefers-reduced-motion: reduce)').matches,
    prev = 0,
    changed = true
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId)
    drag = [e.clientX, e.clientY]
    auto = false
  }
  canvas.onpointermove = (e) => {
    if (drag) {
      yaw += (e.clientX - drag[0]) * 0.014
      tilt = clamp(tilt + (e.clientY - drag[1]) * 0.014, -1.54, 1.54)
      drag = [e.clientX, e.clientY]
      changed = true
    }
  }
  canvas.onpointerup = canvas.onpointercancel = () => {
    drag = null
  }
  canvas.onkeydown = (e) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      auto = false
      yaw += e.key === 'ArrowLeft' ? -0.25 : 0.25
      changed = true
    }
  }
  function draw(t) {
    if (!canvas.isConnected || !canvas.closest('dialog')?.open) return
    requestAnimationFrame(draw)
    if ((!changed && !auto) || t - prev < 58) return
    if (auto) yaw += Math.min(0.05, (t - prev) * 0.00039)
    prev = t
    changed = false
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(tilt, yaw, 0.085, 'XYZ'))
    const a = render(m)
    ctx.clearRect(0, 0, 720, 560)
    ctx.shadowBlur = 18
    ctx.shadowColor = '#020915ac'
    ctx.shadowOffsetY = 20
    ctx.drawImage(a, 80, 0, 560, 560)
  }
  draw(0)
}
