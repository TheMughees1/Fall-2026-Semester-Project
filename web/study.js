import {
  $,
  all,
  ico,
  btn,
  field,
  input,
  select,
  tabs,
  empty,
  on,
  val,
  esc,
  python,
  post,
  state,
  notice,
  save,
  csv,
  textFile,
  canvasBlob,
  must,
  errorBox,
  busy,
  go,
  pct,
} from './ui.js'
import { localStudy } from './analysis.js'
import { math } from './math.js'
import { notes } from './pdf.js'
export const physics = `Force is a push or pull that can change the motion of an object.
Acceleration is the rate of change of velocity with time.
Mass is a measure of the inertia of an object.
Net force: F = m * a
Momentum is the product of mass and velocity.
Momentum: p = m * v
Kinetic energy is the energy of a moving body.
Kinetic energy: K = 0.5 * m * v^2
Doubling the speed multiplies kinetic energy by four.
Potential energy depends on height in a uniform gravitational field.
Potential energy: U = m * g * h
Power is the rate at which work is done.
Average power: P = W / t
Friction opposes relative motion between surfaces.`
function questions(items) {
  let answers = [],
    cur = 0
  const dst = $('#result')
  const full = () =>
    items
      .map(
        (it, i) =>
          i + 1 + '. ' + it.question + '\n' + it.choices.map((v, j) => 'ABCD'[j] + '. ' + v).join('\n'),
      )
      .join('\n\n')
  function paint() {
    const item = items[cur],
      picked = answers[cur],
      score = answers.filter((s, i) => s === items[i].answer).length
    dst.innerHTML = `<div class="spread"><span class="tag">Question ${cur + 1} of ${items.length}</span><strong>${score} correct · ${answers.filter(Boolean).length} answered</strong></div>
  <div class="meter" style="margin:18px 0 24px"><span style="width:${pct(answers.filter(Boolean).length / items.length)}"></span></div>
  <h3 dir="auto">${esc(item.question)}</h3>
  ${item.choices.map((v, i) => btn('choice' + i, `<span class="tag">${'ABCD'[i]}</span> ${esc(v)}`, '', 'option ' + (picked ? (v === item.answer ? 'correct' : picked === v ? 'wrong' : '') : ''), `data-choice="${i}"`)).join('')}
  ${picked ? `<div class="answer"><b class="${picked === item.answer ? 'good' : 'error'}">${picked === item.answer ? 'Correct' : 'Answer · ' + esc(item.answer)}</b><p dir="auto">${esc(item.source)}</p></div>` : ''}
  <div class="actions">${cur ? btn('prev', 'Back', 'ChevronLeft') : ''}${btn('next', cur + 1 === items.length ? 'Finish quiz' : 'Next question', 'ArrowRight', 'primary push')}</div>
  <hr class="divider"><div class="row">${btn('sheet', 'Questions TXT', 'Download')}${btn('key', 'Answer key CSV', 'Download')}</div>`
    all('[data-choice]').forEach(
      (b) =>
        (b.onclick = () => {
          if (!picked) {
            answers[cur] = item.choices[b.dataset.choice]
            paint()
          }
        }),
    )
    on('prev', () => {
      cur--
      paint()
    })
    on('next', () => {
      if (!picked) return notice('Choose an answer first.')
      if (cur < items.length - 1) {
        cur++
        paint()
        return
      }
      dst.innerHTML = `<span class="kicker">Quiz complete</span><div class="big">${score} / ${items.length} · ${pct(score / items.length)}</div>
   <div class="actions">${btn('again', 'Retry', 'RotateCcw', 'primary')}${btn('review', 'Review', 'ListChecks')}${btn('key', 'Results CSV', 'Download')}</div>
   ${items.map((it, i) => `<div class="answer"><strong>${i + 1}. ${esc(it.answer)}</strong><p>${esc(it.source)}</p><small>Your answer · ${esc(answers[i])}</small></div>`).join('')}`
      on('again', () => {
        answers = []
        cur = 0
        paint()
      })
      on('review', () => {
        cur = 0
        paint()
      })
      exportKey()
    })
    on('sheet', () => textFile('Questions.txt', full()))
    exportKey()
  }
  function exportKey() {
    on('key', () =>
      csv('Quiz-results.csv', [
        ['Question', 'Answer', 'Your response', 'Evidence'],
        ...items.map((it, i) => [it.question, it.answer, answers[i] || '', it.source]),
      ]),
    )
  }
  paint()
}
function mindmap({ topic, branches }) {
  must(branches.length, 'Add more concepts to the notes or change the topic.')
  const dst = $('#result')
  dst.innerHTML = `<div class="spread"><h3>Concept map</h3><span class="tag">${branches.length} branches</span></div><p class="small" style="margin:12px 0">Select a branch for a sentence from your notes.</p><canvas id="map" class="map" width="1400"></canvas><div class="actions">${branches.map((v, i) => btn('node' + i, esc(v.key), '', 'soft mini', `data-node="${i}"`)).join('')}</div><div class="answer" dir="auto" id="evidence"></div><div class="row">${btn('imageMap', 'Download PNG', 'Download', 'primary')}${btn('txtMap', 'Outline TXT', 'Download')}</div>`
  const c = $('#map'),
    ctx = c.getContext('2d'),
    count = Math.ceil(branches.length / 2)
  c.height = Math.max(610, count * 222 + 80)
  const mid = c.height / 2
  let nodes = branches.map((v, i) => ({
    ...v,
    x: i < count ? 248 : 1152,
    y: (((i % count) + 0.5) * (c.height - 50)) / (i < count ? count : branches.length - count) + 25,
  }))
  function rect(x, y, w, h, color) {
    ctx.beginPath()
    ctx.roundRect(x - w / 2, y - h / 2, w, h, 30)
    ctx.fillStyle = color
    ctx.fill()
  }
  function label(text, x, y, sz, color, width) {
    ctx.font = 'bold ' + sz + 'px Arial'
    ctx.fillStyle = color
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, x, y, width)
  }
  function draw(active) {
    ctx.fillStyle = '#f6f7fe'
    ctx.fillRect(0, 0, c.width, c.height)
    for (let [i, { x, y }] of nodes.entries()) {
      const mx = x < 700 ? 498 : 902
      ctx.beginPath()
      ctx.moveTo(700, mid)
      ctx.bezierCurveTo(mx, mid, mx, y, x, y)
      ctx.strokeStyle = active === i ? '#6642ed' : '#b5b0d4'
      ctx.lineWidth = 7
      ctx.stroke()
    }
    rect(700, mid, 320, 144, '#593ae0')
    const center = topic.length > 14 ? topic.lastIndexOf(' ', Math.ceil(topic.length / 2) + 3) : -1
    if (center > 0) {
      label(topic.slice(0, center), 700, mid - 25, 38, '#fff', 280)
      label(topic.slice(center + 1), 700, mid + 25, 38, '#fff', 280)
    } else label(topic, 700, mid, 42, '#fff', 277)
    nodes.forEach(({ x, y, key, near }, i) => {
      if (i === active) rect(x, y, 436, 160, '#654ae5')
      rect(x, y, 424, 148, ['#e1dcff', '#cceaff', '#ffebc0', '#ffd9d9', '#c9f1e7'][i % 5])
      label(key, x, y - 21, 41, '#171f36', 380)
      label(near.join('  ·  '), x, y + 32, 29, '#384367', 396)
    })
    $('#evidence').textContent = branches[active].source
  }
  draw(0)
  all('[data-node]').forEach((b) => (b.onclick = () => draw(+b.dataset.node)))
  c.onclick = (e) => {
    let a = c.getBoundingClientRect()
    let i = nodes.findIndex(
      (n) =>
        Math.abs(n.x - ((e.clientX - a.left) * c.width) / a.width) < 220 &&
        Math.abs(n.y - ((e.clientY - a.top) * c.height) / a.height) < 78,
    )
    if (i >= 0) draw(i)
  }
  on('imageMap', async () => save('Mind-map.png', await canvasBlob(c)))
  on('txtMap', () =>
    textFile(
      'Mind-map.txt',
      topic +
        '\n\n' +
        branches.map((b) => b.key + ' — ' + b.near.join(', ') + '\n' + b.source).join('\n\n'),
    ),
  )
}
function cards(items) {
  let deck = [...items],
    i = 0,
    front = true,
    known = new Set()
  const dst = $('#result')
  function paint() {
    const card = deck[i]
    dst.innerHTML = `<div class="spread"><strong>Card ${i + 1} of ${deck.length}</strong><span class="tag">${known.size} / ${items.length} mastered</span></div>
   <div class="meter" style="margin:16px 0"><span style="width:${pct(known.size / items.length)}"></span></div>
   <button id="card" class="deck ${front ? '' : 'flipped'}"><span>${front ? 'QUESTION' : 'ANSWER'}</span><strong dir="auto">${esc(front ? card.front : card.back)}</strong><span class="small">${ico('RefreshCw', 15)} &nbsp; Tap to flip</span></button>
   <div class="actions">${btn('prev', 'Previous', 'ChevronLeft')}${btn('known', known.has(card) ? 'Unmark' : 'Mastered', 'Check', 'primary grow')}${btn('next', 'Next', 'ChevronRight')}</div>
   <div class="actions">${btn('shuffle', 'Shuffle', 'Shuffle')}${btn('wrong', 'Review remaining', 'RotateCcw')}${btn('full', 'All cards', 'Layers')}</div>
   <hr class="divider">${btn('export', 'Download flashcards CSV', 'Download')}`
    const move = (n) => {
      i = (n + deck.length) % deck.length
      front = true
      paint()
    }
    on('card', () => {
      front = !front
      paint()
    })
    on('prev', () => move(i - 1))
    on('next', () => move(i + 1))
    on('known', () => {
      if (known.has(card)) known.delete(card)
      else known.add(card)
      if (known.size === items.length) notice('All cards mastered.')
      move(i + 1)
    })
    on('shuffle', () => {
      for (let j = deck.length - 1; j > 0; j--) {
        const k = Math.floor(Math.random() * (j + 1))
        ;[deck[j], deck[k]] = [deck[k], deck[j]]
      }
      move(0)
    })
    on('wrong', () => {
      if (known.size === items.length) return notice('You have mastered the entire deck.')
      deck = items.filter((c) => !known.has(c))
      move(0)
    })
    on('full', () => {
      deck = [...items]
      move(0)
    })
    on('export', () =>
      csv('Flashcards.csv', [
        ['Question', 'Answer', 'Mastered', 'Source'],
        ...items.map((it) => [it.front, it.back, known.has(it) ? 'Yes' : 'No', it.source]),
      ]),
    )
  }
  paint()
}
function formulas(items) {
  const dst = $('#result')
  if (!items.length) {
    dst.innerHTML = empty(
      'Sigma',
      'No formula found',
      'Try an equation on its own line, such as Speed: v = d / t.',
    )
    return
  }
  dst.innerHTML = `<div class="spread"><h3>${items.length} formulas</h3>${btn('fcsv', 'Download CSV', 'Download')}</div>
 ${items.map((item, i) => `<div class="formula"><div class="spread"><span class="small">${esc(item.name || 'Formula ' + (i + 1))} · Line ${item.line}</span>${btn('open' + i, 'Solve', 'Calculator', 'mini', `data-formula="${i}"`)}</div><strong>${esc(item.formula)}</strong></div>`).join('')}`
  on('fcsv', () =>
    csv('Formulas.csv', [
      ['Name', 'Formula', 'Line'],
      ...items.map((it) => [it.name, it.formula, it.line]),
    ]),
  )
  all('[data-formula]').forEach(
    (el) =>
      (el.onclick = () => {
        state.equation = items[el.dataset.formula].formula
        go('solve')
      }),
  )
}
export function study(key) {
  const quiz = ['quiz', 'map'].includes(key)
  $('#modes').innerHTML = tabs(
    quiz
      ? [
          ['quiz', 'MCQs', 'ListChecks'],
          ['map', 'Mind map', 'Network'],
        ]
      : [
          ['formula', 'Formulas', 'Sigma'],
          ['solve', 'Equation solver', 'Calculator'],
          ['cards', 'Flashcards', 'Layers'],
        ],
    key,
  )
  if (key === 'solve') {
    math()
    return
  }
  let [action, icon, desc] = {
    quiz: [
      'Generate MCQs',
      'ListChecks',
      'Fill in the missing terms, then check each answer against your notes.',
    ],
    map: ['Build mind map', 'Network', 'Explore key terms and the ideas that appear alongside them.'],
    formula: [
      'Find formulas',
      'Sigma',
      'Put equations on separate lines. Select Solve to work through an equation.',
    ],
    cards: ['Create flashcards', 'Layers', 'Turn definitions and equations into a revision deck.'],
  }[key]
  const panel = $('#panel')
  panel.innerHTML = `<div class="cols"><section class="box flow"><div class="spread"><h3>Your notes</h3>${btn('example', 'Try physics notes', 'CirclePlay', 'soft')}</div>
 <div class="row">${btn('import', 'Import notes', 'FileUp')}<input type="file" id="file" hidden accept=".pdf,.txt,.docx,.md"><small>PDF · DOCX · TXT · MD</small></div>
 <textarea id="text" dir="auto" maxlength="200000" rows="11" aria-label="Study notes" placeholder="Paste your notes or try the sample above…">${esc(state.text)}</textarea>
 <div class="spread"><small id="words"></small>${btn('clear', 'Clear', 'Trash2', 'flat')}</div>
 <div class="row">${key === 'map' ? field('Main topic', input('topic', state.topic, 'maxlength="64" placeholder="Automatic"')) : ''}${key !== 'formula' ? field(key === 'map' ? 'Branches' : 'Maximum ' + (quiz ? 'questions' : 'cards'), input('quantity', key === 'map' ? 6 : 8, `type="number" min="1" max="${key === 'map' ? 8 : 40}"`)) : ''}</div>
 ${errorBox}${btn('make', action, icon, 'primary stretch')}<p class="small">Questions and answers use the source wording. Longer notes give a wider selection.</p></section>
 <section id="result" class="box" aria-live="polite">${empty(icon, action, desc)}</section></div>`
  const txt = $('#text'),
    dst = $('#result')
  function update() {
    state.text = txt.value
    $('#words').textContent = (state.text.trim() ? state.text.trim().split(/\s+/).length : 0) + ' words'
  }
  update()
  txt.oninput = update
  on('topic', (e) => (state.topic = e.target.value), 'input')
  on('example', () => {
    txt.value = physics
    state.topic = 'Mechanics'
    if ($('#topic')) $('#topic').value = state.topic
    update()
  })
  on('clear', () => {
    txt.value = ''
    state.topic = ''
    if ($('#topic')) $('#topic').value = ''
    update()
    dst.innerHTML = empty(icon, action, desc)
  })
  on('import', () => $('#file').click())
  on(
    'file',
    (e) => {
      let f = e.target.files[0]
      if (!f) return
      e.target.value = ''
      busy('#import', async () => {
        let text = await notes(f)
        must(
          text.trim() && text.length <= 200000,
          'Use nonempty notes up to 200,000 characters. For scanned PDFs, use PDF tools → OCR.',
        )
        if (!txt.isConnected) return
        txt.value = text
        update()
      })
    },
    'change',
  )
  on('make', () =>
    busy('#make', async () => {
      const max = $('#quantity')
      must(!max || (max.value && max.reportValidity()), 'Choose a valid number.')
      must(txt.value.trim(), 'Paste or import notes first.')
      let route = quiz ? key : 'study',
        params = {
          text: txt.value,
          count: Number(max?.value || 8),
          topic: state.topic,
          seed: Date.now(),
        }
      const result = python ? await post(route, params) : localStudy(route, params)
      if (!dst.isConnected) return
      if (key === 'quiz') questions(result.items)
      if (key === 'map') mindmap(result)
      if (key === 'cards') cards(result.cards)
      if (key === 'formula') formulas(result.formulas)
      if (innerWidth < 890) dst.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }),
  )
}
