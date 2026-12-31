import {
  $,
  bind,
  button,
  tabs,
  caption,
  info,
  stats,
  lesson,
  panel,
  transport,
  gold,
  mint,
  purple,
  red,
  blue,
  clamp,
} from './kit'
import { V, stage, empty, rod, sphere, moveRod, group, material } from './stage'
import { tau, sin, cos, PI } from './engine'
const story = [
  [
    'Double helix',
    'Two sugar–phosphate backbones twist around each other. The bases pair across the gap. The two strands run in opposite directions.',
    'What sits on the outside of the helix?',
    'The sugar–phosphate backbones. The paired bases point toward the inside.',
  ],
  [
    'Replication',
    'The two parental strands open and guide the formation of new partners. The view compresses several steps, including the different timing of the two strands.',
    'What does each daughter DNA molecule inherit?',
    'One old strand and one newly made strand. This is semiconservative replication.',
  ],
  [
    'Transcription',
    'RNA polymerase reads the DNA template. A complementary RNA strand emerges and the DNA closes behind it. RNA uses U in place of T.',
    'Which DNA strand resembles the RNA?',
    'The coding strand has the same base order as this RNA fragment, with T in place of U.',
  ],
  [
    'Translation',
    'A ribosome reads RNA in sets of three bases called codons. Transfer RNAs deliver amino acids. A stop codon ends the chain.',
    'Does a stop codon add an amino acid?',
    'No. A release factor helps free the finished chain.',
  ],
]
const letters = 'ATGGCTTTTGGATAA',
  pair = { A: 'T', T: 'A', C: 'G', G: 'C' }
const bases = { A: '#63edc0', T: '#ff8869', G: '#f4cb53', C: '#719dff', U: '#cf86ff' }
const template = Array.from(letters, (b) => pair[b]).join(''),
  RNA = letters.replaceAll('T', 'U')
