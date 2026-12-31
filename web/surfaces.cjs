// Optional authoring tool. Noise fields for the corona, star-forming regions and sky.
// Usage: node surfaces.cjs    (Node + ffmpeg, offline)
const { spawnSync } = require('node:child_process')
const { join } = require('node:path')
const { sin, cos, abs, pow, sqrt, atan2, max, min, PI, exp, floor } = Math
let seed = 593419
function random() {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
  return seed / 4294967296
}
const arr = Float32Array.from({ length: 1024 * 1024 }, () => random() - 0.5)
function n(x, y, span = 1024) {
  const X = floor(x),
    Y = floor(y),
    a = X & (span - 1),
    b = (X + 1) & (span - 1),
    c = (Y & 1023) << 10,
    d = ((Y + 1) & 1023) << 10
  let u = x - X,
    v = y - Y
  u *= u * (3 - 2 * u)
  v *= v * (3 - 2 * v)
  return (arr[c + a] * (1 - u) + arr[c + b] * u) * (1 - v) + (arr[d + a] * (1 - u) + arr[d + b] * u) * v
}
function fb(x, y, k = 7, span = 1024, g = 0.57) {
  let a = 1,
    t = 0
  while (k--) {
    t += a * n(x, y, span)
    x *= 2
    y *= 2
    a *= g
    span = min(1024, span * 2)
  }
  return t
}
const sat = (x) => min(1, max(0, x))
function bake(name, w, h, fn, q) {
  let b = Buffer.alloc(w * h * 3),
    i = 0
  for (let j = 0; j < h; j++)
    for (let k = 0; k < w; k++) {
      const c = fn((k + 0.5) / w, (j + 0.5) / h)
      for (let t = 0; t < 3; t++) b[i++] = sat(c[t]) * 255 + 0.5
    }
  const p = spawnSync(
    'ffmpeg',
    [
      '-loglevel',
      'error',
      '-y',
      '-f',
      'rawvideo',
      '-pix_fmt',
      'rgb24',
      '-s',
      w + 'x' + h,
      '-i',
      'pipe:0',
      '-frames:v',
      '1',
      '-quality',
      String(q),
      '-compression_level',
      '5',
      join(__dirname, '../assets', name + '.webp'),
    ],
    { input: b },
  )
  if (p.status) throw Error(String(p.stderr))
  console.log(name)
}
bake(
  'plasma',
  2048,
  1024,
  (u, v) => {
    const x = u * 32,
      y = v * 16
    const a = fb(x, y, 6, 32),
      b = fb(x, y + 95, 6, 32)
    const f = fb(x + a * 1.9, y + b * 1.9, 6, 32, 0.71),
      r = fb(2 * x + b, 2 * y - a, 6, 64, 0.71)
    const filament = exp(-abs(f) * 8) * 0.31 + exp(-abs(r) * 18) * 0.12
    const activity = n(x * 0.5 + 6, y * 0.5, 16)
    const value =
      0.44 +
      0.12 * b -
      0.14 * a +
      0.32 * f +
      0.16 * r +
      0.18 * n(x * 16, y * 16, 512) +
      filament +
      0.22 * activity
    return [value, 0.5 + a * 0.5, 0.5 + b * 0.6]
  },
  94,
)
bake(
  'ether',
  2048,
  1024,
  (u, v) => {
    const x = u * 16,
      y = (v - 0.5) * 8
    const k = 1 - abs(v * 2 - 1)
    const a = fb(x, y, 7, 16),
      b = fb(x, y + 40, 8, 16, 0.68)
    const r = fb(x * 2 + b * 1.65, y * 2 + a * 0.9, 8, 32, 0.68)
    const hot = sat(0.38 + n(x * 0.5, 12 + y * 0.5, 8) * 1.72)
    const d = y + 0.95 * sin(u * PI * 4 + 0.3) + 0.3 * a + 0.17 * b
    const band = exp(-abs(d) * 1.95) * sat(k * 2)
    const s = exp(-abs(d + r * 0.18) * 2.2)
    const haze = pow(sat(0.61 + b * 0.8 + r * 0.45 + a * 0.18), 2) * (0.11 + band * 0.8) * k
    const dust = (0.24 * band + 0.22 * haze) * sat(0.69 + r * 0.6 - b * 0.22) + 0.023 * k
    const neb = (pow(sat(0.6 + a + b * 0.46), 3) * s * 0.78 + haze) * 0.38
    const pin = random() > 0.97 ? pow(random(), 3) * haze * 0.53 : 0
    return [
      0.008 + (0.2 + hot * 0.92) * dust + neb * (0.28 + 0.62 * hot) + pin,
      0.012 + dust * (0.47 + hot * 0.19) + neb * 0.38 + pin,
      0.039 + dust * (1.02 - hot * 0.52) + neb * (0.8 - 0.54 * hot) + pin,
    ]
  },
  92,
)
bake(
  'spiral',
  2048,
  2048,
  (u, v) => {
    let x = u * 2 - 1,
      y = v * 2 - 1,
      r = sqrt(x * x + y * y)
    if (r > 1) return [0, 0, 0]
    let a = fb(x * 8, y * 8, 8),
      b = fb(x * 11 + 2, y * 11 - 2, 8, 1024, 0.72)
    let rough = fb(x * 33 + 2 * b, y * 33 + a, 7, 1024, 0.74)
    let phase = (atan2(y, x) - 4.4 * Math.log(0.085 + r)) * 4 + 0.97 * a + 0.51 * b
    let arm = exp((sin(phase) - 1) * 2.1)
    let dark = sat(0.34 + sin(phase - 0.92) * 0.22 + b * 0.55 + rough * 0.6)
    let k = exp(-r * 2.74) * sat((0.99 - r) * 5)
    let f =
      (0.5 + arm * 1.25) * (0.8 + 0.7 * b + 0.4 * a + rough * 0.5 + random() * 0.45) * k * (1 - 0.82 * dark)
    let bar = exp(-sqrt(x * x + y * y * 7) * 9.6),
      core = exp(-r * 8) * (1 + b * 0.42)
    let d = core * 1.52 + bar * 0.68
    let c = (0.24 + arm * 0.53) * k
    let h = pow(max(0, rough * 0.87 + b * 0.7), 3) * k * arm
    return [
      0.65 * f + 0.45 * c + d + 0.55 * h,
      0.82 * f + 0.68 * c + 0.73 * d + 0.13 * h,
      1.18 * f + 1.1 * c + 0.42 * d + 0.36 * h,
    ]
  },
  90,
)
