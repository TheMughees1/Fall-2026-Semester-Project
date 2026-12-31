import { canvas } from './paper-engine'
import { must } from './ui'
export const full = () => [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
]
export const clamp = (n, a, b) => Math.min(b, Math.max(a, n))
export function turned(src, rotation) {
  if (!rotation) return src
  const w = src.width,
    h = src.height,
    out = canvas(rotation % 2 ? h : w, rotation % 2 ? w : h)
  const ctx = out.getContext('2d')
  ctx.translate(out.width / 2, out.height / 2)
  ctx.rotate((Math.PI / 2) * rotation)
  ctx.drawImage(src, -w / 2, -h / 2)
  return out
}
export function valid(p) {
  return p.every(([x, y], i) => {
    const [u, v] = p[(i + 1) % 4],
      [a, b] = p[(i + 2) % 4]
    return (u - x) * (b - v) - (a - u) * (v - y) > 0.009
  })
}
// Find a bright connected sheet against a darker desk on a low resolution copy.
export function detect(src) {
  const s = 320 / Math.max(src.width, src.height),
    c = canvas(src.width * s, src.height * s)
  const { width: w, height: h } = c,
    g = c.getContext('2d')
  g.drawImage(src, 0, 0, w, h)
  let d = g.getImageData(0, 0, w, h).data,
    l = new Uint8Array(w * h),
    hist = new Int32Array(256),
    sum = 0
  for (let k = 0; k < l.length; k++) {
    l[k] = Math.round(0.299 * d[4 * k] + 0.587 * d[4 * k + 1] + 0.114 * d[4 * k + 2])
    hist[l[k]]++
    sum += l[k]
  }
  let best = 0,
    threshold = 132,
    count = 0,
    t = 0
  for (let i = 0; i < 255; i++) {
    t += hist[i] * i
    count += hist[i]
    if (!count || count === l.length) continue
    const v = count * (l.length - count) * (t / count - (sum - t) / (l.length - count)) ** 2
    if (v > best) {
      best = v
      threshold = i
    }
  }
  let widest = 0,
    points = null
  const q = new Int32Array(l.length)
  const low = clamp(threshold + 1, 90, 229)
  for (let k = 0; k < l.length; k++)
    if (l[k] >= low) {
      let head = 0,
        tail = 0
      q[tail++] = k
      l[k] = 0
      let m = [Infinity, Infinity, Infinity, Infinity],
        a = []
      while (head < tail) {
        const j = q[head++],
          x = j % w,
          y = Math.floor(j / w)
        const costs = [x + y, y - x, -x - y, x - y]
        for (let n = 0; n < 4; n++)
          if (costs[n] < m[n]) {
            m[n] = costs[n]
            a[n] = [x / w, y / h]
          }
        for (let p of [x ? j - 1 : -1, x < w - 1 ? j + 1 : -1, j - w, j + w])
          if (l[p] >= low) {
            l[p] = 0
            q[tail++] = p
          }
      }
      if (tail > widest && tail > 0.13 * w * h && valid(a)) {
        widest = tail
        points = a
      }
    }
  if (!points || points.every(([x, y], i) => Math.hypot(x - full()[i][0], y - full()[i][1]) < 0.045))
    return null
  return points.map(([x, y], i) => [
    clamp(x + (i === 0 || i === 3 ? -0.005 : 0.005), 0, 1),
    clamp(y + (i < 2 ? -0.005 : 0.005), 0, 1),
  ])
}
export function warp(src, poly, limit = 2460) {
  must(valid(poly), 'Move each corner to the matching page corner.')
  const W = src.width,
    H = src.height,
    p = poly.map(([u, v]) => [u * (W - 1), v * (H - 1)])
  const dist = (i, j) => Math.hypot(p[j][0] - p[i][0], p[j][1] - p[i][1])
  const width = Math.max(dist(0, 1), dist(2, 3)),
    height = Math.max(dist(0, 3), dist(1, 2))
  must(Math.min(width, height) > 1, 'Choose a larger page area.')
  const s = Math.min(1, limit / Math.max(width, height))
  const out = canvas((width + 1) * s, (height + 1) * s),
    w = out.width,
    h = out.height,
    ctx = out.getContext('2d')
  if (JSON.stringify(poly) === JSON.stringify(full())) {
    ctx.drawImage(src, 0, 0, w, h)
    return out
  }
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = p
  const dx = x0 - x1 + x2 - x3,
    dy = y0 - y1 + y2 - y3,
    ax = x1 - x2,
    bx = x3 - x2,
    ay = y1 - y2,
    by = y3 - y2,
    z = ax * by - bx * ay
  const e = (dx * by - bx * dy) / z,
    f = (ax * dy - dx * ay) / z
  const a = x1 - x0 + e * x1,
    b = x3 - x0 + f * x3,
    c = y1 - y0 + e * y1,
    d = y3 - y0 + f * y3
  const input = src.getContext('2d').getImageData(0, 0, W, H).data,
    o = ctx.createImageData(w, h),
    pix = o.data
  for (let j = 0; j < h; j++) {
    const v = j / (h - 1)
    for (let i = 0; i < w; i++) {
      const u = i / (w - 1),
        k = 1 / (e * u + f * v + 1)
      const x = clamp((a * u + b * v + x0) * k, 0, W - 1.000001),
        y = clamp((c * u + d * v + y0) * k, 0, H - 1.000001)
      const xi = x | 0,
        yi = y | 0,
        wx = x - xi,
        wy = y - yi,
        t = (j * w + i) * 4,
        off = (yi * W + xi) * 4
      for (let l = 0; l < 3; l++) {
        const o1 = off + l,
          o2 = o1 + 4 * W
        pix[t + l] =
          (1 - wy) * ((1 - wx) * input[o1] + wx * input[o1 + 4]) +
          wy * ((1 - wx) * input[o2] + wx * input[o2 + 4])
      }
      pix[t + 3] = 255
    }
  }
  ctx.putImageData(o, 0, 0)
  return out
}
export const presets = {
  original: { tone: 'color', light: 0, contrast: 0, shadows: 0, sharp: 0 },
  clean: { tone: 'color', light: 6, contrast: 16, shadows: 74, sharp: 30 },
  grey: { tone: 'grey', light: 4, contrast: 20, shadows: 68, sharp: 25 },
  mono: { tone: 'mono', light: 0, contrast: 3, shadows: 90, sharp: 15 },
  vivid: { tone: 'color', light: 4, contrast: 20, shadows: 12, sharp: 50 },
}
export function enhance(c, { tone, light, contrast, shadows, sharp }) {
  if (tone === 'color' && !light && !contrast && !shadows && !sharp) return c
  const { width: w, height: h } = c,
    g = c.getContext('2d'),
    img = g.getImageData(0, 0, w, h),
    data = img.data
  const stride = w + 1,
    integral = new Uint32Array((h + 1) * stride),
    grey = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) {
    let sum = 0
    for (let x = 0; x < w; x++) {
      const p = y * w + x,
        k = 4 * p
      grey[p] = (0.299 * data[k] + 0.587 * data[k + 1] + 0.114 * data[k + 2] + 0.5) | 0
      sum += grey[p]
      integral[(y + 1) * stride + x + 1] = sum + integral[y * stride + x + 1]
    }
  }
  const r = Math.max(5, Math.round(Math.min(w, h) * 0.026)),
    boost = (100 + contrast) / (100 - contrast)
  for (let y = 0; y < h; y++) {
    const top = Math.max(0, y - r),
      bot = Math.min(h, y + r + 1)
    for (let x = 0; x < w; x++) {
      const p = y * w + x,
        k = 4 * p,
        v = grey[p],
        l = Math.max(0, x - r),
        a = Math.min(w, x + r + 1)
      const mean =
        (integral[bot * stride + a] -
          integral[top * stride + a] -
          integral[bot * stride + l] +
          integral[top * stride + l]) /
        ((bot - top) * (a - l))
      const edge =
        x && y && x < w - 1 && y < h - 1
          ? v - (grey[p + 1] + grey[p - 1] + grey[p - w] + grey[p + w]) * 0.25
          : 0
      const intensity = v + shadows * 0.01 * ((v * 248) / Math.max(mean, 74) - v) + edge * sharp * 0.025
      const n = (intensity - 128) * boost + 128 + light
      if (tone === 'mono') {
        data[k] = data[k + 1] = data[k + 2] = n > 195 ? 255 : 0
      } else
        for (let j = 0; j < 3; j++)
          data[k + j] = n + (tone === 'color' ? (data[k + j] - v) * Math.min(1.28, boost) : 0)
    }
  }
  g.putImageData(img, 0, 0)
  return c
}
export function examplePage() {
  const c = canvas(1160, 1370),
    g = c.getContext('2d')
  let desk = g.createLinearGradient(0, 0, 1160, 1370)
  desk.addColorStop(0, '#344862')
  desk.addColorStop(1, '#12233a')
  g.fillStyle = desk
  g.fillRect(0, 0, 1160, 1370)
  g.translate(580, 685)
  g.rotate(-0.102)
  g.translate(-453, -582)
  g.shadowColor = '#02132a99'
  g.shadowBlur = 26
  g.shadowOffsetY = 14
  g.fillStyle = '#fff'
  g.fillRect(0, 0, 906, 1164)
  g.shadowColor = 'transparent'
  g.fillStyle = '#235962'
  g.fillRect(68, 82, 54, 54)
  g.fillStyle = '#147379'
  g.font = 'bold 21px Arial'
  g.fillText('SIGHTLINE     /     PHYSICS LAB', 145, 117)
  g.fillStyle = '#263852'
  g.font = 'bold 57px Arial'
  g.fillText('Projectile motion', 68, 232)
  g.font = '26px Arial'
  g.fillText('An investigation of launch angle and horizontal range', 70, 290)
  g.fillStyle = '#e1edf0'
  g.fillRect(66, 344, 775, 342)
  g.strokeStyle = '#36628c'
  g.lineWidth = 5
  g.beginPath()
  g.moveTo(101, 648)
  g.quadraticCurveTo(467, 147, 807, 648)
  g.stroke()
  g.fillStyle = '#07806a'
  g.beginPath()
  g.arc(462, 398, 13, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = '#24344c'
  g.font = 'bold 28px Arial'
  g.fillText('Observations', 67, 763)
  g.font = '25px Arial'
  ;[
    'The initial speed is 22 metres per second.',
    'The range depends on the angle of projection.',
    'Compare two launches at 30 and 60 degrees.',
    'Record the flight time for each trial.',
  ].forEach((t, i) => g.fillText(t, 67, 821 + i * 46))
  g.fillStyle = '#36628c'
  g.fillRect(67, 1047, 765, 3)
  g.font = '20px Arial'
  g.fillText('Class notes      /      Mechanics', 67, 1100)
  g.fillText('01', 806, 1100)
  const shade = g.createLinearGradient(100, 190, 850, 990)
  shade.addColorStop(0, '#34342822')
  shade.addColorStop(0.4, '#3427146b')
  shade.addColorStop(1, '#624c200d')
  g.fillStyle = shade
  g.fillRect(0, 0, 906, 1164)
  return c
}