const names = ['Met', 'Ala', 'Phe', 'Gly', 'Stop']
export function dna(life) {
  const st = stage(life, 7),
    root = st.model,
    N = letters.length
  let mode = 0,
    clock,
    sceneStep = () => {},
    last = -1
  function set(i) {
    mode = i
    last = -1
    empty(root)
    const t = story[i]
    tabs(['Structure', 'Replication', 'Transcription', 'Translation'], set, i)
    info(t[0], t[1])
    lesson(t[2], t[3])
    caption(
      t[0],
      i === 3
        ? 'Schematic ribosome · illustrative RNA fragment'
        : 'Drag to rotate · molecular scale simplified',
    )
    panel(`<div class="lab-keys dna-keys">${Object.entries(bases)
      .filter(([x]) => i >= 2 || x !== 'U')
      .map(
        ([x, c]) =>
          `<span><i style="background:${c}"></i>${{ A: 'Adenine', T: 'Thymine', C: 'Cytosine', G: 'Guanine', U: 'Uracil' }[x]}</span>`,
      )
      .join('')}</div>
    <div class="dna-strands" id="s-strands"></div><div class="lab-divider" id="s-step-id"></div><p id="s-step-copy"></p>
    <div class="lab-inline">${button('s-next-step', 'Next process', 'ArrowRight', 'primary') + button('s-step', 'Step', 'SkipForward')}</div>`)
    bind('s-next-step', () => set((i + 1) % 4))
    bind('s-step', () =>
      clock.reset(
        i === 3 ? 11 : 13,
        clock.value >= 0.997 ? 0 : Math.min(1, clock.value + 1 / (i === 3 ? 5 : 15)),
        false,
      ),
    )
    if (i === 3) translation()
    else helix()
    clock = transport(
      (p) => {
        sceneStep(p)
        readout(p)
      },
      { seconds: i === 3 ? 11 : 13, normal: true },
    )
    clock.step(0)
  }
  function readout(p) {
    let j = mode === 3 ? Math.min(4, Math.floor(p * 5)) : Math.min(N - 1, Math.floor(p * N))
    if (last === j) return
    last = j
    let section = mode === 3 ? j * 3 : j
    function seq(s, left, right) {
      return `<div><span>${left}</span>${Array.from(s, (b, k) => `<i style="color:${bases[b]}" class="${k >= section && k < section + (mode === 3 ? 3 : 1) ? 'on' : ''}">${b}</i>`).join('')}<span>${right}</span></div>`
    }
    $('s-strands').innerHTML =
      (mode === 3 ? '' : seq(letters, '5′', '3′') + seq(template, '3′', '5′')) +
      (mode > 1 ? '<small>Messenger RNA</small>' + seq(RNA, '5′', '3′') : '') +
      (mode === 3
        ? '<div class="dna-chain">' + names.slice(0, Math.min(4, j + 1)).join(' — ') + '</div>'
        : '')
    const key = letters[j],
      b = pair[key]
    let value = [
      [
        'Base pair ' + (j + 1),
        key +
          ' pairs with ' +
          b +
          '. This pair has ' +
          ('AT'.includes(key) ? 'two' : 'three') +
          ' hydrogen bonds.',
      ],
      [
        'Copying the template',
        'The original rails are pale blue and pink. New rails appear in gold. Each exposed base guides one complementary base.',
      ],
      [
        'Reading base ' + (j + 1),
        'Template ' +
          b +
          ' pairs with RNA base ' +
          RNA[j] +
          '. The purple rail carries the transcript away.',
      ],
      [
        'Codon ' + (j + 1) + ' · ' + RNA.slice(3 * j, 3 * j + 3),
        j === 4
          ? 'Stop signal. The ribosome releases the short peptide.'
          : 'A transfer RNA delivers ' +
            ['methionine', 'alanine', 'phenylalanine', 'glycine'][j] +
            ' to the growing chain.',
      ],
    ][mode]
    $('s-step-id').textContent = value[0]
    $('s-step-copy').textContent = value[1]
    stats([
      ['Reading', mode === 3 ? 'mRNA' : mode === 2 ? 'DNA → RNA' : mode === 1 ? 'DNA → DNA' : 'DNA'],
      [mode === 3 ? 'Codon' : 'Pair', mode === 3 ? j + 1 + ' / 5' : j + 1 + ' / 15'],
      [
        mode === 3 ? 'Signal' : 'Match',
        mode === 3 ? names[j] : mode === 2 ? b + ' – ' + RNA[j] : key + ' – ' + b,
      ],
    ])
  }
  function helix() {
    const group3 = group(root)
    let count = mode === 1 ? 4 : mode === 2 ? 3 : 2
    st.reset(0.04, 0.03, mode === 1 ? 9.3 : 7.9)
    group3.rotation.z = mode === 0 ? -0.43 : -0.14
    const rails = [blue, '#fa96b7', mode === 1 ? gold : purple, gold].slice(0, count).map((col, k) =>
      Array.from({ length: N }, (_, j) => {
        const b = [letters, template, mode === 1 ? template : RNA, letters][k][j]
        return {
          node: sphere(group3, V(), 0.157, col, null, 12),
          bridge: rod(group3, V(), V(1, 0, 0), 0.077, col),
          base: rod(group3, V(), V(1, 0, 0), 0.114, bases[b]),
        }
      }),
    )
    let enzyme = mode === 2 ? sphere(group3, V(), [1.8, 0.65, 1.45], material(mint, 0.34)) : null
    sceneStep = (p) => {
      const step = (N + 5) * p - 2.5
      for (let k = 0; k < count; k++)
        for (let j = 0; j < N; j++) {
          const { node, base, bridge } = rails[k][j],
            a = (j * tau) / 10.5 + (mode === 0 ? p * tau : p * 1.15)
          const z = (7 - j) * 0.478,
            sign = k === 0 || k === 3 ? 1 : -1
          let sep = mode === 1 ? clamp((step - j + 2.5) / 3, 0, 1) : 0
          let open = mode === 2 ? Math.exp(-(((step - j) / 1.75) ** 2)) : 0
          let shift = (k === 0 || k === 2 ? -1 : 1) * sep * 1.75
          let r = 1.08 + (mode === 0 ? 0.19 : 0)
          let x = r * cos(a) * sign,
            d = r * sin(a) * sign
          if (mode === 1) {
            x = x * (1 - 0.52 * sep) - (k === 0 || k === 2 ? 1 : -1) * 0.34 * sep * sign
            d *= 1 - 0.2 * sep
          }
          let P = V(x + shift + open * sign * 0.64, z, d),
            B = V(shift + open * sign * 0.66 + x * 0.045, z, 0.045 * d)
          if (mode === 2 && k === 2) {
            let m = Math.min(1, Math.max(0, (step - j) * 0.64))
            P = V(1.45 + m * 0.84 + 0.12 * cos(a), z, 0.89)
            B = V(1.01 + m * 0.79, z, 0.8)
          }
          node.position.copy(P)
          node.visible = base.visible = k < 2 || step > j + 0.5
          moveRod(base, P, B)
          bridge.visible = node.visible && j > 0
          if (j) moveRod(bridge, P, rails[k][j - 1].node.position)
          node.scale.setScalar(Math.floor(p * 15) === j ? 0.207 : 0.157)
        }
      if (enzyme) {
        enzyme.visible = step >= -1 && step <= N
        enzyme.position.y = (7 - step) * 0.478
      }
    }
  }
  function translation() {
    st.reset(-0.15, 0.11, 8.4)
    const rail = group(root),
      rib = group(root),
      chain = group(root),
      carrier = group(root)
    for (let i = 0; i < 15; i++) {
      let x = (i - 7) * 0.435
      sphere(rail, V(x, -0.64, 0), 0.14, purple)
      if (i) rod(rail, V(x, -0.64, 0), V(x - 0.435, -0.64, 0), 0.056, purple)
      rod(rail, V(x, -0.64, 0), V(x, -0.24, 0), 0.12, bases[RNA[i]])
    }
    sphere(rib, V(0, -0.12, -0.23), [1.14, 0.97, 0.8], material(blue, 0.44))
    sphere(rib, V(0, -1.02, 0), [0.93, 0.42, 0.71], material(mint, 0.56))
    const beads = []
    for (let i = 0; i < 4; i++) {
      let pos = V(-0.45 - 1.03 * (i / 3), 1 + i * 0.49, 0.25 * sin(i))
      let node = group(chain)
      beads.push(node)
      sphere(node, pos, 0.262, [red, gold, mint, blue][i])
      if (i)
        rod(
          node,
          pos,
          V(-0.45 - 1.03 * ((i - 1) / 3), 1 + (i - 1) * 0.49, 0.25 * sin(i - 1)),
          0.08,
          '#e1fff6',
        )
    }
    rod(carrier, V(-0.4, 0.13, 0), V(0.4, 0.13, 0), 0.078, gold)
    rod(carrier, V(0, 0.13, 0), V(0.19, 1.14, 0), 0.09, gold)
    sphere(carrier, V(0.19, 1.14, 0), 0.22, gold)
    sceneStep = (p) => {
      const step = Math.min(4.999, p * 5),
        j = Math.floor(step),
        k = step - j
      rib.position.x = -2.61 + (j + clamp((k - 0.8) * 5, 0, 1) * (j < 4 ? 1 : 0)) * 1.305
      carrier.visible = j < 4
      carrier.position.set(rib.position.x, 0.9 * Math.abs(k - 0.6), 0.4)
      chain.position.set(rib.position.x, j === 4 ? k * 0.87 : 0, 0)
      beads.forEach((b, i) => {
        b.visible = i <= j
      })
    }
  }
  set(0)
  st.animate((dt) => clock.step(dt))
}
