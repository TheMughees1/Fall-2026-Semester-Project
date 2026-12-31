import {
  $,
  bind,
  button,
  tabs,
  sliders,
  panel,
  stats,
  caption,
  lesson,
  info,
  transport,
  sheet,
  fmt,
  ico,
  blue,
  mint,
  red,
  gold,
  purple,
  grid,
} from './kit'
import { circuit, ledV, min, max, tau, clamp } from './engine'
const palette = { R: 'Resistor', L: 'LED', C: 'Capacitor', W: 'Wire', gap: 'Break' }
const parts = ['R', 'L', 'C', 'W', 'gap']
const make = (type, value) => ({
  type,
  value: value ?? ({ R: 330, L: 'Red', C: 1000 }[type] || 0),
  reverse: false,
})
const makeRows = (a) => a.map((row) => row.map((x) => (Array.isArray(x) ? make(...x) : make(x))))
export function circuits(life) {
  let presets = [
    [['R', 'L', 'W', 'W']],
    [
      [['R', 470], 'L', 'W', 'W'],
      [['R', 680], ['L', 'Blue'], 'W', 'W'],
    ],
    [[['R', 1000], ['C', 2200], 'W', 'W']],
    [['gap', 'gap', 'gap', 'gap']],
  ]
  let current = 0,
    rows = makeRows(presets[0]),
    tool = 'R',
    which = [0, 0],
    s = { V: 5 },
    power = true,
    clock,
    areas = [],
    switchBox
  const { c, g, size, line, disc, text, glow } = sheet()
  function choose(i) {
    rows = makeRows(presets[i])
    current = i
    which = [0, 0]
    power = true
    s.V = 5
    tool = i === 3 ? 'gap' : 'R'
    render()
  }
  function selectSlot(i, j) {
    which = [i, j]
    tool = rows[i][j].type
    controls()
  }
  function edit(k) {
    let [i, j] = which
    if (k === 'C' && rows[i].some((x, index) => x.type === 'C' && index !== j)) {
      $('s-circuit-err').textContent =
        'This branch already has a capacitor. Use the second path for another one.'
      return
    }
    rows[i][j] = make(k)
    controls()
    restart()
  }
  function restart() {
    c.dataset.parts =
      (power ? 'Closed' : 'Open') +
      ' · ' +
      rows
        .map((row) =>
          row
            .map((x) => palette[x.type] + (x.value ? ' ' + x.value : '') + (x.reverse ? ' reversed' : ''))
            .join(' → '),
        )
        .join(' / ')
    let T = max(0, ...circuit(rows, s.V, power, 0).map((r) => r.tau))
    clock.reset(T ? max(1.5, T * 6) : 5, 0, true)
  }
  function controls() {
    const [i, j] = which,
      el = rows[i][j]
    $('s-part').innerHTML = `<div class="lab-divider">Branch ${i + 1} · Slot ${j + 1}</div>
   <div class="lab-palette">${parts.map((k) => `<button draggable="true" class="${k === el.type ? 'act' : ''}" data-part="${k}">${palette[k]}</button>`).join('')}</div><div id="s-local"></div>
   <p class="lab-error" id="s-circuit-err" role="alert"></p>`
    $('s-part')
      .querySelectorAll('button')
      .forEach((b) => {
        b.onclick = () => edit(b.dataset.part)
        b.ondragstart = (e) => e.dataTransfer.setData('text/plain', b.dataset.part)
      })
    if (el.type === 'R') sliders([['value', 'Resistance', 10, 3000, 10, ' Ω']], el, restart, 's-local')
    if (el.type === 'C') sliders([['value', 'Capacitance', 100, 5000, 100, ' μF']], el, restart, 's-local')
    if (el.type === 'L') {
      $('s-local').innerHTML =
        '<div class="s-tabs" id="led"></div>' +
        button('s-reverse', el.reverse ? 'Reverse bias · flip' : 'Forward bias · flip', 'ArrowUpDown')
      tabs(
        Object.keys(ledV),
        (i) => {
          el.value = Object.keys(ledV)[i]
          restart()
        },
        Object.keys(ledV).indexOf(el.value),
        'led',
      )
      bind('s-reverse', () => {
        el.reverse = !el.reverse
        controls()
        restart()
      })
    }
  }
  function toggle() {
    power = !power
    $('s-switch').textContent = power ? 'Open switch' : 'Close switch'
    restart()
  }
  function render() {
    tabs(['LED', 'Parallel', 'RC charge', 'Build'], choose, current)
    panel(`<div id="s-fields"></div><div class="lab-inline">${button('s-switch', power ? 'Open switch' : 'Close switch', '', 'primary') + button('s-branch', rows.length === 2 ? 'Remove path' : '+ Parallel path')}</div><div id="s-part"></div>
    <p class="lab-note">Select any numbered slot, then choose a part. Each row needs a continuous path and a resistor. Drag parts on desktop.</p>`)
    sliders([['V', 'Battery', 1, 12, 0.5, ' V']], s, restart)
    bind('s-switch', toggle)
    bind('s-branch', () => {
      if (rows.length === 2) rows.pop()
      else rows.push(['R', 'L', 'W', 'W'].map((k) => make(k)))
      which = [0, 0]
      render()
    })
    controls()
    info(
      'DC bench · I = V / R',
      'Each path is a series chain. Paths share the battery voltage. LEDs use a fixed forward drop. One ideal capacitor per path starts empty after every change. Opening the switch resets the model.',
    )
    lesson(
      'In RC charge, double the resistance. What changes?',
      'The initial current halves. The time constant RC doubles, so reaching 63% of the final voltage takes twice as long.',
    )
    caption('Circuit board', 'Select a slot to edit · moving dots show conventional current')
    restart()
  }
  const hit = (e) => {
    const r = c.getBoundingClientRect(),
      x = e.clientX - r.left,
      y = e.clientY - r.top
    return areas.find((a) => Math.abs(x - a.x) < a.r && Math.abs(y - a.y) < 43)
  }
  c.style.cursor = 'pointer'
  c.onclick = (e) => {
    const a = hit(e)
    if (a) selectSlot(a.i, a.j)
    else if (
      switchBox &&
      Math.abs(e.clientX - c.getBoundingClientRect().left - switchBox[0]) < 31 &&
      Math.abs(e.clientY - c.getBoundingClientRect().top - switchBox[1]) < 25
    )
      toggle()
  }
  c.ondragover = (e) => {
    e.preventDefault()
  }
  c.ondrop = (e) => {
    e.preventDefault()
    const a = hit(e),
      k = e.dataTransfer.getData('text/plain')
    if (a && parts.includes(k)) {
      which = [a.i, a.j]
      edit(k)
    }
  }
  function draw(p, t) {
    let [w, h] = size(),
      items = circuit(rows, s.V, power, t),
      L = w < 450 ? 34 : 58,
      R = w - 22,
      Y = 44,
      D = (R - L) / 4,
      r = min(D * 0.43, 45),
      B = h - 46
    const short = items.some((x) => x.unsafe),
      flow = power && !short,
      wire = flow ? '#78e4ce' : '#8292ad'
    let hasC = items.some((r) => r.C)
    areas = []
    let ys = rows.length === 2 ? [h * 0.34, h * 0.63] : [h * 0.47],
      source = (Y + ys.at(-1)) / 2
    let sx = (L + R) / 2
    line(L, Y, sx - 19, Y, wire, 3)
    line(sx + 19, Y, R, Y, wire, 3)
    switchBox = [sx, Y]
    disc(sx - 19, Y, 4, wire)
    disc(sx + 19, Y, 4, wire)
    line(sx - 19, Y, sx + 19, Y - (power ? 0 : 17), power ? mint : red, 4)
    text(power ? 'CLOSED' : 'OPEN', sx, Y - 24, power ? mint : red, 10)
    line(L, Y, L, source - 5, wire, 3)
    line(L, source + 5, L, ys.at(-1), wire, 3)
    line(R, Y, R, ys.at(-1), wire, 3)
    line(L - 15, source + 5, L + 15, source + 5, gold, 4)
    line(L - 9, source - 5, L + 9, source - 5, gold, 3)
    text('+', L - 15, source + 16, gold)
    text('−', L - 15, source - 14, gold)
    text(s.V + ' V', L + 23, source, gold, 11, 'left')
    for (let i = 0; i < rows.length; i++) {
      let y = ys[i],
        res = items[i]
      line(L, y, R, y, wire, 2.8)
      if (flow && res.current > 0.00001) {
        for (let k = 0; k < 18; k++) {
          let x = L + ((p * 5 + k / 18) % 1) * (R - L)
          disc(x, y, 2.7, '#fff')
        }
      }
      for (let j = 0; j < 4; j++) {
        let part = rows[i][j],
          k = part.type,
          x = L + (j + 0.5) * D
        areas.push({ x, y, i, j, r: D / 2 })
        const chosen = i === which[0] && j === which[1],
          color = chosen ? gold : '#abc6ef'
        g.beginPath()
        g.roundRect(x - r, y - 34, 2 * r, 68, 10)
        g.fillStyle = chosen ? '#263144' : '#11243d'
        g.fill()
        g.lineWidth = chosen ? 2 : 1
        g.strokeStyle = chosen ? gold : '#415575'
        g.stroke()
        text(i + 1 + '.' + (j + 1), x, y - 22, color, 10)
        let z = min(16, r - 8)
        line(x - r, y, x - z, y, wire, 2)
        line(x + z, y, x + r, y, wire, 2)
        if (k === 'R') {
          for (let a = 0; a < 8; a++)
            line(
              x - z + (z * a) / 4,
              y + (a === 0 ? 0 : a % 2 ? -7 : 7),
              x - z + (z * (a + 1)) / 4,
              y + (a === 7 ? 0 : a % 2 ? 7 : -7),
              gold,
              1.7,
            )
        } else if (k === 'L') {
          const col = { Red: red, Green: mint, Blue: blue, Amber: gold }[part.value],
            u = part.reverse ? -1 : 1
          let on = flow && res.current > 1e-6
          if (on) glow(x, y, r * 1.58, col, clamp(res.current * 60, 0.06, 1))
          line(x - z, y, x + z, y, wire, 2)
          g.beginPath()
          g.moveTo(x + 8 * u, y)
          g.lineTo(x - 8 * u, y - 8)
          g.lineTo(x - 8 * u, y + 8)
          g.closePath()
          g.fillStyle = on ? col : '#788392'
          g.fill()
          line(x + 8 * u, y - 9, x + 8 * u, y + 9, col, 2)
        } else if (k === 'C') {
          for (let m of [-1, 1]) {
            line(x + m * z, y, x + 4 * m, y, wire, 2)
            line(x + 4 * m, y - 10, x + 4 * m, y + 10, blue, 3)
          }
        } else if (k === 'gap') {
          disc(x - z, y, 3, red)
          disc(x + z, y, 3, red)
        } else line(x - z, y, x + z, y, wire, 2)
        text(
          k === 'R'
            ? part.value + ' Ω'
            : k === 'C'
              ? part.value + ' μF'
              : k === 'L'
                ? part.value
                : k === 'gap'
                  ? 'Open'
                  : 'Wire',
          x,
          y + 21,
          color,
          w < 435 ? 10 : 11,
        )
      }
      const label = short
        ? 'Short · supply paused'
        : res.state +
          '   ·   ' +
          fmt(1000 * res.current, 2) +
          ' mA' +
          (res.C ? '   ·   ' + fmt(res.voltage, 2) + ' V' : '')
      text(label, sx, y + 52, short || res.state.includes('over') ? red : mint, w < 430 ? 11 : 13)
    }
    const q = items.find((x) => x.C)
    if (q && !short && q.tau > 0 && rows.length === 1) {
      let width = R - L,
        height = min(60, B - ys[0] - 70)
      for (let j = 0; j <= 6; j++) line(L + (j / 6) * width, B, L + (j / 6) * width, B - height, grid)
      line(L, B, R, B, blue)
      for (let j = 0; j < 90; j++) {
        const y = (i) => B - height * (1 - Math.exp((-6 * i) / 90))
        line(
          L + (width * j) / 90,
          y(j),
          L + (width * (j + 1)) / 90,
          y(j + 1),
          j / 90 < p ? mint : '#8292ad',
          2,
        )
      }
      disc(L + width * p, B - height * (1 - Math.exp(-6 * p)), 4.5, gold)
      text('V꜀   /   0 – 6τ   ·   ideal charging curve', sx, B + 22, blue, 11)
    }
    const total = items.reduce((a, b) => a + b.current, 0)
    stats([
      ['Battery', s.V + ' V'],
      ['Total current', short ? 'Paused' : fmt(total * 1000, 3) + ' mA'],
      q
        ? ['RC time', fmt(q.tau, 3) + ' s']
        : ['Source power', short ? '—' : fmt(total * s.V * 1000) + ' mW'],
    ])
  }
  clock = transport(draw, { loop: false })
  render()
  life.loop((dt, time) => {
    if (power && rows.some((row) => row.some((k) => k.type === 'C'))) clock.step(dt)
    else {
      if (clock.value >= 1) clock.reset(5, 0, true)
      clock.step(dt)
    }
  }, 28)
}
