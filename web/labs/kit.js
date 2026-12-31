import { ico, esc, save } from '../ui.js'
import { fmt, clamp } from './engine'
export { ico, esc, save, fmt, clamp }
export const $ = (s) => document.querySelector(s.startsWith('#') ? s : '#' + s)
export const bind = (id, fn, evt = 'click') => {
  const e = $(id)
  if (e) e['on' + evt] = fn
}
export const button = (action, label, icon = '', style = '') =>
  `<button class="lab-b ${style}" id="${action}">${icon ? ico(icon, 17) : ''}${label}</button>`
export function tabs(names, fn, idx = 0, id = 's-tabs') {
  const el = $(id)
  el.innerHTML = names
    .map(
      (x, i) =>
        `<button data-opt="${i}" class="${i === idx ? 'act' : ''}" aria-pressed="${i === idx}">${esc(x)}</button>`,
    )
    .join('')
  el.onclick = (e) => {
    let b = e.target.closest('[data-opt]')
    if (!b) return
    for (let node of el.children) {
      node.classList.toggle('act', node === b)
      node.setAttribute('aria-pressed', node === b)
    }
    fn(+b.dataset.opt)
  }
}
export function sliders(fields, state, change, where = 's-fields') {
  const node = $(where)
  node.innerHTML = fields
    .map(
      ([k, title, a, b, step, unit = '']) =>
        `<label class="lab-range"><span>${title}<b id="sval-${k}">${state[k]}${unit}</b></span><input type="range" aria-label="${title}" data-key="${k}" step="${step}" min="${a}" max="${b}" value="${state[k]}"></label>`,
    )
    .join('')
  node.oninput = (e) => {
    const k = e.target.dataset.key,
      f = fields.find((x) => x[0] === k)
    if (!f) return
    state[k] = Number(e.target.value)
    $('sval-' + k).textContent = state[k] + (f[5] || '')
    change(k)
  }
}
export function select(id, label, items, value = 0) {
  return `<label class="lab-select">${label}<select id="${id}">${items.map((t, i) => `<option value="${i}" ${i === value ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`
}
export function info(heading, copy) {
  $('s-summary').innerHTML = `<h3>${esc(heading)}</h3><p>${esc(copy)}</p>`
}
export function stats(list) {
  const out = $('s-results')
  const html = list
    .map(([a, b]) => `<div><small>${esc(a)}</small><strong>${esc(b)}</strong></div>`)
    .join('')
  if (out.dataset.key !== html) {
    out.innerHTML = html
    out.dataset.key = html
  }
}
export function lesson(q, a) {
  $('s-prompt').textContent = q
  $('s-answer').textContent = a
  $('s-answer').hidden = true
  $('s-reveal').textContent = 'Reveal explanation'
}
export function caption(s, note = '') {
  $('s-caption').textContent = s
  $('s-hint').textContent = note
}
export function panel(html) {
  $('s-panel').innerHTML = html
}
export function setup() {
  const handles = []
  let stop = false,
    frame = 0,
    tick = 0
  function loop(draw, fps = 60) {
    let prev = 0
    function run(n) {
      if (stop) return
      frame = requestAnimationFrame(run)
      if (document.hidden || n - prev < 1000 / fps - 0.7) return
      const dt = prev ? Math.min(0.12, (n - prev) / 1000) : 0
      prev = n
      tick += dt
      draw(dt, tick)
    }
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(run)
  }
  function exit(fn) {
    handles.push(fn)
  }
  function clean() {
    stop = true
    cancelAnimationFrame(frame)
    handles.reverse().forEach((f) => f())
  }
  return { loop, exit, clean }
}
export function transport(fn, opts = {}) {
  let { seconds = 8, progress = 0, playing = true, loop = true } = opts
  const t = $('s-transport')
  t.hidden = false
  t.innerHTML =
    button('s-toggle', '', 'Play', 'sq') +
    button('s-repeat', '', 'RotateCcw', 'sq') +
    '<input type="range" min="0" max="1000" aria-label="Animation time" id="s-seek" value="0"><span id="s-now"></span>' +
    button('s-speed', '1×', '', 'speed')
  $('s-repeat').title = 'Restart'
  $('s-repeat').setAttribute('aria-label', 'Restart')
  let speed = 1
  function paint() {
    $('s-toggle').innerHTML = ico(playing ? 'Pause' : 'Play', 17)
    $('s-toggle').title = playing ? 'Pause' : 'Play'
    $('s-toggle').setAttribute('aria-label', $('s-toggle').title)
  }
  function update() {
    $('s-seek').value = Math.round(progress * 1000)
    $('s-now').textContent = opts.normal
      ? Math.round(progress * 100) + '%'
      : fmt(progress * seconds, 2) + ' s'
    fn(progress, seconds * progress)
  }
  bind('s-toggle', () => {
    if (progress >= 1) progress = 0
    playing = !playing
    paint()
    update()
  })
  bind('s-repeat', () => {
    progress = 0
    playing = true
    paint()
    update()
  })
  bind('s-speed', () => {
    speed = speed === 2 ? 0.25 : speed * 2
    $('s-speed').textContent = speed + '×'
  })
  bind(
    's-seek',
    (e) => {
      playing = false
      progress = e.target.value / 1000
      paint()
      update()
    },
    'input',
  )
  paint()
  return {
    step(dt) {
      if (playing) {
        progress += (speed * dt) / seconds
        if (progress >= 1) {
          if (loop) progress %= 1
          else {
            progress = 1
            playing = false
            paint()
          }
        }
      }
      update()
    },
    reset(s = seconds, p = 0, go = playing) {
      seconds = s
      progress = p
      playing = go
      paint()
      update()
    },
    get value() {
      return progress
    },
    get active() {
      return playing
    },
  }
}
export const sub = (s) => String(s).replace(/\d/g, (d) => '₀₁₂₃₄₅₆₇₈₉'[d])
export const supernum = (s) => String(s).replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d])
export const rgba = (hex, a) =>
  hex +
  Math.round(255 * a)
    .toString(16)
    .padStart(2, '0')
export function sheet() {
  const c = $('s-canvas'),
    g = c.getContext('2d')
  let w = 0,
    h = 0
  function size() {
    let d = Math.min(2, window.devicePixelRatio || 1)
    w = c.clientWidth || 1
    h = c.clientHeight || 1
    if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) {
      c.width = Math.round(w * d)
      c.height = Math.round(h * d)
    }
    g.setTransform(d, 0, 0, d, 0, 0)
    g.clearRect(0, 0, w, h)
    return [w, h]
  }
  function line(x, y, X, Y, color, width = 1.3, dash = []) {
    g.beginPath()
    g.setLineDash(dash)
    g.moveTo(x, y)
    g.lineTo(X, Y)
    g.lineWidth = width
    g.strokeStyle = color
    g.stroke()
    g.setLineDash([])
  }
  function arrow(x, y, X, Y, c, w = 1.4) {
    let a = Math.atan2(Y - y, X - x),
      r = Math.min(8, Math.hypot(X - x, Y - y) * 0.38)
    line(x, y, X, Y, c, w)
    for (const b of [-0.47, 0.47]) line(X, Y, X - r * Math.cos(a + b), Y - r * Math.sin(a + b), c, w)
  }
  function disc(x, y, r, fill, stroke = '', lw = 1.5) {
    g.beginPath()
    g.arc(x, y, Math.max(r, 0), 0, Math.PI * 2)
    if (fill) {
      g.fillStyle = fill
      g.fill()
    }
    if (stroke) {
      g.lineWidth = lw
      g.strokeStyle = stroke
      g.stroke()
    }
  }
  function glow(x, y, r, color, alpha = 0.4) {
    const z = g.createRadialGradient(x, y, 0, x, y, r)
    z.addColorStop(0, rgba(color, alpha))
    z.addColorStop(1, rgba(color, 0))
    disc(x, y, r, z)
  }
  function ball(x, y, r, color) {
    glow(x, y, r * 2.5, color, 0.24)
    const z = g.createRadialGradient(x - r * 0.37, y - r * 0.39, 0, x, y, r * 1.1)
    z.addColorStop(0, '#ffffff')
    z.addColorStop(0.51, color)
    z.addColorStop(1, '#1e2551')
    disc(x, y, r, z)
  }
  function text(t, x, y, color = '#dae9ff', sz = 12, align = 'center') {
    g.fillStyle = color
    g.font = '600 ' + sz + 'px Space, sans-serif'
    g.textAlign = align
    g.textBaseline = 'middle'
    g.fillText(t, x, y)
  }
  return { c, g, size, line, arrow, disc, glow, ball, text }
}
export const mint = '#5af1c3',
  blue = '#6dc8ff',
  red = '#ff796d',
  gold = '#ffc268',
  purple = '#bf9cff',
  grid = '#a0bbeb27'
