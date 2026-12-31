import {
  $,
  tabs,
  panel,
  bind,
  button,
  select,
  info,
  stats,
  caption,
  lesson,
  esc,
  supernum,
  blue,
  gold,
  mint,
  purple,
  red,
} from './kit'
import elements from './elements.json'
import { stage, empty, sphere, ring, group, V, mesh, T, material } from './stage'
import { tau, sin, cos, sqrt, clamp } from './engine'
const colors = {
  Nonmetal: mint,
  'Alkali metal': '#ff8f83',
  'Alkaline earth metal': gold,
  'Transition metal': '#70c9ff',
  Lanthanide: '#ce9bff',
  Actinide: '#ee9fd0',
  'Post-transition metal': '#72dbdf',
  Metalloid: '#bfed77',
  Halogen: '#ffe384',
  'Noble gas': '#aab5ff',
}
export function placement(n) {
  const index = [2, 10, 18, 36, 54, 86, 118].findIndex((x) => n <= x)
  const col = n - [0, 2, 10, 18, 36, 54, 86][index]
  if (n >= 57 && n <= 71) return [n - 54, 8]
  if (n >= 89 && n <= 103) return [n - 86, 9]
  let x = col
  if (index === 0 && col === 2) x = 18
  if ((index === 1 || index === 2) && col > 2) x += 10
  if (index >= 5 && col >= 18) x -= 14
  return [x, index + 1]
}
export function periodic(life) {
  const st = stage(life),
    m = st.model
  let mode = 0,
    el = elements[7],
    family = 'All types',
    filter = '',
    spin = 0,
    nodes = [],
    playing = true,
    table = []
  const types = ['All types', ...Object.keys(colors)]
  const tileHtml = elements
    .map(([z, s, name, , , , type]) => {
      let [x, y] = placement(z)
      return `<button aria-label="${z} ${name}" title="${z} · ${name}" style="grid-column:${x};grid-row:${y};--kind:${colors[type]}" data-atom="${z}"><small>${z}</small>${s}</button>`
    })
    .join('')
  $('s-extra').innerHTML =
    `<div class="s-table-top"><h3>Periodic table <span>118 elements</span></h3><div><input id="atom-search" placeholder="Symbol, name or number" type="search" aria-label="Search elements">${select('atom-type', '', types)}</div></div>
 <div class="period-wrap"><div id="period-grid">${tileHtml}<i style="grid-area:6/3">57–71</i><i style="grid-area:7/3">89–103</i><i style="grid-area:8/1/9/3">Ln</i><i style="grid-area:9/1/10/3">An</i></div></div>
 <div class="lab-keys">${Object.entries(colors)
   .map(([k, c]) => `<span><i style="background:${c}"></i>${k}</span>`)
   .join('')}</div>`
  function matches(e) {
    return (
      (family === 'All types' || e[6] === family) &&
      (!filter ||
        e[1].toLowerCase() === filter ||
        e[2].toLowerCase().includes(filter) ||
        String(e[0]) === filter)
    )
  }
  function highlight() {
    const tiles = $('period-grid').querySelectorAll('button')
    tiles.forEach((b, i) => {
      b.classList.toggle('faint', !matches(elements[i]))
      b.classList.toggle('picked', elements[i] === el)
    })
    for (let [o, e] of table) {
      o.material.opacity = matches(e) ? 1 : 0.155
      if (o.material.emissive) o.material.emissive.set(e === el ? '#f27722' : '#000')
      else o.material.color.set(e === el ? '#ffdf9e' : '#ffffff')
    }
    st.redraw()
  }
  function filterChange() {
    filter = $('atom-search').value.trim().toLowerCase()
    family = types[+$('atom-type').value]
    const e =
      elements.find(
        (e) =>
          matches(e) &&
          (e[1].toLowerCase() === filter || e[2].toLowerCase() === filter || String(e[0]) === filter),
      ) || elements.find(matches)
    if (e) choose(e[0])
    else highlight()
    $('atom-search').setAttribute('aria-invalid', !e)
  }
  bind('atom-search', filterChange, 'input')
  bind('atom-type', filterChange, 'change')
  $('period-grid').onclick = (e) => {
    let b = e.target.closest('[data-atom]')
    if (b) choose(+b.dataset.atom)
  }
  function data() {
    const [n, s, name, mass, conf, ls, type, standard, en, ie, mp, bp, ox, year] = el
    panel(`<div class="atom-name" style="--kind:${colors[type]}"><b>${s}</b><div><h3>${name}</h3><p>${type} · Z = ${n}</p></div></div>
    <div class="lab-inline">${button('s-prev-atom', 'Previous', 'ChevronLeft') + button('s-next-atom', 'Next', 'ChevronRight')}</div>
    <div class="lab-divider">Electron configuration</div><div class="s-config">${esc(conf.replace(/([spdf])(\d+)/g, (_, a, b) => a + supernum(b)))}</div>
    <p class="lab-note">Shells &nbsp; ${ls.join(' · ')}</p>
    <div class="s-props">${[
      ['Mass (u)', mass],
      ['State', standard],
      ['Electronegativity', en],
      ['1st ionization (eV)', ie],
      ['Melting (K)', mp],
      ['Boiling (K)', bp],
      ['Oxidation states', ox],
      ['Discovery', year],
    ]
      .map(([l, b]) => `<div><span>${l}</span><b>${esc(b || '—')}</b></div>`)
      .join('')}</div>
    ${button('s-atom-switch', mode ? 'Inspect atom' : playing ? 'Pause electrons' : 'Move electrons', mode ? 'Atom' : playing ? 'Pause' : 'Play')}`)
    bind('s-prev-atom', () => choose(n === 1 ? 118 : n - 1))
    bind('s-next-atom', () => choose(n === 118 ? 1 : n + 1))
    bind('s-atom-switch', () => {
      if (mode) show(0)
      else {
        playing = !playing
        data()
      }
    })
    stats([
      ['Protons', n],
      ['Electrons', n],
      ['Outer shell', ls.at(-1)],
    ])
    info(
      mode ? 'Element height' : 'Neutral atom',
      mode
        ? 'Height encodes the square root of the listed atomic mass. Tap a column to read its properties, then inspect its atom.'
        : 'A shell diagram, not a trajectory prediction. Electron counts follow the displayed PubChem configuration. Nucleus size and particles are illustrative.',
    )
    caption(
      mode ? '3D table · ' + name : name + '  /  ' + s,
      mode ? 'Tap a column · drag to orbit' : 'Choose an element in the table below',
    )
    lesson(
      'Compare neon and sodium. What changes at the start of a new period?',
      'Neon ends with a full second shell. Sodium has an extra electron in a new third shell.',
    )
  }
  function atom() {
    empty(m)
    nodes = []
    table = []
    const [z, , , , , shells] = el
    let N = Math.min(92, Math.round(+el[3])),
      r0 = 0.4 + 0.13 * Math.cbrt(N)
    for (let i = 0; i < N; i++) {
      let a = i * 2.39996,
        d = (i + 0.5) / N,
        v = 1 - 2 * d,
        h = sqrt(1 - v * v)
      sphere(
        m,
        V(sin(a) * h, v, cos(a) * h).multiplyScalar(r0 * 0.69),
        r0 * (0.19 + 1.12 / sqrt(N + 1)),
        i % 2 === 0 ? red : '#719aff',
        null,
        11,
      )
    }
    for (let j = 0; j < shells.length; j++) {
      let r = r0 + 0.77 + j * 0.61,
        g = group(m),
        color = [mint, blue, gold, purple, red, '#eaffae', '#70e0ed'][j]
      ring(g, V(), r, 0.013, material(color, 0.69)).scale.set(1, 1, 1)
      g.rotation.set((j % 2 ? 1 : -1) * (0.37 + 0.08 * j), 0.1 + j * 0.13, j)
      for (let i = 0; i < shells[j]; i++) {
        let o = sphere(g, V(), 0.096, color, null, 11)
        o.material.emissive.set(color).multiplyScalar(0.31)
        nodes.push([o, (i * tau) / shells[j] + j, r, j])
      }
    }
    st.reset(0.2, 0.15, 2 * (r0 + 0.78 + shells.length * 0.61))
  }
  function graph() {
    empty(m)
    nodes = []
    table = []
    for (let e of elements) {
      let [n, s, , mass, , , type] = e,
        [x, y] = placement(n),
        ht = 0.21 + sqrt(+mass) * 0.16
      const b = mesh(
        m,
        new T.BoxGeometry(0.86, ht, 0.86),
        material(colors[type]),
        V(x - 9.5, ht / 2 - 1, y - 4.6),
        n,
      )
      b.material.transparent = true
      table.push([b, e])
      if (!st.lite) {
        const ca = document.createElement('canvas')
        ca.width = ca.height = 96
        const g = ca.getContext('2d')
        g.fillStyle = colors[type]
        g.fillRect(0, 0, 96, 96)
        g.fillStyle = '#102038'
        g.font = 'bold 46px Arial'
        g.textAlign = 'center'
        g.fillText(s, 48, 65)
        let tex = new T.CanvasTexture(ca)
        tex.colorSpace = T.SRGBColorSpace
        let top = mesh(
          m,
          new T.PlaneGeometry(0.854, 0.854),
          new T.MeshBasicMaterial({ map: tex }),
          V(x - 9.5, ht - 1 + 0.004, y - 4.6),
          n,
        )
        top.rotation.x = -Math.PI / 2
        table.push([top, e])
        top.material.transparent = true
      }
    }
    st.reset(0.19, 1.03, $('s-canvas').clientWidth < 540 ? 19.9 : 17.4)
  }
  function choose(z) {
    el = elements[z - 1]
    if (!mode) atom()
    data()
    highlight()
  }
  function show(i) {
    mode = i
    tabs(['Atomic model', '3D table'], show, i)
    if (mode) graph()
    choose(el[0])
  }
  st.pick((id) => {
    if (mode) choose(id)
  })
  st.animate((dt) => {
    if (mode) return false
    if (playing) spin += dt * 0.79
    for (let [o, start, r, j] of nodes) {
      let a = start + spin / (1 + j * 0.32)
      o.position.set(cos(a) * r, sin(a) * r, 0)
    }
    return playing
  })
  show(0)
}
