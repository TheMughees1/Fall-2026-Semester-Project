import { stage, T, V, group, empty, sphere, rod } from './stage'
import {
  $,
  bind,
  button,
  info,
  stats,
  caption,
  lesson,
  sub,
  fmt,
  tabs,
  panel,
  select,
  blue,
  red,
  mint,
  gold,
  purple,
} from './kit'
import { tau, sin, cos, sqrt, clamp, dot } from './engine'
import elements from './elements.json'
const props = {
  H: [1, '#f5faff', 0.28],
  C: [4, '#61799d', 0.49],
  O: [2, '#ff5c55', 0.438],
  N: [3, '#4b9cff', 0.47],
  F: [1, '#aff56a', 0.389],
  Cl: [1, '#42dc9f', 0.55],
  S: [2, '#ffce46', 0.56],
  Br: [1, '#bd634c', 0.61],
}
const examples = [
  [
    'Water',
    ['O', 'H', 'H'],
    [
      [0, 1, 1],
      [0, 2, 1],
    ],
    'Bent · 104.5°',
  ],
  [
    'Methane',
    ['C', 'H', 'H', 'H', 'H'],
    [
      [0, 1, 1],
      [0, 2, 1],
      [0, 3, 1],
      [0, 4, 1],
    ],
    'Tetrahedral · 109.5°',
  ],
  [
    'Carbon dioxide',
    ['C', 'O', 'O'],
    [
      [0, 1, 2],
      [0, 2, 2],
    ],
    'Linear · 180°',
  ],
  [
    'Ammonia',
    ['N', 'H', 'H', 'H'],
    [
      [0, 1, 1],
      [0, 2, 1],
      [0, 3, 1],
    ],
    'Trigonal pyramidal · 107°',
  ],
  [
    'Ethene',
    ['C', 'C', 'H', 'H', 'H', 'H'],
    [
      [0, 1, 2],
      [0, 2, 1],
      [0, 3, 1],
      [1, 4, 1],
      [1, 5, 1],
    ],
    'Planar · double bond',
  ],
  [
    'Ethanol',
    ['C', 'C', 'O', 'H', 'H', 'H', 'H', 'H', 'H'],
    [
      [0, 1, 1],
      [1, 2, 1],
      [0, 3, 1],
      [0, 4, 1],
      [0, 5, 1],
      [1, 6, 1],
      [1, 7, 1],
      [2, 8, 1],
    ],
    'Two carbon centres',
  ],
  ['Dinitrogen', ['N', 'N'], [[0, 1, 3]], 'Linear · triple bond'],
  ['Start empty', [], [], ''],
]
const copies = (a) => JSON.parse(JSON.stringify(a))
export function modelInfo(atoms, bonds) {
  const tally = {},
    room = atoms.map((x) => props[x][0])
  for (let a of atoms) tally[a] = (tally[a] || 0) + 1
  for (const [a, b, o] of bonds) {
    room[a] -= o
    room[b] -= o
  }
  const order = tally.C
    ? [
        'C',
        'H',
        ...Object.keys(tally)
          .filter((x) => !['C', 'H'].includes(x))
          .sort(),
      ]
    : Object.keys(tally).sort()
  let formula = order
    .filter((k) => tally[k])
    .map((x) => x + (tally[x] > 1 ? tally[x] : ''))
    .join('')
  if (formula === 'H3N') formula = 'NH3'
  if (formula === 'ClH') formula = 'HCl'
  let mass = atoms.reduce((r, a) => r + +elements.find((e) => e[1] === a)[3], 0)
  return { room, formula, mass }
}
function geometry(atoms, bonds) {
  let points = atoms.map(() => V()),
    adj = atoms.map(() => [])
  bonds.forEach(([u, v, n]) => {
    adj[u].push([v, n])
    adj[v].push([u, n])
  })
  const root = adj.reduce((k, a, i) => (adj[k].length < a.length ? i : k), 0)
  if (!points.length) return points
  function grow(i, from) {
    const kids = adj[i].filter(([v]) => v !== from)
    let n = adj[i].length,
      theta = atoms[i] === 'O' ? 104.5 : atoms[i] === 'N' ? 107 : 109.4712
    if (adj[i].some((x) => x[1] === 3) || adj[i].filter((x) => x[1] === 2).length === 2) theta = 180
    else if (adj[i].some((x) => x[1] === 2)) theta = 120
    const a = (theta * tau) / 360
    const dirs = []
    if (from === -1) {
      if (n === 2) dirs.push(V(-sin(a / 2), -cos(a / 2), 0), V(sin(a / 2), -cos(a / 2), 0))
      else if (n === 3 && atoms[i] === 'N') {
        const z = sqrt((1 + 2 * cos(a)) / 3)
        for (let j = 0; j < 3; j++)
          dirs.push(V(sin((tau * j) / 3) * sqrt(1 - z * z), -z, cos((tau * j) / 3) * sqrt(1 - z * z)))
      } else if (n === 3) {
        for (let j = 0; j < 3; j++) dirs.push(V(cos((tau * j) / 3), sin((tau * j) / 3), 0))
      } else if (n === 4)
        dirs.push(...[V(1, 1, 1), V(1, -1, -1), V(-1, 1, -1), V(-1, -1, 1)].map((v) => v.normalize()))
      else dirs.push(V(1, 0, 0))
    } else {
      const old = points[from].clone().sub(points[i]).normalize(),
        e = V(0, 0, 1)
      if (Math.abs(old.z) > 0.91) e.set(0, 1, 0)
      const x = e.cross(old).normalize(),
        z = old.clone().cross(x).normalize()
      for (let j = 0; j < kids.length; j++) {
        const t = (j * tau) / kids.length + (i % 2 && kids.length > 2 ? 0.64 : 0)
        dirs.push(
          old
            .clone()
            .multiplyScalar(cos(a))
            .addScaledVector(x, sin(a) * cos(t))
            .addScaledVector(z, sin(a) * sin(t)),
        )
      }
    }
    kids.forEach(([j, b], k) => {
      points[j]
        .copy(points[i])
        .addScaledVector(
          dirs[k],
          (1.02 + props[atoms[j]][2] * 0.36 + props[atoms[i]][2] * 0.36) * (1 - (b - 1) * 0.08),
        )
      grow(j, i)
    })
  }
  grow(root, -1)
  const mid = new T.Box3().setFromPoints(points).getCenter(V())
  return points.map((x) => x.sub(mid))
}
export function molecules(life) {
  const st = stage(life, 5),
    m = st.model,
    overlay = $('s-overlay')
  let atoms = [],
    bonds = [],
    active = 0,
    history = [],
    style = 0,
    example = 1,
    order = 1
  function save() {
    history.push(copies({ atoms, bonds, active, example }))
    if (history.length > 32) history.shift()
    example = -1
  }
  function preset(i) {
    example = i
    atoms = copies(examples[i][1])
    bonds = copies(examples[i][2])
    active = 0
    history = []
    build(true)
  }
  function error(s) {
    $('s-feedback').textContent = s
  }
  function add(k) {
    if (atoms.length >= 24) return error('The teaching model holds up to 24 atoms.')
    if (atoms.length && (modelInfo(atoms, bonds).room[active] < order || order > props[k][0]))
      return error('Too many bonds. Select a different atom or reduce the bond order.')
    save()
    if (atoms.length) bonds.push([active, atoms.length, order])
    atoms.push(k)
    if (atoms.length === 1 || (modelInfo(atoms, bonds).room[active] === 0 && props[k][0] > order))
      active = atoms.length - 1
    build()
  }
  function remove() {
    if (!atoms.length) return
    if (bonds.filter(([a, b]) => a === active || b === active).length > 1)
      return error('Remove outer atoms first to keep the structure connected.')
    save()
    let i = active
    atoms.splice(i, 1)
    bonds = bonds.filter(([x, y]) => i !== x && i !== y).map(([x, y, n]) => [x - (x > i), y - (y > i), n])
    active = 0
    build()
  }
  function fill() {
    const { room } = modelInfo(atoms, bonds)
    if (!room.some((r) => r > 0)) return error('No free bonds.')
    if (atoms.length + room.reduce((a, b) => a + b, 0) > 24) return error('This would exceed 24 atoms.')
    save()
    room.forEach((r, i) => {
      for (let j = 0; j < r; j++) {
        bonds.push([i, atoms.length, 1])
        atoms.push('H')
      }
    })
    build()
  }
  function build(recenter = false) {
    empty(m)
    const { room, formula, mass } = modelInfo(atoms, bonds)
    const points = geometry(atoms, bonds),
      free = room.reduce((x, y) => x + y, 0)
    const fit = Math.max(4, ...points.map((x) => x.length() * 2.5 + 1.25))
    if (recenter) st.reset(-0.32, 0.26, fit)
    else st.focus(V(), fit)
    overlay.innerHTML = points
      .map((p, i) => `<b class="atom-tag ${i === active ? 'lit' : ''}">${atoms[i]}</b>`)
      .join('')
    for (let [a, b, n] of bonds) {
      let start = points[a],
        end = points[b]
      let dir = start.clone().sub(end).normalize(),
        shift = V(0, 0, 1).cross(dir)
      if (shift.length() < 0.05) shift = V(1, 0, 0)
      shift.normalize()
      for (let j = 0; j < n; j++) {
        let step = shift.clone().multiplyScalar((j - (n - 1) / 2) * 0.172),
          mid = start.clone().lerp(end, 0.5).add(step)
        rod(m, start.clone().add(step), mid, 0.067, props[atoms[a]][1], a)
        rod(m, mid, end.clone().add(step), 0.067, props[atoms[b]][1], b)
      }
    }
    atoms.forEach((x, i) => {
      const [, color, r] = props[x]
      let obj = sphere(m, points[i], r * (style ? 1.75 : 1), color, i, 30)
      if (i === active) obj.material.emissive.set('#765a23')
    })
    st.overlay = (proj) =>
      points.forEach((p, i) => {
        const [x, y] = proj(p)
        let b = overlay.children[i]
        b.style.left = x + 'px'
        b.style.top = y + 'px'
      })
    st.redraw()
    caption(
      atoms.length
        ? sub(formula) + '  ·  ' + (example >= 0 ? examples[example][0] : 'Custom structure')
        : 'New structure',
      'Drag to rotate · click an atom to select it',
    )
    stats([
      ['Atoms', atoms.length],
      ['Mass', fmt(mass, 3) + ' u'],
      ['Open bonds', free],
    ])
    info(
      example >= 0 && atoms.length ? examples[example][3] : free ? 'Partially connected' : 'Bond model',
      'Models show a connected chain or branches, with common neutral valences. Geometry is approximate. Filled valences alone do not establish chemical stability.',
    )
    lesson(
      'Build carbon dioxide. Why are two double bonds needed?',
      'A carbon has four available bonds and each oxygen has two. Start empty, add carbon, select double and add oxygen twice.',
    )
    panel(
      select(
        's-preset',
        'Molecule',
        examples.map((x) => x[0]).concat('Custom'),
        example >= 0 ? example : examples.length,
      ) +
        `<div class="lab-divider">Attach to ${atoms.length ? atoms[active] + ' · atom ' + (active + 1) + ' (' + room[active] + ' free)' : 'first atom'}</div>
     <div class="s-tabs" id="s-bond"></div>
     <div class="lab-atoms">${Object.entries(props)
       .map(
         ([a, [v, c]]) =>
           `<button data-add="${a}" style="--kind:${c}" title="Add ${a}, valence ${v}">${a}<small>${v}</small></button>`,
       )
       .join('')}</div>
     <div class="lab-error" id="s-feedback" role="alert"></div>` +
        (atoms.length
          ? select(
              's-which',
              'Selected atom',
              atoms.map((a, i) => a + ' ' + (i + 1) + '  ·  ' + room[i] + ' free'),
              active,
            )
          : '') +
        `<div class="lab-inline">${button('s-fill', 'Fill H', 'Plus', 'primary') + button('s-del', 'Remove', 'Minus') + button('s-undo', 'Undo', 'Undo2')}</div>${button('s-clear', 'Clear all', 'Trash2')}`,
    )
    $('s-preset').options[examples.length].disabled = true
    bind('s-preset', (e) => preset(+e.target.value), 'change')
    tabs(
      ['Single', 'Double', 'Triple'],
      (i) => {
        order = i + 1
      },
      order - 1,
      's-bond',
    )
    $('s-panel')
      .querySelectorAll('[data-add]')
      .forEach((b) => (b.onclick = () => add(b.dataset.add)))
    bind(
      's-which',
      (e) => {
        active = +e.target.value
        build()
      },
      'change',
    )
    bind('s-fill', fill)
    bind('s-del', remove)
    bind('s-clear', () => {
      save()
      atoms = []
      bonds = []
      active = 0
      build()
    })
    $('s-undo').disabled = !history.length
    bind('s-undo', () => {
      if (history.length) {
        ;({ atoms, bonds, active, example } = history.pop())
        build()
      }
    })
  }
  st.pick((i) => {
    active = i
    build()
  })
  tabs(['Ball & stick', 'Space filling'], (i) => {
    style = i
    build()
  })
  preset(example)
}
