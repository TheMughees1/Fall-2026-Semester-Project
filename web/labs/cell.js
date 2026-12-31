import {
  $,
  bind,
  button,
  tabs,
  panel,
  info,
  lesson,
  stats,
  caption,
  select,
  clamp,
  esc,
  blue,
  mint,
  red,
  purple,
  gold,
} from './kit'
import { V, T, stage, empty, group, mesh, tube, sphere, ring, rod, material } from './stage'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { tau, sin, cos, max } from './engine'
const guide = {
  'Cell membrane': [
    '#80d7ff',
    'A selective boundary. Proteins embedded in this thin lipid layer help transport specific substances.',
  ],
  'Cell wall': [
    '#91e97e',
    'The rigid outer layer provides shape and mechanical support. Plant cell walls contain cellulose.',
  ],
  Cytoplasm: [
    '#78bfe8',
    'A water-rich environment around the organelles. Many metabolic reactions happen in the cytosol.',
  ],
  Nucleus: [
    '#bb97ff',
    'Contains most cellular DNA. It is a major site of transcription. Pores in its envelope regulate traffic.',
  ],
  Nucleolus: [
    '#ffbd75',
    'An area inside the nucleus where ribosomal RNA is made and ribosome subunits begin to assemble.',
  ],
  Ribosomes: [
    '#fff2af',
    'These small particles read messenger RNA and join amino acids into proteins. Some attach to rough ER.',
  ],
  'Rough ER': [
    '#67c8f5',
    'Ribosomes attached to this membrane network make many proteins destined for secretion or membranes.',
  ],
  'Smooth ER': [
    '#55dec2',
    'Makes lipids and participates in calcium storage and chemical processing. It lacks attached ribosomes.',
  ],
  'Golgi apparatus': [
    '#ff9f70',
    'Modifies, sorts and packages materials arriving from the ER. Small vesicles carry the products away.',
  ],
  Mitochondrion: [
    '#ff837e',
    'Folds of the inner membrane increase its area. The organelle supplies much of the cell’s ATP during aerobic respiration.',
  ],
  Lysosome: [
    '#e486dc',
    'An acidic compartment whose enzymes break down worn-out cell parts and other material.',
  ],
  Vesicles: ['#60ecdc', 'Small membrane sacs ferry cargo between organelles and to the cell surface.'],
  Cytoskeleton: [
    '#aedcff',
    'Dynamic fibres give the cell structure and act as tracks for movement and transport.',
  ],
  Centrosome: [
    '#ffcd5d',
    'Organizes microtubules in many animal cells. Its pair of centrioles is shown here.',
  ],
  Peroxisome: [
    '#d4fd7b',
    'Carries out oxidation reactions and uses enzymes to break down hydrogen peroxide.',
  ],
  Chloroplast: [
    '#78ed83',
    'Captures light energy. The stacked thylakoid membranes contain chlorophyll for photosynthesis.',
  ],
  'Central vacuole': [
    '#54c6f9',
    'Stores water, ions and other materials. Its internal pressure helps keep the plant cell firm.',
  ],
}
export function cells(life) {
  const st = stage(life, 9),
    root = st.model
  let plant = false,
    items = {},
    selected = '',
    tour = false,
    elapsed = 0,
    list = [],
    step = 0,
    labels = false
  const overlay = $('s-overlay')
  function build() {
    empty(root)
    items = {}
    selected = ''
    tour = false
    step = 0
    elapsed = 0
    let seed = 381901
    const rand = () => (seed = Math.imul(seed, 16807) >>> 0) / 4294967296
    const col = (k) => guide[k][0]
    function add(k, p = V(), r = 2.2) {
      const n = group(root, k)
      n.position.copy(p)
      if (!items[k]) items[k] = { nodes: [], p, r }
      items[k].nodes.push(n)
      return n
    }
    function shell(k, dim, o) {
      const node = add(k, V(), 9.25),
        m = material(col(k), o)
      let q = plant
        ? mesh(node, new RoundedBoxGeometry(dim * 1.63, dim * 1.85, dim * 1.02, 3, 0.78), m)
        : sphere(node, V(), [dim, dim * 0.91, dim * 0.78], m, null, 44)
      m.side = T.BackSide
      q.userData.skip = true
      if (plant) {
        const verts = []
        for (let i = 0; i < 80; i++) {
          const a = (i * tau) / 80
          verts.push(
            V(
              0.814 * dim * Math.sign(cos(a)) * Math.abs(cos(a)) ** 0.3,
              0.922 * dim * Math.sign(sin(a)) * Math.abs(sin(a)) ** 0.3,
              0.1,
            ),
          )
        }
        tube(node, verts, 0.055, col(k), null, true)
      } else {
        let R = ring(node, V(), dim, 0.052, col(k))
        R.scale.y = 0.91
        for (let j = 0; j < 92; j++) {
          const a = (j * tau) / 92
          sphere(node, V(dim * cos(a), dim * 0.91 * sin(a), 0), 0.063, col(k), null, 7)
        }
      }
    }
    if (plant) shell('Cell wall', 4.3, 0.27)
    shell('Cell membrane', plant ? 4.02 : 4, 0.37)
    const fluid = add('Cytoplasm', V(), 8.7)
    for (let i = 0; i < 120; i++) {
      let p = V(rand() - 0.5, rand() - 0.5, rand() - 0.5)
        .normalize()
        .multiplyScalar(1 + rand() * 2.52)
      p.x *= plant ? 0.81 : 1
      p.y *= 0.88
      p.z *= 0.53
      let o = sphere(fluid, p, 0.023 + rand() * 0.025, '#91cae7', null, 6)
      o.userData.skip = true
    }
    if (plant) {
      const vac = add('Central vacuole', V(0.72, -0.12, -0.48), 5.1)
      sphere(vac, V(), [1.63, 2.62, 1.03], material('#3795ce', 0.68))
      for (let i = 0; i < 16; i++)
        sphere(vac, V((rand() - 0.5) * 1.7, (rand() - 0.5) * 3.8, 0.36), 0.055, '#8edbff', null, 9)
    }
    const u = plant ? V(-1.58, 0.24, 0.6) : V(-0.63, 0.22, 0.28)
    let nuc = add('Nucleus', u, 3.6),
      R = plant ? 0.91 : 1.28
    const m = material('#aa80ff', 0.51)
    sphere(nuc, V(), R, m, null, 42)
    for (let j = 0; j < 43; j++) {
      const p = V(rand() - 0.5, rand() - 0.5, rand() - 0.5)
        .normalize()
        .multiplyScalar(R)
      const o = ring(nuc, p, 0.065, 0.014, '#dfc8ff')
      o.lookAt(p.clone().multiplyScalar(5).add(u))
    }
    for (let j = 0; j < 5; j++) {
      let pts = Array.from({ length: 13 }, (_, i) =>
        V(R * 0.64 * cos(0.49 * i + j), R * 0.52 * sin(i * 0.87 + j), R * 0.52 * sin(0.53 * i + j)),
      )
      tube(nuc, pts, 0.027, j % 2 ? '#8744d2' : '#522595')
    }
    const nuc2 = add('Nucleolus', u.clone().add(V(0.14, 0.11, 0.36)), 1.46)
    sphere(nuc2, V(), R * 0.33, '#ed9f5e')
    let rough = add('Rough ER', u.clone().add(V(0, -R, 0.05)), 4.5)
    for (let k = 0; k < 5; k++) {
      let pts = []
      for (let j = 0; j < 15; j++) {
        let a = 3.1 + j * 0.158,
          r = R + 0.13 + k * 0.154
        pts.push(V(r * cos(a), R + r * sin(a), sin(a * 4 + k * 0.48) * 0.135 + 0.26))
      }
      tube(rough, pts, 0.09, k % 2 ? '#4ab3e2' : '#278eda')
      for (let j = 1; j < 15; j += 2)
        sphere(rough, pts[j].clone().add(V(0, 0, 0.09)), 0.043, '#ffeda6', null, 7)
    }
    const rib = add('Ribosomes', plant ? V(-1.7, 1.71, 1.13) : V(0.49, 1.44, 1.31), 2.15)
    for (let j = 0; j < 34; j++) {
      const q = V(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(1.28)
      sphere(rib, q, 0.061, '#ffda85', null, 8)
      sphere(rib, q.clone().add(V(0.065, 0.042, 0.05)), 0.045, '#fff4d6', null, 8)
    }
    const smooth = add('Smooth ER', plant ? V(-1.76, -2.09, 0.2) : V(-2.08, -1.8, 0.1), 3.05)
    for (let i = 0; i < 4; i++) {
      const pts = Array.from({ length: 16 }, (_, j) =>
        V(j * 0.09 - 0.62, 0.18 * sin(j * 1.31 + i) + i * 0.26 - 0.42, 0.25 * cos(j * 0.72 + i)),
      )
      tube(smooth, pts, 0.074, '#45d9c9')
    }
    const gol = add('Golgi apparatus', plant ? V(-0.87, 2.44, 0.35) : V(1.72, 0.29, 0.78), 3.15)
    gol.rotation.z = plant ? 0.04 : -0.72
    for (let i = 0; i < 6; i++) {
      let pts = Array.from({ length: 15 }, (_, j) =>
        V((j - 7) * (0.098 + i * 0.01), i * 0.18 - 0.5 + 0.2 * cos(0.51 * j), 0.26 * sin(0.4 * j)),
      )
      let o = tube(gol, pts, 0.095, i % 2 ? '#ff9566' : '#ffbc74')
      o.scale.z = 1.4
    }
    function mito(x, y, z, a) {
      const row = add('Mitochondrion', V(x, y, z), 2.49)
      row.rotation.z = a
      sphere(row, V(), [0.89, 0.433, 0.426], material('#ff5652', 0.48))
      const p = Array.from({ length: 28 }, (_, j) =>
        V((j - 13.5) * 0.054, 0.21 * cos(j * 1.45) * sin(((j + 1) / 29) * Math.PI), 0.17),
      )
      tube(row, p, 0.052, '#ffc176')
      let r = ring(row, V(), 0.86, 0.032, '#ff8b6b')
      r.scale.y = 0.48
    }
    if (plant) {
      mito(-1.05, -2.9, 0.97, 0.21)
      mito(2.68, 0.48, 1, 1.2)
    } else {
      mito(1.41, -1.64, 1, 0.62)
      mito(-1.2, 2.35, 0.4, -0.44)
      mito(-2.85, 0.92, -0.16, 1.21)
    }
    if (plant)
      for (let [x, y, a] of [
        [2.07, 2.36, -0.66],
        [1.16, -2.78, 0.25],
        [-2.36, 2.51, 1.34],
        [2.53, -1.75, 1.15],
      ]) {
        let chl = add('Chloroplast', V(x, y, 0.7), 2.64)
        chl.rotation.z = a
        sphere(chl, V(), [1, 0.53, 0.42], material('#43bd6c', 0.51))
        for (let i = -2; i <= 2; i++)
          for (let j = -2; j <= 2; j++)
            sphere(
              chl,
              V(i * 0.311, j * 0.09, 0.09),
              [0.152, 0.04, 0.148],
              j % 2 ? '#68e874' : '#aadf55',
              null,
              10,
            )
      }
    if (!plant) {
      const ce = add('Centrosome', V(0.08, -2.42, 0.31), 1.99)
      for (let i = 0; i < 2; i++) {
        let n = group(ce)
        n.position.x = i * 0.56
        n.rotation.z = i ? 1.79 : 0.19
        for (let j = 0; j < 9; j++) {
          let p = V(0.135 * cos((j * tau) / 9), -0.34, 0.135 * sin((j * tau) / 9))
          rod(n, p, p.clone().add(V(0, 0.68, 0)), 0.036, gold)
        }
      }
      let ly = add('Lysosome', V(0.44, -0.42, 1.78), 1.58)
      sphere(ly, V(), 0.324, material('#eb68c6', 0.74))
      for (let i = 0; i < 13; i++)
        sphere(
          ly,
          V(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(0.36),
          0.057,
          '#e1bcff',
          null,
          8,
        )
    }
    for (let i = 0; i < 7; i++) {
      let q = add('Vesicles', gol.position.clone().add(V(0.49 + rand() * 0.7, rand() - 0.53, 0.68)), 1.83)
      sphere(q, V(), 0.12 + 0.04 * rand(), mint)
    }
    let per = add('Peroxisome', V(0.55, 2.46, 0.7), 1.48)
    sphere(per, V(), 0.316, material('#8fc95b', 0.6))
    mesh(per, new T.BoxGeometry(0.26, 0.26, 0.26), gold).rotation.z = 0.42
    let skeleton = add('Cytoskeleton', V(), 8.75)
    for (let j = 0; j < 14; j++) {
      const a = (j * tau) / 14
      tube(
        skeleton,
        [
          V(0, -0.78, -1.9),
          V(1.84 * cos(a + 0.32), 1.26 * sin(a), -1.92),
          V((plant ? 3 : 3.6) * cos(a), 3.02 * sin(a), -0.57),
        ],
        0.017,
        '#699fcc',
      )
    }
    list = Object.keys(items)
    st.reset(-0.09, 0.11, 9.18)
    layout()
  }
  function focus(k = '', snap = false) {
    selected = k
    for (const [key, item] of Object.entries(items))
      for (const n of item.nodes)
        n.traverse((o) => {
          if (!o.material) return
          let mat = o.material
          if (!o.userData.default) o.userData.default = [mat.opacity, mat.transparent, mat.depthWrite]
          const dim = k && k !== key
          if (dim) {
            mat.opacity = o.userData.default[0] * 0.145
            mat.transparent = true
            mat.depthWrite = false
          } else [mat.opacity, mat.transparent, mat.depthWrite] = o.userData.default
          mat.emissive?.set(k === key ? '#201333' : '#000')
          o.renderOrder = dim ? 0 : 1
        })
    let d = items[k]
    st.focus(d?.p || V(), d?.r || 9.18, snap)
    info(
      k || 'Travel inside the cell',
      k
        ? guide[k][1]
        : 'Use the guided tour, tap an organelle or select a name. Drag the model to inspect it from another side.',
    )
    caption(
      (plant ? 'Plant' : 'Animal') + ' cell' + (k ? ' · ' + k : ''),
      'Cutaway model · relative sizes simplified',
    )
    stats([
      ['Cell type', plant ? 'Plant' : 'Animal'],
      ['Structures', list.length],
      ['Stop', k ? list.indexOf(k) + 1 : 'Overview'],
    ])
    $('s-stops').value = k ? list.indexOf(k) + 1 : 0
    $('s-panel')
      .querySelectorAll('[data-cell]')
      .forEach((b) => b.classList.toggle('act', list[+b.dataset.cell] === k))
    overlay.innerHTML = selected ? '<b class="atom-tag lit">●</b>' : ''
    st.overlay = (proj) => {
      if (d && overlay.firstChild) {
        let [x, y] = proj(d.p)
        overlay.firstChild.style.left = x + 'px'
        overlay.firstChild.style.top = y + 'px'
      }
    }
  }
  function layout() {
    panel(`<div class="lab-inline">${button('s-tour', tour ? 'Pause tour' : 'Guided tour', tour ? 'Pause' : 'Play', 'primary') + button('s-next', 'Next stop', 'SkipForward')}</div>
   ${select('s-stops', 'Focus', ['Whole cell', ...list])}<div class="s-part-list">${list.map((x, j) => `<button data-cell="${j}"><i style="background:${guide[x][0]}"></i>${esc(x)}</button>`).join('')}</div>
   ${button('s-whole', 'Whole cell', 'Crosshair')}`)
    function move(i) {
      tour = false
      elapsed = 0
      step = i
      focus(list[i] || '')
      $('s-tour').innerHTML = 'Guided tour'
    }
    bind('s-next', () => move((list.indexOf(selected) + 1) % list.length))
    bind('s-stops', (e) => move(e.target.value - 1), 'change')
    bind('s-whole', () => move(-1))
    bind('s-tour', () => {
      tour = !tour
      elapsed = 0
      if (tour && !selected) {
        step = 0
        focus(list[0])
      }
      $('s-tour').textContent = tour ? 'Pause tour' : 'Guided tour'
    })
    $('s-panel')
      .querySelectorAll('[data-cell]')
      .forEach((b) => (b.onclick = () => move(+b.dataset.cell)))
    st.pick((n) => move(list.indexOf(n)))
    lesson(
      'What helps a plant cell stay firm?',
      'Water in the central vacuole creates pressure against the cell wall. The wall resists expansion.',
    )
    focus('', true)
  }
  tabs(['Animal cell', 'Plant cell'], (i) => {
    plant = !!i
    build()
  })
  build()
  st.animate((dt) => {
    if (tour && (elapsed += dt) > 5.5) {
      elapsed = 0
      if (++step >= list.length) {
        tour = false
        focus('')
        $('s-tour').textContent = 'Guided tour'
      } else focus(list[step])
    }
    return false
  })
}
