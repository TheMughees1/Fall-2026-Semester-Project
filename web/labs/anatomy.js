import { data } from '../ui'
import { $, tabs, button, bind, panel, stats, info, caption, lesson, select, fmt, esc } from './kit'
import { stage, T, V, mesh, material, group } from './stage'
import { tau, sin, max } from './engine'
const topics = ['Organs', 'Skeleton', 'Muscles', 'Circulation']
const layers = ['Organ', 'Bone', 'Muscle', 'Blood']
const functions = {
  Brain: 'Processes incoming signals and coordinates movement, thought and memory.',
  Heart: 'Muscular pump. The right side sends blood to the lungs. The left side supplies the body.',
  'Left lung': 'Two lobes take part in gas exchange. The cardiac notch leaves space for the heart.',
  'Right lung': 'Three lobes contain the tiny air sacs where oxygen and carbon dioxide are exchanged.',
  Liver: 'Processes nutrients arriving from the gut, makes bile and stores glycogen.',
  Trachea: 'Cartilage rings hold this airway open as air moves toward the bronchi.',
  Esophagus: 'Waves of muscle contraction move swallowed food toward the stomach.',
  Stomach: 'Stores and churns food. Its acid and enzymes start protein digestion.',
  Spleen: 'Filters blood, recycles ageing blood cells and supports immune responses.',
  Pancreas: 'Provides digestive enzymes and hormones including insulin and glucagon.',
  'Left kidney':
    'Filters blood and adjusts water, electrolytes and acid balance. Urine travels to the bladder.',
  'Right kidney':
    'The liver occupies space above it, so it normally sits slightly lower than the left kidney.',
  'Small intestine': 'Most nutrient absorption happens along its folded inner surface.',
  'Large intestine':
    'Absorbs water and electrolytes. Its resident microbes process some remaining material.',
  'Urinary bladder': 'A hollow muscular reservoir for urine arriving from the kidneys.',
  Gallbladder: 'Stores and concentrates bile released into the small intestine.',
  Diaphragm: 'The dome-shaped muscle contracts and descends during inhalation.',
  Aorta: 'Carries blood from the left ventricle into the systemic arterial network.',
  'Venae cavae': 'Return blood from the upper and lower body to the right atrium.',
  'Pulmonary arteries': 'Take oxygen-poor blood from the right ventricle toward the lungs.',
  'Pulmonary veins': 'Bring oxygen-rich blood from the lungs to the left atrium.',
  'Systemic arteries':
    'Distribute blood from the heart toward tissues. Arterial branches get smaller as they divide.',
  'Systemic veins': 'Return blood from the body toward the heart, eventually through the venae cavae.',
}
const boneGroups = [
  [
    'Spine',
    /vertebra|atlas|axis|disk|sacrum|coccy|intervertebral/,
    'Supports the trunk, surrounds the spinal cord and allows bending.',
  ],
  [
    'Rib cage',
    /rib|sternum|costal|manubri|xiphoid/,
    'Surrounds the heart and lungs. Its movement helps change chest volume.',
  ],
  [
    'Shoulder girdle',
    /scapula|clavicle/,
    'Connects each upper limb to the trunk and positions the shoulder joint.',
  ],
  [
    'Arm and forearm',
    /humerus|ulna|radius/,
    'The humerus, radius and ulna act as levers at the elbow and forearm.',
  ],
  [
    'Pelvis',
    /hip bone|ilium|ischium|pubis|coxal/,
    'Links the spine to the lower limbs and transmits body weight.',
  ],
  [
    'Thigh and leg',
    /femur|tibia|fibula|patella/,
    'The femur and tibia carry weight. The patella protects the knee and improves leverage.',
  ],
  [
    'Feet',
    /toe|tarsal|calcane|talus|cuboid|navicular|cuneiform/,
    'The arches distribute loads and provide leverage for walking.',
  ],
  [
    'Hands',
    /finger|phal|wrist|hand|carpal|thumb|trapezi|scaphoid|lunate|triquetr|pisiform|capitate|hamate/,
    'Small bones support fine movement and grip.',
  ],
  [
    'Head and neck',
    /.*/,
    'The skull protects the brain and supports the face. This group includes teeth and nearby cartilage.',
  ],
]
const muscleGroups = [
  [
    'Shoulders',
    /deltoid|supraspinatus|infraspinatus|subscapularis|teres |rotator cuff/,
    'The deltoid raises the arm. The rotator cuff stabilizes the shoulder.',
  ],
  [
    'Chest',
    /pectoral|serratus anterior|subclavius|intercostal/,
    'Pectoral muscles draw the arm toward the body. Serratus anterior helps move the shoulder blade.',
  ],
  [
    'Abdomen',
    /abdom|external oblique|internal oblique|pyramidalis/,
    'Supports the abdominal wall and bends or rotates the torso.',
  ],
  [
    'Back',
    /trapezius|dorsi$|rhomboid|spina|costalis|latissimus|longissimus|multifidus|quadratus lumborum|rotatores|levator scapula/,
    'These muscles stabilize the trunk and move the spine and shoulder girdle.',
  ],
  [
    'Upper arms',
    /brachii|brachialis|anconeus/,
    'Biceps and brachialis bend the elbow. Triceps straightens it.',
  ],
  [
    'Hips and thighs',
    /glute|femor|vastus|gracilis|sartorius|adductor [lmb]|semitend|semimemb|iliac|pectineus|psoas|piriformis|obturator|fasciae latae|gemell/,
    'Move the hip and knee. The quadriceps straighten the knee and hamstrings bend it.',
  ],
  [
    'Lower legs and feet',
    /toe|tibi|gastrocnemius|soleus|hallucis|perone|fibularis|plantar|calcaneal|foot|popliteus|digitorum (longus|brevis)/,
    'The calf group pushes the foot downward. Other muscles lift the foot and move the toes.',
  ],
  [
    'Forearms and hands',
    /digitor|digiti|pollicis|interosse|carpi|pronator|lumbrical|hand|forearm|brachioradialis|supinator|palmar|indicis/,
    'Control the wrist, rotate the forearm and coordinate finger movements.',
  ],
  [
    'Head, neck and nearby tissue',
    /.*/,
    'Facial muscles create expressions. Other groups move the jaw, head and neck.',
  ],
]
const path = [
  'Venae cavae',
  'Heart',
  'Pulmonary arteries',
  'Pulmonary veins',
  'Heart',
  'Aorta',
  'Systemic arteries',
  'Systemic veins',
]
const explain = [
  'Return from body',
  'Right side pumps to lungs',
  'Toward lung capillaries',
  'Return after gas exchange',
  'Left side pumps to body',
  'Into the aorta',
  'Out to body capillaries',
  'Back toward the heart',
]
const help = [
  [
    'Inside the torso',
    'Choose a structure or tap the model to focus. Left and right follow the body, facing you.',
  ],
  [
    'The skeletal framework',
    'Explore groups of bones and cartilage. Choose a region to read its function and examine its shape.',
  ],
  [
    'Skeletal muscles',
    'Compare front and back. Focus on a region or hide the surrounding tissues to study it alone.',
  ],
  [
    'Two linked circuits',
    'Red denotes oxygen-rich blood and blue oxygen-poor blood. Follow the highlighted route through the lungs and body. The pulse is illustrative.',
  ],
]
export function anatomy(life) {
  const st = stage(life, 18.5),
    files = JSON.parse(new TextDecoder().decode(data('body-index'))),
    raw = data('body')
  let ptr = 0,
    mode = 0,
    selected = '',
    isolated = false,
    ghost = true,
    guide = false,
    step = 0,
    elapsed = 0,
    beat = true,
    heart
  const chunks = new Map(),
    geometry = [],
    classes = {}
  for (let [layer, label, color, n, k] of files) {
    let points = new Int16Array(raw.buffer, raw.byteOffset + ptr, n * 3)
    ptr += n * 6
    let faces = new Uint16Array(raw.buffer, raw.byteOffset + ptr, k * 3)
    ptr += k * 6
    if (label === 'Spinal cord') continue
    let key = label
    if (layer === 'Bone' || layer === 'Muscle') {
      const [name, reg, copy] = (layer === 'Bone' ? boneGroups : muscleGroups).find(([a, re]) =>
        re.test(label.toLowerCase()),
      )
      key = name
      functions[name] = copy
    }
    classes[key] ??= new Set()
    classes[key].add(label)
    let id = layer + ':' + key + ':' + color
    if (!chunks.has(id)) chunks.set(id, { layer, key, color, parts: [], n: 0, k: 0 })
    const ch = chunks.get(id)
    ch.parts.push({ points, faces })
    ch.n += n
    ch.k += k
  }
  for (let { layer, key, color, parts, n, k } of chunks.values()) {
    let p = new Float32Array(n * 3),
      f = new Uint32Array(k * 3),
      a = 0,
      b = 0
    for (let { points, faces } of parts) {
      for (let j = 0; j < faces.length; j++) f[b++] = a / 3 + faces[j]
      for (let val of points) p[a++] = val / 1e3
    }
    let geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.BufferAttribute(p, 3))
    geo.setIndex(new T.BufferAttribute(f, 1))
    geo.computeVertexNormals()
    geo.computeBoundingBox()
    let bounds = geo.boundingBox.clone(),
      mid = bounds.getCenter(V())
    geo.translate(-mid.x, -mid.y, -mid.z)
    let mat = material('#' + color),
      o = mesh(st.model, geo, mat, mid, key)
    if (key === 'Heart') heart = o
    geometry.push({ layer, key, o, mat, bounds, color })
  }
  const listFor = () => [
    ...new Set(
      geometry
        .filter((g) => g.layer === layers[mode] || (mode === 3 && g.key === 'Heart'))
        .map((g) => g.key),
    ),
  ]
  const controls = () => {
    const list = listFor()
    panel(
      select('s-part', 'Focus on a structure', ['Whole view', ...list], 1 + list.indexOf(selected)) +
        `<div class="lab-inline">${button('s-isolate', isolated ? 'Show others' : 'Isolate', 'Eye') + button('s-body-all', 'Whole view', 'Crosshair')}</div>
    <div class="lab-inline">${button('s-ghost', ghost ? 'Hide context' : 'Show context', 'Layers') + button('s-backside', 'Turn 180°', 'Rotate3d')}</div>
    ${mode === 3 ? button('s-route', guide ? 'Stop route' : 'Follow blood flow', guide ? 'Pause' : 'Play', 'primary') : ''}
    <div id="s-route-copy" class="lab-note"></div><div class="lab-divider">Structures</div>
    <div class="s-part-list">${list.map((s, i) => `<button data-site="${i}" class="${selected === s ? 'act' : ''}">${esc(s)}</button>`).join('')}</div>
    <p class="lab-note">Simplified anatomy for study. Models from BodyParts3D and Écorché. See Sources.</p>`,
    )
    $('s-isolate').disabled = !selected
    bind('s-part', (e) => selectSite(list[e.target.value - 1] || ''), 'change')
    $('s-panel')
      .querySelectorAll('[data-site]')
      .forEach((b) => (b.onclick = () => selectSite(list[+b.dataset.site])))
    bind('s-isolate', () => {
      isolated = !isolated
      guide = false
      refresh(false)
    })
    bind('s-body-all', () => selectSite(''))
    bind('s-ghost', () => {
      ghost = !ghost
      refresh(false)
    })
    bind('s-backside', () => {
      back = !back
      refresh(true)
    })
    bind('s-route', () => {
      guide = !guide
      isolated = false
      step = 0
      elapsed = 0
      selected = ''
      refresh(true)
    })
  }
  let back = false
  function selectSite(n) {
    guide = false
    selected = n
    if (!n) isolated = false
    refresh(true)
  }
  function refresh(move) {
    let bounds = new T.Box3(),
      visibleParts = 0
    for (let { layer, key, o, mat, color, bounds: box } of geometry) {
      const primary = layer === layers[mode] || (mode === 3 && key === 'Heart')
      const context =
        ghost &&
        !isolated &&
        !primary &&
        ((layer === 'Bone' && mode !== 1) ||
          (mode === 1 && key === 'Heart') ||
          (mode === 3 && key.includes('lung')))
      const hit = selected === key
      o.visible = context || (primary && (!isolated || hit))
      if (!o.visible) continue
      o.userData.skip = !primary
      let alpha = context ? (mode === 2 ? 0.64 : mode === 3 ? 0.105 : 0.16) : selected && !hit ? 0.14 : 1
      if (st.lite && context) alpha = 0.098
      mat.opacity = alpha
      mat.transparent = alpha < 1
      mat.depthWrite = alpha === 1
      mat.side = alpha === 1 ? T.DoubleSide : T.FrontSide
      mat.color.set(context ? '#768eae' : '#' + color)
      mat.emissive.set(hit ? '#4a230a' : '#000000')
      o.renderOrder = alpha === 1 ? 1 : 2
      if (primary) {
        visibleParts++
        if (hit) bounds.union(box)
      }
    }
    let torso = mode === 0
    if (move) {
      let p = V(0, torso ? 12.76 : 8.6, 0),
        r = torso ? 10 : 18.4
      if (selected && !bounds.isEmpty()) {
        p = bounds.getCenter(V())
        r = max(1.3, ...bounds.getSize(V()).toArray()) * 1.33
      }
      st.reset(back ? Math.PI + 0.12 : 0.12, 0, r, p)
    }
    let [heading, copy] = help[mode]
    caption(selected || heading, 'Drag to orbit · select a part · zoom with + or −')
    info(selected || heading, selected ? functions[selected] : copy)
    stats([
      ['System', topics[mode]],
      ['Regions', listFor().length],
      ['View', isolated ? 'Isolated' : selected ? 'Focus' : 'Overview'],
    ])
    controls()
    st.redraw()
  }
  function show(i) {
    mode = i
    guide = back = isolated = false
    selected = ''
    lesson(
      ...[
        [
          'Why is the left lung shaped differently from the right?',
          'The heart occupies some of the left side of the chest. The left lung has two lobes, the right has three.',
        ],
        [
          'What protects the heart and lungs?',
          'Ribs curve from the spine around the chest. Many join the sternum through cartilage.',
        ],
        [
          'Why do we need both biceps and triceps?',
          'Muscles pull when they contract. Biceps helps bend the elbow, and triceps straightens it.',
        ],
        [
          'Are all arteries carrying oxygen-rich blood?',
          'No. Arteries carry blood away from the heart. Pulmonary arteries carry oxygen-poor blood toward the lungs.',
        ],
      ][mode],
    )
    refresh(true)
  }
  tabs(topics, show)
  show(0)
  st.pick((tag) => {
    if (!isolated || tag === selected) selectSite(tag === selected ? '' : tag)
  })
  st.animate((dt, t) => {
    let active = heart?.visible && !heart.userData.skip
    if (active) heart.scale.setScalar(1 - 0.048 * Math.max(0, sin(tau * t * 1.13)) ** 3)
    if (guide) {
      elapsed += dt
      step = Math.floor(elapsed / 2.5) % path.length
      let el = $('s-route-copy')
      el.textContent = step + 1 + '/8 · ' + path[step] + ' — ' + explain[step]
      for (let o of geometry)
        if (o.o.visible && !o.o.userData.skip) {
          o.mat.emissive.set(o.key === path[step] ? '#ffc45c' : '#000000')
          o.mat.color.set(o.key === path[step] ? '#ffde84' : '#' + o.color)
        }
    }
    return !!active || guide
  })
}
