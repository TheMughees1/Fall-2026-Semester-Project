// No WebGL? Use frames rendered by the same scene engine for the film and a CPU map.
import { PerspectiveCamera, Matrix4 } from 'three'
import { solar, tint, place, sun, V, smooth, LY, center } from './astronomy'
import { cameraFor, coords } from './cosmos-engine'
import { shot } from './cosmos-view'
export async function liteEngine(canvas, cat) {
  const ctx = canvas.getContext('2d', { alpha: false }),
    cam = new PerspectiveCamera()
  const images = await Promise.all(
    Array.from({ length: 15 }, async (_, i) => {
      const x = new Image()
      x.src = shot(i - 1)
      await x.decode()
      return x
    }),
  )
  let random = 119
  const rand = () => (random = Math.imul(16807, random) >>> 0) / 4294967296
  const dust = Array.from({ length: 2600 }, () => {
    const z = 2 * rand() - 1,
      r = 100 + 167 * rand()
    return place(r * Math.sqrt(1 - z * z), rand() * Math.PI * 2, z * r)
  })
  const back = Array.from({ length: 550 }, () => [rand(), rand(), rand()])
  const galaxy = Array.from({ length: 24500 }, (_, i) => {
    const r = 0.03 + rand() ** 1.6,
      q = r * 50000 * LY
    return place(
      q,
      (Math.PI / 2) * (i % 4) + Math.log(0.085 + r) * 4.4 + 0.38 + (rand() - 0.5) * 0.46,
      (rand() - 0.5) * 3200 * LY,
    ).add(center)
  })
  const col = (v) => 'rgb(' + v.map((x) => Math.round(255 * x)).join(',') + ')'
  function draw(v, t, w, h) {
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    }
    cameraFor(cam, v, w, h)
    ctx.fillStyle = '#030615'
    ctx.fillRect(0, 0, w, h)
    if (v.scene != null || v.cover) {
      const i = v.scene ?? -1,
        im = images[1 + i],
        a = im.width / im.height
      let wide = w / h > a ? w : Math.min(h * a, w * (v.cover ? 1.72 : 1.48)),
        high = wide / a
      let dx = (w - wide) / 2,
        dy = (h - high) / 2
      if (w / h < 1 && v.cover) {
        dx = (w - wide) * 0.945
        dy = h * 0.28 - high * 0.5
      }
      ctx.drawImage(im, dx, dy, wide, high)
      if (wide > 1.1 * w && v.cover) {
        const veil = ctx.createLinearGradient(0, dy + high * 0.64, 0, dy + high)
        veil.addColorStop(0, '#03061500')
        veil.addColorStop(1, '#030615')
        ctx.fillStyle = veil
        ctx.fillRect(0, dy + high * 0.64, w, high * 0.36 + 1)
      }
      return cam
    }
    for (let [x, y, k] of back) {
      ctx.fillStyle = 'rgba(216,224,255,' + k * 0.5 + ')'
      ctx.fillRect(x * w, y * h, 1, 1)
    }
    let focal = (h * 0.5) / Math.tan((cam.fov * Math.PI) / 360)
    const mark = (pos, color, sz, bright = false) => {
      const [x, y, ok] = coords(pos, cam, w, h)
      if (!ok || x < 0 || x > w || y < 0 || y > h) return
      ctx.fillStyle = color
      if (bright) {
        ctx.shadowColor = color
        ctx.shadowBlur = 14
        ctx.beginPath()
        ctx.arc(x, y, sz, 0, Math.PI * 2)
        ctx.fill()
        ctx.shadowBlur = 0
      } else ctx.fillRect(x, y, sz, sz)
    }
    const d = cam.position.length()
    if (d > LY * 5000) {
      for (let p of galaxy) mark(p, p.distanceTo(center) < 1.5e6 ? '#ffc590ad' : '#84baff77', 1.64)
      mark(sun, '#fbd69b', 3, true)
    } else if (d > 1120 || v.focus) {
      const m = new Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
      const p = V()
      for (let i = 0; i < cat.n; i++) {
        p.fromArray(cat.positions, i * 3).applyMatrix4(m)
        if (Math.abs(p.x) > 1 || Math.abs(p.y) > 1 || Math.abs(p.z) > 1) continue
        const r = cat.sizes[i]
        ctx.fillStyle = cat.colors[i * 3] > 0.9 ? '#ffcc9fba' : '#a2d5ffae'
        ctx.fillRect(((1 + p.x) * w) / 2, ((1 - p.y) * h) / 2, Math.max(1, r), Math.max(1, r))
      }
      for (let s of cat.named) mark(s.pos, col(tint(s.ci)), 2.7, true)
    } else if (d > 225) for (let pos of dust) mark(pos, '#8ebffe83', 1.6)
    if (d < 250 && v.r > 10) {
      for (let b of solar) {
        b.current = b.point
        ctx.beginPath()
        for (let j = 0; j <= 120; j++) {
          let [x, y, ok] = coords(place(b.d, (Math.PI * j) / 60), cam, w, h)
          if (ok) ctx.lineTo(x, y)
        }
        ctx.strokeStyle = '#bcd6ff35'
        ctx.stroke()
        mark(
          b.point,
          b.k === 2 ? '#66baff' : '#e6c69d',
          Math.max(2, (b.r * focal) / cam.position.distanceTo(b.point)),
          true,
        )
      }
    }
    const p = v.focus?.pos || sun,
      r = cam.position.distanceTo(p)
    if (r > 10 && r < 1500) mark(p, '#ffd997', Math.max(2, focal / r), true)
    if (r <= 10 || v.planet) {
      const b = v.planet,
        [x, y] = coords(b ? b.point : p, cam, w, h),
        size = (focal * (b?.r || 1)) / v.r
      let a = ctx.createRadialGradient(x - size * 0.52, y - size * 0.42, 2, x, y, size)
      let colour = b
        ? ['#eee3c1', '#e4c486', '#5da9de', '#c55232', '#ffddbf', '#fff3be', '#73edff', '#6d99ed'][b.k]
        : col(tint(v.focus?.ci ?? 1.05))
      a.addColorStop(0, '#fff9eb')
      a.addColorStop(0.46, colour)
      a.addColorStop(1, b ? '#141328' : colour)
      ctx.fillStyle = a
      ctx.shadowBlur = 32
      ctx.shadowColor = colour
      ctx.beginPath()
      ctx.arc(x, y, size, 0, Math.PI * 2)
      ctx.fill()
      ctx.shadowBlur = 0
      if (b?.k === 5) {
        ctx.beginPath()
        ctx.ellipse(x, y, size * 2.1, size * 0.43, 0.35, 0, Math.PI * 2)
        ctx.lineWidth = size * 0.18
        ctx.strokeStyle = '#ffdfafbd'
        ctx.stroke()
        ctx.lineWidth = 1
      }
    }
    return cam
  }
  return { draw, cam, lite: true, quality() {}, dispose() {} }
}
