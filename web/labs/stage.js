import * as T from 'three'
import { $, bind, button, clamp, ico } from './kit'
import { sin, cos, PI, tau } from './engine'
export { T }
export const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
export function group(parent, tag) {
  let g = new T.Group()
  if (tag != null) g.userData.tag = tag
  parent.add(g)
  return g
}
export function material(color, opacity = 1) {
  return new T.MeshStandardMaterial({
    color,
    roughness: 0.48,
    metalness: 0.075,
    transparent: opacity < 1,
    opacity,
    depthWrite: opacity >= 1,
    side: T.DoubleSide,
  })
}
export function mesh(parent, geo, color, pos = V(), tag) {
  const o = new T.Mesh(geo, color?.isMaterial ? color : material(color))
  parent.add(o)
  o.position.copy(pos)
  if (tag != null) o.userData.tag = tag
  return o
}
export function sphere(g, p, r, c, tag, segments = 24) {
  const o = mesh(g, new T.SphereGeometry(1, segments, Math.max(7, Math.round(segments * 0.69))), c, p, tag)
  if (typeof r === 'number') o.scale.setScalar(r)
  else o.scale.set(...r)
  return o
}
const up = V(0, 1, 0)
export function moveRod(o, a, b) {
  const d = b.clone().sub(a)
  o.scale.y = Math.max(0.00001, d.length())
  o.position.copy(a).lerp(b, 0.5)
  if (d.lengthSq() > 0) o.quaternion.setFromUnitVectors(up, d.normalize())
  return o
}
export function rod(g, a, b, r, c, tag) {
  return moveRod(mesh(g, new T.CylinderGeometry(r, r, 1, 10), c, V(), tag), a, b)
}
export function tube(g, pts, r, c, tag, closed = false) {
  let curve = new T.CatmullRomCurve3(pts, closed)
  return mesh(g, new T.TubeGeometry(curve, Math.max(22, pts.length * 3), r, 7, closed), c, V(), tag)
}
export function ring(g, pos, r, thick, c, tag) {
  return mesh(g, new T.TorusGeometry(r, thick, 6, 96), c, pos, tag)
}
export function empty(g) {
  const geos = new Set(),
    mats = new Set()
  g.traverse((o) => {
    if (o.geometry) geos.add(o.geometry)
    if (o.material) mats.add(o.material)
  })
  for (const v of geos) v.dispose()
  for (const m of mats) {
    m.map?.dispose()
    m.dispose()
  }
  g.clear()
}
function softRenderer(c) {
  // Software rasterization for machines with WebGL disabled. Orthographic projection and depth buffer.
  const g = c.getContext('2d')
  let W = 0,
    H = 0,
    pixels,
    zbuf
  const M = new T.Matrix4(),
    C = new T.Matrix4()
  function draw(scene, cam) {
    let k = Math.min(1, 670 / c.clientWidth, 620 / c.clientHeight)
    let w = Math.round(c.clientWidth * k) || 1,
      h = Math.round(c.clientHeight * k) || 1
    if (w !== W || h !== H) {
      W = c.width = w
      H = c.height = h
      pixels = g.createImageData(w, h)
      zbuf = new Float32Array(w * h)
    }
    pixels.data.fill(0)
    zbuf.fill(999)
    scene.updateMatrixWorld()
    C.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
    const passes = [[], []]
    scene.traverseVisible((o) => {
      if (o.isMesh && o.material.opacity > 0.08) passes[+(o.material.opacity < 0.8)].push(o)
    })
    for (const pass of passes)
      for (const o of pass) {
        const geo = o.geometry,
          p = geo.attributes.position.array,
          ind = geo.index?.array
        const co = o.material.color.clone().convertLinearToSRGB(),
          opa = o.material.opacity
        const m = M.multiplyMatrices(C, o.matrixWorld).elements
        let q = new Float32Array(p.length)
        for (let j = 0; j < p.length; j += 3) {
          const x = p[j],
            y = p[j + 1],
            z = p[j + 2]
          q[j] = (1 + x * m[0] + y * m[4] + z * m[8] + m[12]) * w * 0.5
          q[j + 1] = (1 - x * m[1] - y * m[5] - z * m[9] - m[13]) * h * 0.5
          q[j + 2] = x * m[2] + y * m[6] + z * m[10] + m[14]
        }
        const n = ind ? ind.length : p.length / 3
        for (let j = 0; j < n; j += 3) {
          let a = (ind ? ind[j] : j) * 3,
            b = (ind ? ind[j + 1] : j + 1) * 3,
            d = (ind ? ind[j + 2] : j + 2) * 3
          const x = q[a],
            y = q[a + 1],
            x1 = q[b],
            y1 = q[b + 1],
            x2 = q[d],
            y2 = q[d + 1]
          const X = x1 - x,
            Y = y1 - y,
            U = x2 - x,
            B = y2 - y,
            den = X * B - Y * U
          if (Math.abs(den) < 0.009 || (opa < 1 && den > 0)) continue
          let low = Math.max(0, Math.ceil(Math.min(x, x1, x2))),
            high = Math.min(w - 1, Math.max(x, x1, x2))
          let ylo = Math.max(0, Math.ceil(Math.min(y, y1, y2))),
            yhi = Math.min(h - 1, Math.max(y, y1, y2))
          if (low > high || ylo > yhi) continue
          let aZ = q[a + 2],
            dz = q[b + 2] - aZ,
            ez = q[d + 2] - aZ
          let col = geo.attributes.color?.array
          const slopeX = ((Y * ez - B * dz) * w * 5) / den,
            slopeY = ((U * dz - X * ez) * h * 5) / den
          const L =
            clamp(
              0.58 +
                (0.6 * (1 - 0.6 * slopeX - 0.8 * slopeY)) /
                  Math.sqrt(1 + slopeX * slopeX + slopeY * slopeY),
              0.3,
              1.22,
            ) * 255
          let r = col ? 255 * Math.sqrt(col[a]) : co.r * L,
            v = col ? 255 * Math.sqrt(col[a + 1]) : co.g * L,
            bl = col ? 255 * Math.sqrt(col[a + 2]) : co.b * L
          for (let yy = ylo; yy <= yhi; yy++)
            for (let xx = low; xx <= high; xx++) {
              let u = ((xx - x) * B - (yy - y) * U) / den,
                t = ((yy - y) * X - (xx - x) * Y) / den
              if (u < 0 || t < 0 || u + t > 1) continue
              const z = aZ + u * dz + t * ez,
                i = xx + yy * w
              if (z >= zbuf[i]) continue
              zbuf[i] = z
              const off = i * 4,
                buf = pixels.data,
                alpha = buf[off + 3] ? opa : 1
              buf[off] = r * alpha + buf[off] * (1 - alpha)
              buf[off + 1] = v * alpha + buf[off + 1] * (1 - alpha)
              buf[off + 2] = bl * alpha + buf[off + 2] * (1 - alpha)
              buf[off + 3] = Math.max(buf[off + 3], opa * 255)
            }
        }
      }
    g.putImageData(pixels, 0, 0)
  }
  return draw
}
export function stage(life, view = 7) {
  const c = $('s-canvas'),
    gl = c.getContext('webgl2', { alpha: true, antialias: true, preserveDrawingBuffer: true })
  const render = gl
    ? new T.WebGLRenderer({
        canvas: c,
        context: gl,
        alpha: true,
        antialias: true,
        preserveDrawingBuffer: true,
      })
    : null
  const soft = !gl ? softRenderer(c) : null
  const scene = new T.Scene(),
    cam = new T.OrthographicCamera(-5, 5, 5, -5, 0.01, 165),
    model = group(scene)
  scene.add(new T.HemisphereLight(0xedf6ff, 0xbdc4ff, 1.78))
  for (let [x, y, z, col, l] of [
    [-5, 7, 6, 0xfff2df, 2.16],
    [4, 3, -4, 0x71e7ff, 2.5],
    [4, -2, 1, 0xb6a6ff, 0.43],
  ]) {
    let light = new T.DirectionalLight(col, l)
    light.position.set(x, y, z)
    scene.add(light)
  }
  let yaw = 0,
    pitch = 0.12,
    target = V(),
    look = V(),
    span = view,
    goal = view,
    defaultPose = [0, 0.12, view, V()],
    auto = false,
    action = null,
    changed = true
  let last = 0,
    w = 0,
    h = 0,
    first = true,
    drawFrame = null
  let active = new Map(),
    pinch = null,
    tap = null
  const bar = $('s-tools')
  bar.innerHTML =
    button('s-spin', '', 'Rotate3d', 'sq') +
    button('s-in', '', 'Plus', 'sq') +
    button('s-out', '', 'Minus', 'sq') +
    button('s-recenter', '', 'Crosshair', 'sq')
  function tool(id, name, fn) {
    let b = $('s-' + id)
    b.setAttribute('aria-label', name)
    b.title = name
    b.onclick = fn
  }
  function focus(p, r, snap = false) {
    target.copy(p)
    goal = r
    if (snap || first) {
      span = r
      look.copy(target)
    }
    changed = true
  }
  function reset(a = defaultPose[0], b = defaultPose[1], r = defaultPose[2], p = defaultPose[3]) {
    defaultPose = [a, b, r, p.clone()]
    yaw = a
    pitch = b
    focus(p, r, true)
  }
  function zoom(f) {
    goal = clamp(goal * f, 0.32, defaultPose[2] * 3)
    changed = true
  }
  function turn(s) {
    auto = s
    $('s-spin').classList.toggle('hot', s)
    $('s-spin').setAttribute('aria-pressed', s)
  }
  tool('spin', 'Toggle rotation', () => turn(!auto))
  tool('in', 'Zoom in', () => zoom(0.72))
  tool('out', 'Zoom out', () => zoom(1.35))
  tool('recenter', 'Recenter', () => {
    turn(false)
    reset()
  })
  function project(p) {
    let q = p.clone().project(cam)
    return [((q.x + 1) * w) / 2, ((1 - q.y) * h) / 2]
  }
  function pick(e) {
    if (!action) return
    const rect = c.getBoundingClientRect(),
      p = new T.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        1 - (2 * (e.clientY - rect.top)) / rect.height,
      )
    const ray = new T.Raycaster()
    ray.setFromCamera(p, cam)
    for (let x of ray.intersectObject(model, true)) {
      let el = x.object,
        tag = null,
        visible = true
      while (el) {
        if (!el.visible || el.userData.skip) {
          visible = false
          break
        }
        if (el.userData.tag != null && tag == null) tag = el.userData.tag
        el = el.parent
      }
      if (visible && tag != null) {
        action(tag, x)
        return
      }
    }
  }
  c.style.touchAction = 'none'
  c.style.cursor = 'grab'
  c.onwheel = (e) => {
    e.preventDefault()
    zoom(Math.exp(clamp(e.deltaY * 0.0018, -0.45, 0.45)))
  }
  c.onpointerdown = (e) => {
    if (e.button !== 0) return
    c.setPointerCapture(e.pointerId)
    c.style.cursor = 'grabbing'
    active.set(e.pointerId, [e.clientX, e.clientY])
    tap = active.size === 1 ? [e.clientX, e.clientY] : null
    pinch = null
  }
  c.onpointermove = (e) => {
    if (!active.has(e.pointerId)) return
    const [x, y] = active.get(e.pointerId)
    active.set(e.pointerId, [e.clientX, e.clientY])
    if (active.size === 1) {
      if (tap && Math.hypot(tap[0] - e.clientX, tap[1] - e.clientY) < 5) return
      turn(false)
      tap = null
      yaw -= (e.clientX - x) * 0.0105
      pitch = clamp(pitch + (e.clientY - y) * 0.009, -1.52, 1.52)
    } else {
      const [a, b] = [...active.values()],
        s = Math.hypot(b[0] - a[0], b[1] - a[1])
      if (pinch && s > 0) zoom(pinch / s)
      pinch = s
    }
    changed = true
  }
  c.onpointerup = (e) => {
    if (tap) pick(e)
    active.delete(e.pointerId)
    tap = null
    c.style.cursor = 'grab'
  }
  c.onpointercancel = (e) => {
    active.delete(e.pointerId)
    tap = null
  }
  function draw(dt, time) {
    if (drawFrame) {
      if (drawFrame(dt, time) !== false) changed = true
    }
    if (auto) {
      yaw += dt * 0.34
      changed = true
    }
    if (w !== c.clientWidth || h !== c.clientHeight) {
      w = c.clientWidth || 1
      h = c.clientHeight || 1
      changed = true
      if (gl) {
        const ratio = Math.min(2.0, devicePixelRatio, Math.sqrt(1800000 / (w * h)))
        render.setSize(Math.round(w * ratio), Math.round(h * ratio), false)
      }
    }
    if (!changed) return
    const f = 1 - Math.exp(-8.2 * dt)
    span += (goal - span) * f
    look.lerp(target, f)
    changed = Math.abs(span - goal) > 0.0003 || look.distanceTo(target) > 0.0003
    let scale = span * 0.5
    cam.left = -scale * Math.max(1, w / h)
    cam.right = -cam.left
    cam.top = scale * Math.max(1, h / w)
    cam.bottom = -cam.top
    cam.position
      .set(sin(yaw) * cos(pitch), sin(pitch), cos(yaw) * cos(pitch))
      .multiplyScalar(60)
      .add(look)
    cam.lookAt(look)
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    if (render) render.render(scene, cam)
    else soft(scene, cam)
    first = false
    if (api.overlay) api.overlay(project)
  }
  const api = {
    model,
    cam,
    render,
    scene,
    focus,
    reset,
    turn,
    project,
    pick(fn) {
      action = fn
    },
    animate(fn) {
      drawFrame = fn
    },
    redraw() {
      changed = true
    },
    get lite() {
      return !gl
    },
  }
  life.loop(draw, gl ? 50 : 20)
  life.exit(() => {
    empty(scene)
    if (render) {
      render.dispose()
      render.forceContextLoss()
    }
  })
  if (!gl) $('s-mode').textContent = 'Software 3D'
  return api
}
