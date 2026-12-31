import { Vector3, MathUtils } from 'three'
import { data } from './ui.js'
import scenes from './tour.json'
export { scenes }
export const duration = scenes.at(-1).end
export const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z)
export const clamp = MathUtils.clamp,
  lerp = MathUtils.lerp
export const LY = 200,
  center = V(-26000 * LY, 0, 0),
  earth = V(8, 0, 0),
  probe = V(45, 10, 12),
  sun = V()
export const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x))
export const place = (r, a, h = 0) => V(r * Math.cos(a), h, r * Math.sin(a))
export const namesCount = 461
export function heat(ci) {
  if (ci == null || ci < -0.4 || ci > 2) return null
  return Math.round((4600 * (1 / (0.92 * ci + 1.7) + 1 / (0.92 * ci + 0.62))) / 10) * 10
}
export function tint(ci) {
  if (ci == null) return [1, 0.94, 0.91]
  const colors = [
    [-0.4, 0.41, 0.64, 1],
    [0.05, 0.66, 0.8, 1],
    [0.44, 1, 0.98, 0.88],
    [0.7, 1, 0.84, 0.57],
    [1.25, 1, 0.58, 0.3],
    [2.15, 1, 0.24, 0.105],
  ]
  let idx = colors.findIndex((c) => ci < c[0])
  idx = idx < 0 ? 5 : Math.max(1, idx)
  let a = colors[idx - 1],
    b = colors[idx],
    h = clamp((ci - a[0]) / (b[0] - a[0]), 0, 1)
  return [1, 2, 3].map((i) => lerp(a[i], b[i], h))
}
export const solar = [
  [
    'Mercury',
    3.25,
    0.081,
    1.8,
    0.39,
    0.24,
    'The smallest planet. Its iron core fills most of its interior.',
  ],
  [
    'Venus',
    5.25,
    0.16,
    4.21,
    0.72,
    0.615,
    'Thick clouds hide the hottest planetary surface in our Solar System.',
  ],
  [
    'Earth',
    8,
    0.218,
    0,
    1,
    1,
    'The origin of the Voyager greetings. One astronomical unit is the average Earth–Sun distance.',
  ],
  ['Mars', 10.6, 0.14, 2.66, 1.52, 1.88, 'Iron oxides give the dust on Mars its rusty colour.'],
  ['Jupiter', 15.8, 0.84, 5.43, 5.2, 11.86, 'The largest planet. Storms churn through bands of clouds.'],
  [
    'Saturn',
    22,
    0.69,
    3.38,
    9.58,
    29.45,
    'The rings are made of independently orbiting ice and rock. Sunlight takes about 80 minutes to reach them.',
  ],
  ['Uranus', 28, 0.42, 0.76, 19.2, 84, 'An ice giant that spins almost on its side.'],
  [
    'Neptune',
    36,
    0.42,
    2.09,
    30.1,
    164.8,
    'The outermost of the eight planets takes almost 165 Earth years to orbit the Sun.',
  ],
].map(([name, d, r, a, au, period, info], i) => ({
  name,
  d,
  r,
  a,
  au,
  period,
  info,
  k: i,
  point: place(d, a),
}))
export const saturn = solar[5].point
export const starInfo = {
  Sun: 'Our star fuses hydrogen into helium. Light from its surface takes a little over eight minutes to reach Earth.',
  'Proxima Centauri':
    'The nearest star beyond the Sun belongs to the Alpha Centauri system. Its planet Proxima b circles it in about eleven Earth days.',
  'Rigil Kentaurus':
    'Alpha Centauri A. It forms a close pair with Toliman, the second bright star of the Alpha Centauri system.',
  Toliman: 'Alpha Centauri B. Its companion Alpha Centauri A is also called Rigil Kentaurus.',
  Sirius:
    'The brightest star in our night sky has a faint companion. Sirius B is a white dwarf roughly the size of Earth.',
  Vega: 'A blue-white star in Lyra. Its light is often used as a reference when measuring the brightness of other stars.',
  Arcturus:
    'An orange giant in Boötes. Compare its colour to Vega’s to see the effect of surface temperature.',
  Polaris:
    'Earth’s spin axis points close to Polaris. In the northern sky, other stars appear to turn around it as Earth rotates.',
  Betelgeuse:
    'A red supergiant marking one shoulder of Orion. Distance measurements for this star vary substantially.',
  Rigel:
    'A blue supergiant at Orion’s foot. Contrast it with Betelgeuse, at the other end of the constellation.',
}
function half(bits) {
  let e = (bits >> 10) & 31,
    m = bits & 1023
  return (bits & 32768 ? -1 : 1) * (e === 0 ? m * 2 ** -24 : (1024 + m) * 2 ** (e - 25))
}
export function catalogue() {
  const b = data('hyg'),
    dv = new DataView(b.buffer, b.byteOffset, b.length),
    n = b.length / 11
  const labels = JSON.parse(new TextDecoder().decode(data('names')))
  const positions = new Float32Array(n * 3),
    colors = new Float32Array(n * 3),
    sizes = new Float32Array(n),
    ids = new Uint32Array(n)
  for (let i = 0, j = 0; i < n; i++, j += 11) {
    for (let p = 0; p < 3; p++) positions[i * 3 + p] = half(dv.getUint16(j + p * 2, true)) * LY
    ids[i] = b[j + 8] + 256 * b[j + 9] + 65536 * b[j + 10]
    colors.set(tint(b[j + 6] == 255 ? null : (b[j + 6] - 40) * 0.01), i * 3)
    sizes[i] = clamp(1.85 - (b[j + 7] - 16) * 0.012, 0.52, 1.9)
  }
  const stars = new Map(),
    byName = {},
    named = []
  for (let [i, name, con, spect, ci, mag, hip, x, y, z] of labels) {
    const pos = V(x, y, z).multiplyScalar(LY)
    const s = { i, id: ids[i], name, con, spect, ci, mag, hip, pos, dist: pos.length() / LY }
    pos.toArray(positions, 3 * i)
    stars.set(i, s)
    byName[name] = s
    named.push(s)
    sizes[i] = 2.2 + clamp(2 - mag * 0.43, 0, 2.7)
  }
  named.sort((a, b) => a.dist - b.dist)
  const get = (i) => {
    if (stars.has(i)) return stars.get(i)
    const pos = V().fromArray(positions, i * 3)
    return {
      pos,
      i,
      id: ids[i],
      name: 'HYG ' + ids[i],
      ci: b[11 * i + 6] == 255 ? null : (b[11 * i + 6] - 40) * 0.01,
      mag: (b[11 * i + 7] - 16) * 0.1,
      dist: pos.length() / LY,
    }
  }
  return { positions, colors, sizes, ids, byName, named, n, get }
}
// A pose is a focus, a camera range, two angles and an optical offset in screen fractions.
export const pose = (p, r, a = 0, h = 0.14, x = 0, y = 0) => ({ p, r, a, h, x, y })
export const blend = (a, b, t) => {
  let delta = Math.atan2(Math.sin(b.a - a.a), Math.cos(b.a - a.a))
  return pose(
    a.p.clone().lerp(b.p, t),
    Math.exp(lerp(Math.log(a.r), Math.log(b.r), t)),
    a.a + t * delta,
    lerp(a.h, b.h, t),
    lerp(a.x, b.x, t),
    lerp(a.y, b.y, t),
  )
}
// For large differences in scale, pan only when the view is wide enough.
export function fly(a, b, t) {
  const k = smooth(t),
    span = a.p.distanceTo(b.p)
  let out = blend(a, b, k)
  if (span < 1e-6) return out
  let high = Math.max(a.r, b.r, span * 1.55)
  let up = Math.log(high / a.r),
    down = Math.log(high / b.r)
  const len = up + down + 1.6,
    u = len * k
  let q = smooth((u - up + 1.1) / 3.8)
  if (up < 1.1) q = smooth(u / Math.min(len, up + 2.7))
  if (down < 1.1) q = smooth((u - Math.max(0, up - 1.1)) / (len - Math.max(0, up - 1.1)))
  if (up + down < 0.5) q = k
  out.p.copy(a.p).lerp(b.p, q)
  out.r = Math.exp(Math.log(high) - Math.max(0, up - u, u - up - 1.6))
  return out
}
export function stage(time) {
  return Math.max(
    0,
    scenes.findLastIndex((c) => time >= c.start),
  )
}
export function director(cat) {
  const prox = cat.byName['Proxima Centauri'],
    sirius = cat.byName.Sirius
  const mark = cat.byName.Arcturus.pos.clone().lerp(cat.byName.Vega.pos, 0.5)
  const v = (p, ...args) => pose(p, ...args)
  const shots = [
    [v(earth, 0.703, -0.73, 0.29, 0.11, -0.05), v(earth, 1.02, 0.38, 0.23, -0.035, -0.04)],
    [v(sun, 3.06, -0.52, 0.12, -0.13, 0.055), v(sun, 5.17, -0.12, -0.12, 0, -0.03)],
    [v(sun, 23, 0.33, 0.39), v(sun, 79, -0.45, 0.83, 0, -0.04)],
    [v(saturn, 6.6, 0.69, 0.01, 0.05, -0.04), v(saturn, 4.17, -0.14, 0.56, -0.11, -0.04)],
    [v(probe, 4.4, -0.57, 0.43, 0.085, -0.05), v(probe, 2.72, 0.79, -0.28, -0.05, -0.04)],
    [v(sun, 335, 0.4, 0.58), v(sun, 896, -0.49, 0.1, 0, -0.035)],
    [v(prox.pos, 4.9, 0.31, 0.13, 0.065, -0.09), v(prox.pos, 3.85, -0.31, -0.1, -0.04, -0.04)],
    [v(sirius.pos, 4.4, 0.63, 0.07, -0.062, -0.045), v(sirius.pos, 6.6, -0.47, 0.26, -0.14, -0.06)],
    [v(sun, LY * 13, -0.9, 0.33), v(sun, LY * 39, 0.28, 0.23)],
    [v(mark, LY * 42, -1.65, -1.14), v(mark, LY * 39, -1.01, -1.37)],
    [v(sun, LY * 210, 0.31, 0.43), v(sun, LY * 4090, -0.6, 0.27)],
    [v(center, LY * 102000, 0.48, 0.39, 0, -0.05), v(center, LY * 136000, -0.28, 1.05, 0, -0.03)],
    [v(sun, LY * 25000, -0.18, 0.52), v(sun, 87, 0.52, 0.48)],
    [v(earth, 1.22, 0.76, 0.29, 0, -0.065), v(earth, 0.696, -0.56, 0.16, 0.02, -0.075)],
  ]
  function sample(i, t) {
    let [a, b] = shots[i],
      k = clamp(t, 0, 1),
      view = blend(a, b, k * 0.68 + 0.32 * smooth(k))
    if (i === 12) {
      const path = [
        a,
        v(sun, LY * 1300, 0.11, 0.35),
        v(sun, 370, 0.29, 0.23),
        v(probe, 4, -0.41, 0.26),
        v(probe, 5, 0.24, 0.1),
        v(sun, 86, 0.42, 0.7),
        b,
      ]
      const stops = [0, 0.24, 0.43, 0.65, 0.76, 0.93, 1]
      let j = Math.max(
        1,
        stops.findIndex((x) => x >= k),
      )
      view = fly(path[j - 1], path[j], (k - stops[j - 1]) / (stops[j] - stops[j - 1]))
    }
    return view
  }
  const cuts = [0, 2.1, 1.8, 2.1, 2.8, 2.2, 3.4, 4.1, 2.7, 1.6, 1.7, 3.1, 2.25, 3.35]
  return function (time) {
    const i = stage(time),
      c = scenes[i],
      prev = cuts[i] / 2,
      next = (cuts[i + 1] || 0) / 2
    let j = i,
      t = 0,
      cut = false
    if (time < c.start + prev && i) {
      t = (time - c.start + prev) / (2 * prev)
      cut = true
    }
    if (time >= c.end - next && next) {
      j = i + 1
      cut = true
      t = (time - c.end + next) / (2 * next)
    }
    const view = cut
      ? fly(sample(j - 1, 1), sample(j, 0), t)
      : sample(i, (time - c.start - prev) / (c.end - next - c.start - prev))
    view.rush = cut ? Math.sin(t * Math.PI) ** 2 : 0
    view.focus =
      j === 6 || j === 7
        ? j === 7 && cut && t < 0.5
          ? prox
          : j === 6
            ? prox
            : sirius
        : j === 8 && cut
          ? sirius
          : null
    view.orbit = i === 2 ? 3.9 * (1 - smooth((time - c.start - 1) / (c.end - c.start - 2.7))) : 0
    view.scene = i
    return view
  }
}
export const levels = [
  ['Sun', pose(sun, 4.6, -0.11, 0)],
  ['Planets', pose(sun, 81, 0.31, 0.76)],
  ['Oort Cloud', pose(sun, 865, 0.13, 0.23)],
  ['Near stars', pose(sun, LY * 27, 0.68, 0.25)],
  ['Star map', pose(sun, LY * 1100, 0.76, 0.55)],
  ['Galaxy', pose(center, LY * 129000, 0.46, 0.59)],
]
export const intro = pose(sun, 3.92, -0.49, 0.045, 0.196, -0.02)
