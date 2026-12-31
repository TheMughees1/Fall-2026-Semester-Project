// Numerical models use SI units. No expression is passed to eval or the Function constructor.
export const { PI, sin, cos, abs, sqrt, exp, round, min, max, hypot } = Math
export const tau = 2 * PI,
  clamp = (x, l, h) => min(h, max(l, x))
export const fmt = (n, p = 2) =>
  !Number.isFinite(n)
    ? '—'
    : Math.abs(n) > 99999 || (Math.abs(n) > 0 && Math.abs(n) < 0.0001)
      ? n.toExponential(2)
      : String(+n.toFixed(p))
export function flight(g, v, a, h = 0) {
  let vy = v * sin((PI * a) / 180),
    vx = v * cos((PI * a) / 180)
  const time = (vy + sqrt(vy ** 2 + 2 * g * h)) / g
  return {
    time,
    range: vx * time,
    height: h + vy ** 2 / (2 * g),
    vx,
    vy,
    at: (t) => [vx * t, max(0, h + vy * t - 0.5 * g * t * t), vy - g * t],
  }
}
export function pendulum(g, L, a) {
  // Integrate angular velocity and angle for one full cycle using RK4.
  const amp = (a * PI) / 180
  let u = 1,
    b = cos(amp / 2)
  for (let i = 0; i < 6; i++) [u, b] = [(u + b) / 2, sqrt(u * b)]
  const T = (tau * sqrt(L / g)) / u,
    dt = T / 720,
    f = (x) => (-g * sin(x)) / L
  let q = amp,
    v = 0,
    path = []
  for (let j = 0; j <= 720; j++) {
    path.push([q, v])
    const k1 = f(q),
      v2 = v + (k1 * dt) / 2,
      k2 = f(q + (v * dt) / 2),
      v3 = v + (k2 * dt) / 2,
      k3 = f(q + (v2 * dt) / 2),
      v4 = v + k3 * dt,
      k4 = f(q + v3 * dt)
    q += (dt * (v + 2 * v2 + 2 * v3 + v4)) / 6
    v += (dt * (k1 + 2 * k2 + 2 * k3 + k4)) / 6
  }
  return { T, at: (x) => path[round(720 * clamp(x, 0, 1))] }
}
export const coulomb = (u, v, r) => (0.0089875517923 * u * v) / (r * r)
export const magnet = (amps, cm) => (20 * amps) / cm // microtesla
export function compileExpression(input) {
  // Recursive descent over a small, closed grammar. A pair carries value and first derivative.
  const str = input
    .toLowerCase()
    .replaceAll('π', 'pi')
    .replaceAll('−', '-')
    .replaceAll('×', '*')
    .replaceAll('**', '^')
    .replace(/\s/g, '')
  if (!str || str.length > 120) throw Error('Enter a function of up to 120 characters.')
  const a = str.match(/(?:\d+\.?\d*|\.\d+)|(?:sin|cos|tan|sqrt|exp|abs|ln|log|pi|x|y|e)|[()+*^/\-]/g) || []
  if (a.join('') !== str || a.length > 90)
    throw Error('Use x, y, numbers, pi, e and the listed operations.')
  let k = 0
  const match = (s) => (a[k] === s ? (k++, true) : false)
  function expr() {
    let u = term()
    while (['+', '-'].includes(a[k])) {
      const op = a[k++],
        l = u,
        r = term()
      u = (x, y) => {
        const [m, n] = l(x, y),
          [b, c] = r(x, y)
        return op === '+' ? [m + b, n + c] : [m - b, n - c]
      }
    }
    return u
  }
  function term() {
    let u = unary()
    while (k < a.length && !['+', '-', ')', '^'].includes(a[k])) {
      const div = match('/')
      if (!div) match('*')
      const l = u,
        r = unary()
      u = (x, y) => {
        const [m, n] = l(x, y),
          [b, c] = r(x, y)
        return div ? [m / b, (n * b - m * c) / (b * b)] : [m * b, n * b + m * c]
      }
    }
    return u
  }
  function unary() {
    if (match('-')) {
      const f = unary()
      return (x, y) => {
        let [m, n] = f(x, y)
        return [-m, -n]
      }
    }
    if (match('+')) return unary()
    const l = primary()
    if (!match('^')) return l
    const r = unary()
    return (x, y) => {
      const [m, n] = l(x, y),
        [b, c] = r(x, y),
        p = m ** b
      return [p, c === 0 ? (b === 0 ? 0 : b * n * m ** (b - 1)) : p * (c * Math.log(m) + (b * n) / m)]
    }
  }
  function primary() {
    const t = a[k++]
    if (t === 'x') return (x) => [x, 1]
    if (t === 'y') return (x, y) => [y, 0]
    if (t === 'pi' || t === 'e' || Number.isFinite(+t))
      return () => [t === 'pi' ? PI : t === 'e' ? Math.E : +t, 0]
    if (t !== '(' && !match('(')) throw Error('Check the operators. Use parentheses, e.g. sin(x).')
    const f = expr()
    if (!match(')')) throw Error('Close the parentheses.')
    if (t === '(') return f
    const fn = {
      sin: (q) => [sin(q), cos(q)],
      cos: (q) => [cos(q), -sin(q)],
      tan: (q) => [Math.tan(q), 1 / cos(q) ** 2],
      ln: (q) => [Math.log(q), 1 / q],
      log: (q) => [Math.log10(q), 1 / (q * Math.LN10)],
      sqrt: (q) => [sqrt(q), 0.5 / sqrt(q)],
      exp: (q) => [exp(q), exp(q)],
      abs: (q) => [abs(q), q ? Math.sign(q) : NaN],
    }[t]
    if (!fn) throw Error('Invalid expression.')
    return (x, y) => {
      const [m, n] = f(x, y),
        [r, d] = fn(m)
      return [r, Number.isFinite(r) ? n * d : NaN]
    }
  }
  const parsed = expr()
  if (k !== a.length) throw Error('Check parentheses and operators.')
  return (x, y = 0) => parsed(x, y)
}
export function area(f, a, b, N = 800) {
  let sum = 0,
    step = (b - a) / N
  for (let i = 0; i <= N; i++) {
    const y = f(a + step * i)[0]
    if (!Number.isFinite(y) || abs(y) > 1e7) return NaN
    sum += y * (i === 0 || i === N ? 1 : i % 2 ? 4 : 2)
  }
  return (sum * step) / 3
}
export const dot = (u, v) => u.reduce((s, x, i) => s + x * v[i], 0)
export const cross = (u, v) => [
  u[1] * v[2] - u[2] * v[1],
  u[2] * v[0] - u[0] * v[2],
  u[0] * v[1] - u[1] * v[0],
]
export const vectorSum = (u, v) => u.map((x, i) => x + v[i])
export const ledV = { Red: 1.9, Amber: 2.1, Green: 2.35, Blue: 3.1 }
export function circuit(rows, V, on, t) {
  // Ideal parallel rails. Each path is a series of parts with at most one capacitor.
  return rows.map((row) => {
    let R = 0,
      C = 0,
      drop = 0,
      reverse = false,
      gap = false
    for (let x of row) {
      if (x.type === 'R') R += x.value
      if (x.type === 'C') C = x.value * 1e-6
      if (x.type === 'L') {
        drop += ledV[x.value]
        reverse ||= x.reverse
      }
      if (x.type === 'gap') gap = true
    }
    const tau = R * C,
      open = !on || gap,
      unsafe = !open && !reverse && V > drop && !R
    const enabled = !open && !reverse && !unsafe && R > 0 && V > drop
    const E = enabled ? V - drop : 0
    const k = tau ? exp(-t / tau) : 1
    const current = enabled ? (E / R) * k : 0
    const voltage = E * (1 - k)
    let state = open
      ? 'Open'
      : reverse
        ? 'LED reversed'
        : unsafe
          ? 'Add a resistor'
          : V <= drop
            ? 'Below LED threshold'
            : drop && current > 0.0200001
              ? 'LED over 20 mA'
              : C
                ? t > 5 * tau
                  ? 'Charged'
                  : 'Charging'
                : 'Conducting'
    return { R, C, drop, current, voltage, state, unsafe, tau, power: R * current ** 2 }
  })
}
