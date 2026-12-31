import {
  $,
  tabs,
  bind,
  sliders,
  panel,
  stats,
  caption,
  transport,
  sheet,
  lesson,
  info,
  button,
  select,
  blue,
  red,
  gold,
  mint,
  purple,
  grid,
  fmt,
} from './kit'
import {
  flight,
  pendulum,
  coulomb,
  magnet,
  tau,
  sin,
  cos,
  max,
  min,
  sqrt,
  hypot,
  abs,
  clamp,
} from './engine'
const challenges = [
  [
    'How would the fall change on the Moon?',
    'It takes longer. At a fixed height, the time is proportional to 1/√g. The two balls land together in a vacuum.',
  ],
  [
    'How can you double the period at a fixed angle?',
    'Make the string four times longer. For a fixed amplitude, the period is proportional to √L.',
  ],
  [
    'Which two launch angles give equal ranges on level ground?',
    'Complementary angles, such as 30° and 60°, because sin(2θ) has the same value for both. Set the launch height to zero.',
  ],
  [
    'If you double the distance, how does the force change?',
    'The force magnitude drops to one quarter. Opposite charges attract and like charges repel.',
  ],
  [
    'What happens if you reverse the current?',
    'The magnetic field reverses. Point your right thumb along the current. Your curled fingers show the direction of the field.',
  ],
]
const modes = ['Gravity', 'Pendulum', 'Projectile', 'Electricity', 'Magnetism']
const planets = [
  ['Earth', 9.81],
  ['Moon', 1.62],
  ['Mars', 3.71],
  ['Jupiter', 24.79],
]
const S = {
  planet: 0,
  h: 22,
  m: 4,
  L: 2.4,
  a: 38,
  speed: 22,
  angle: 42,
  start: 0,
  q: 3,
  Q: -4,
  r: 0.38,
  I: 7,
  dist: 9,
}
export function physics(life) {
  const s = { ...S },
    { c, g, size, line, arrow, disc, ball, glow, text } = sheet()
  let n = 2,
    sim,
    settings,
    player
  function options() {
    tabs(
      modes,
      (i) => {
        n = i
        options()
      },
      n,
    )
    let fields = [
      [
        ['h', 'Drop height', 2, 65, 1, ' m'],
        ['m', 'Blue ball mass', 1, 20, 1, ' kg'],
      ],
      [
        ['L', 'String length', 0.25, 4, 0.05, ' m'],
        ['a', 'Release angle', 5, 85, 1, '°'],
      ],
      [
        ['speed', 'Launch speed', 3, 55, 1, ' m/s'],
        ['angle', 'Launch angle', 5, 88, 1, '°'],
        ['start', 'Initial height', 0, 25, 1, ' m'],
      ],
      [
        ['q', 'Charge A', -8, 8, 0.5, ' μC'],
        ['Q', 'Charge B', -8, 8, 0.5, ' μC'],
        ['r', 'Distance', 0.1, 1, 0.01, ' m'],
      ],
      [
        ['I', 'Current', -15, 15, 0.5, ' A'],
        ['dist', 'Probe radius', 2, 18, 0.5, ' cm'],
      ],
    ][n]
    panel(
      (n < 3
        ? select(
            's-world',
            'Gravity',
            planets.map((x) => x[0] + '  ·  ' + x[1] + ' m/s²'),
            s.planet,
          )
        : '') +
        '<div id="s-fields"></div>' +
        button('s-reset', 'Reset values', 'RotateCcw'),
    )
    if (n < 3)
      bind(
        's-world',
        (e) => {
          s.planet = +e.target.value
          calc()
        },
        'change',
      )
    bind('s-reset', () => {
      Object.assign(s, S)
      options()
    })
    sliders(fields, s, calc)
    lesson(...challenges[n])
    const formulas = [
      ['y = h − ½gt²', 'Drop a 1 kg ball beside a second ball. Air resistance is ignored.'],
      [
        'θ″ = −(g/L) sin θ',
        'A numerical model includes large angles. It assumes a massless string and no friction.',
      ],
      [
        'x = vₓt   •   y = h + vᵧt − ½gt²',
        'The dotted arc predicts the path in uniform gravity. Arrows show the velocity components.',
      ],
      [
        'F = k |q₁q₂| / r²',
        'The small arrows show electric field direction. Large arrows indicate forces on the charges.',
      ],
      [
        'B = μ₀I / (2πr)',
        'A wire passes through the screen. A dot means current toward you. A cross means away.',
      ],
    ]
    info(...formulas[n])
    caption(
      ['Free fall', 'Simple pendulum', 'Projectile motion', 'Electric field', 'Magnetic field'][n],
      n < 3 ? 'Time in seconds · vacuum model' : 'Direction map · illustrative arrow lengths',
    )
    player = transport(draw, { normal: n >= 3 })
    calc()
  }
  function calc() {
    const gravity = planets[s.planet][1]
    if (n === 0) sim = flight(gravity, 0, 0, s.h)
    if (n === 1) sim = pendulum(gravity, s.L, s.a)
    if (n === 2) sim = flight(gravity, s.speed, s.angle, s.start)
    player.reset(n === 1 ? sim.T : n < 3 ? sim.time : 3, 0, player.active)
  }
  function draw(p, t) {
    const [w, h] = size(),
      G = planets[s.planet][1],
      cy = h * 0.51,
      cx = w / 2,
      m = min(w, h),
      small = w < 500
    if (n === 0) {
      let top = 67,
        floor = h - 33,
        z = (floor - top) / s.h,
        [, y, dy] = sim.at(t)
      let x1 = w * 0.35,
        x2 = w * 0.68
      for (let i = 0; i <= 4; i++) {
        let y = top + ((floor - top) * i) / 4
        line(50, y, w - 14, y, grid, 1, [3, 5])
        text(fmt(s.h * (1 - i / 4), 1) + ' m', 44, y, blue, 10, 'right')
      }
      line(46, floor + 14, w - 12, floor + 14, mint, 2)
      for (let [x, c, r, mass] of [
        [x1, gold, 10, 1],
        [x2, blue, 10 + sqrt(s.m), s.m],
      ]) {
        text(mass + ' kg', x, 30, c, 14)
        for (let k = 0; k < 12; k++)
          if (k / 12 < p) disc(x, floor - sim.at((k / 12) * sim.time)[1] * z, 2, c + '75')
        let yc = floor + 14 - y * z - r
        ball(x, yc, r, c)
        arrow(x + r + 6, yc, x + r + 6, min(floor + 13, yc + abs(dy) * 1.4), c, 2)
      }
      stats([
        ['Altitude', fmt(y) + ' m'],
        ['Speed', fmt(-dy) + ' m/s'],
        ['Fall time', fmt(sim.time) + ' s'],
      ])
    } else if (n === 1) {
      const [ang, v] = sim.at(p),
        am = (s.a * tau) / 360,
        R = min((h - 112) * (0.51 + (0.49 * s.L) / 4), (cx - 26) / sin(am)),
        y0 = 54
      g.beginPath()
      g.arc(cx, y0, R, Math.PI / 2 - am, Math.PI / 2 + am)
      g.strokeStyle = blue + '95'
      g.setLineDash([5, 5])
      g.stroke()
      g.setLineDash([])
      line(cx, y0, cx, y0 + R + 25, blue + '75', 1, [4, 6])
      line(cx - 60, y0 - 6, cx + 60, y0 - 6, blue, 3)
      const x = cx + R * sin(ang),
        y = y0 + R * cos(ang)
      line(cx, y0, x, y, '#c2e0ef', 2.8)
      disc(cx, y0, 7, blue)
      ball(x, y, 17, gold)
      arrow(x, y, x + cos(ang) * v * 23, y - sin(ang) * v * 23, mint, 2)
      text(fmt((ang * 360) / tau, 1) + '°', cx, y0 - 28, gold, 13)
      for (let i = 0; i < 160; i++) {
        let [q] = sim.at(i / 160),
          [q2] = sim.at((i + 1) / 160)
        line(
          30 + ((w - 60) * i) / 160,
          h - 26 - (q * 13) / am,
          30 + ((w - 60) * (i + 1)) / 160,
          h - 26 - (q2 * 13) / am,
          gold,
          i / 160 <= p ? 2 : 1,
        )
      }
      disc(30 + (w - 60) * p, h - 26 - (ang * 13) / am, 4, '#fff')
      stats([
        ['Period', fmt(sim.T) + ' s'],
        ['Bob speed', fmt(abs(v * s.L)) + ' m/s'],
        ['Frequency', fmt(1 / sim.T, 3) + ' Hz'],
      ])
    } else if (n === 2) {
      const floor = h - 43,
        x0 = 52,
        X = w - x0 - 30,
        Y = floor - 49,
        z = min(X / sim.range, Y / sim.height),
        dist = sim.range * z,
        peak = sim.height * z
      const xy = (u) => {
        let [a, b] = sim.at(sim.time * u)
        return [x0 + z * a, floor - z * b]
      }
      for (let i = 0; i <= 5; i++) {
        let y = floor - (Y * i) / 5,
          x = x0 + (X * i) / 5
        line(48, y, w - 14, y, grid, 1, [4, 5])
        text(fmt((Y * i) / z / 5, 1), 42, y, blue, 10, 'right')
        line(x, floor, x, 35, grid, 1, [4, 5])
        text(fmt((X * i) / z / 5, 1), x, h - 28, blue, 10)
      }
      text('y (m)', 25, 22, blue, 11)
      text('x (m)', cx, h - 11, blue, 11)
      line(x0, 30, x0, floor, blue + '77')
      line(x0, floor, w - 15, floor, mint, 1.6)
      for (let k = 0; k < 160; k++) {
        let [x, y] = xy(k / 160),
          [u, v] = xy((k + 1) / 160)
        if (k / 160 < p || k % 5 < 3)
          line(x, y, u, v, k / 160 < p ? gold : blue + 'ad', k / 160 < p ? 2.75 : 1.5)
        if (k % 10 === 0 && k / 160 <= p) disc(x, y, 2.7, gold)
      }
      let [a, b, vy] = sim.at(t),
        [x, y] = xy(p),
        xp = x0 + ((sim.vx * sim.vy) / G) * z
      line(xp, floor - peak, xp, floor, blue + '58', 1, [3, 5])
      disc(xp, floor - peak, 4, mint)
      text('Peak ' + fmt(sim.height, 1) + ' m', clamp(xp, 90, w - 82), floor - peak - 20, mint, 12)
      line(x0 + dist, floor, x0 + dist, floor - 22, '#edf5ff', 1.6)
      g.fillStyle = mint
      g.fillRect(x0 + dist, floor - 24, 14, 8)
      let l = min(67, m * 0.17) / s.speed
      arrow(x, y, x + sim.vx * l, y, blue, 2.3)
      arrow(x, y, x, y - vy * l, red, 2.3)
      ball(x, y, 9, gold)
      stats([
        ['Range', fmt(sim.range) + ' m'],
        ['Flight', fmt(sim.time) + ' s'],
        ['Now · x, y', fmt(a, 1) + ', ' + fmt(b, 1) + ' m'],
      ])
    } else if (n === 3) {
      let r = m * (0.099 + 0.28 * s.r),
        A = cx - r,
        B = cx + r
      for (let x = 20; x < w; x += 31)
        for (let y = 14; y < h; y += 29) {
          let xx = 0,
            yy = 0
          for (const [z, q] of [
            [A, s.q],
            [B, s.Q],
          ]) {
            let d = hypot(x - z, y - cy) || 1
            xx += (q * (x - z)) / d ** 3
            yy += (q * (y - cy)) / d ** 3
          }
          let scale = hypot(xx, yy)
          if (!scale) continue
          let dx = (xx / scale) * 8,
            dy = (yy / scale) * 8
          arrow(x - dx, y - dy, x + dx, y + dy, scale > 0.00022 ? '#63d9ebaa' : '#7dc5ff55')
        }
      const F = coulomb(s.q, s.Q, s.r)
      for (let [x, q, dir] of [
        [A, s.q, -1],
        [B, s.Q, 1],
      ]) {
        let col = q > 0 ? red : q < 0 ? blue : '#a5acbb'
        disc(x, cy, 20, col)
        glow(x, cy, 38, col, 0.22)
        text(q > 0 ? '+' : q < 0 ? '−' : '0', x, cy, '#081934', 23)
        if (F)
          arrow(
            x,
            cy - 31,
            x + dir * Math.sign(F) * clamp(20 + abs(F) * 4, 15, min(r - 5, 66)),
            cy - 31,
            gold,
            3,
          )
        text(q + ' μC', x, cy + 39, col, 13)
      }
      stats([
        ['Force', fmt(abs(F), 4) + ' N'],
        ['Interaction', F === 0 ? 'None' : F < 0 ? 'Attract' : 'Repel'],
        ['Spacing', fmt(s.r * 100, 1) + ' cm'],
      ])
    } else {
      const R = m * 0.43,
        sign = Math.sign(s.I),
        K = (R * s.dist) / 18
      for (let i = 1; i <= 6; i++) {
        const r = (R * i) / 6
        disc(cx, cy, r, '', sign ? blue + '62' : grid)
        if (!sign) continue
        for (let j = 0; j < i + 3; j++) {
          let a = tau * (j / (i + 3) - sign * p),
            x = cx + r * cos(a),
            y = cy + r * sin(a)
          arrow(x, y, x + sin(a) * 10 * sign, y - cos(a) * 10 * sign, mint, 1.7)
        }
      }
      line(cx, cy, cx + K, cy, gold, 1.5, [4, 4])
      disc(cx + K, cy, 5, gold)
      disc(cx, cy, 15, '#14243a', blue)
      text(s.I > 0 ? '•' : s.I < 0 ? '×' : '0', cx, cy, blue, 22)
      if (sign) arrow(cx + K, cy, cx + K, cy - sign * 42, gold, 2.6)
      text('Probe', cx + K, cy + 60, gold)
      stats([
        ['Field at probe', fmt(abs(magnet(s.I, s.dist))) + ' μT'],
        ['Wire current', s.I > 0 ? 'Outward' : s.I < 0 ? 'Inward' : 'Off'],
        ['Field direction', s.I > 0 ? 'CCW' : s.I < 0 ? 'CW' : 'None'],
      ])
    }
  }
  options()
  life.loop((dt) => player.step(dt), 36)
}
