import { $, button, bind, ico, esc, setup, save } from './kit'
import { go, data, onExit, modal, notice, python, fromB64, post, busy, csv } from '../ui'
import { cells } from './cell'
import { dna } from './dna'
import { periodic } from './periodic'
import { molecules } from './molecules'
import { anatomy } from './anatomy'
import { circuits } from './circuits'
import { physics } from './physics'
import { mathematics } from './math'

const cards = [
  ['physics', 'Physics Simulator', 'Mechanics and fields', 'Magnet', 'Physics', physics, '#ffc16b'],
  ['dna', 'DNA Explorer', 'From helix to protein', 'Dna', 'Biology', dna, '#62e8bc'],
  ['periodic', '3D Periodic Table', 'Properties of 118 elements', 'Atom', 'Chemistry', periodic, '#90cdff'],
  ['cell', 'Cell Explorer', 'Plant and animal cells', 'Microscope', 'Biology', cells, '#c9a5ff'],
  [
    'math',
    'Mathematics Visualizer',
    'Calculus, vectors and 3D graphs',
    'ChartSpline',
    'Math',
    mathematics,
    '#7ed8ff',
  ],
  [
    'circuit',
    'Circuit Simulator',
    'Build a working DC circuit',
    'CircuitBoard',
    'Physics',
    circuits,
    '#ffcd78',
  ],
  ['anatomy', '3D Human Anatomy', 'Four anatomical systems', 'HeartPulse', 'Biology', anatomy, '#ff9a98'],
  ['molecule', 'Molecular Builder', 'Assemble atoms and bonds', 'Boxes', 'Chemistry', molecules, '#7df2c9'],
]
const thumb = (k) => {
  const node = $('data-lab-' + k)
  return node ? '<img alt="" src="data:image/webp;base64,' + node.textContent + '">' : ''
}
export const feature = () =>
  `<button data-to="labs" class="lab-feature"><span class="lf-title"><small>${ico('FlaskConical', 15)} SCIENCE &nbsp; / &nbsp; 08 LABS</small><strong>Virtual Science Laboratory</strong><span>Run experiments, explore 3D models and save observations.</span></span><span class="lf-shapes">${thumb('dna') + thumb('cell') + thumb('molecule')}</span><span class="lf-open">Open labs ${ico('ArrowUpRight', 17)}</span></button>`
let teacher = false,
  filter = 'All labs',
  entries = []
const timeKey = 'sightline.notes.v7'
try {
  teacher = localStorage.getItem('sl.teacher') === 'yes'
  const x = JSON.parse(localStorage.getItem(timeKey) || '[]')
  if (Array.isArray(x))
    entries = x
      .filter(
        (e) =>
          typeof e.title === 'string' &&
          typeof e.img === 'string' &&
          e.img.startsWith('data:image/jpeg;base64,') &&
          e.img.length < 260000,
      )
      .slice(0, 25)
} catch {}
function persist() {
  try {
    localStorage.setItem(timeKey, JSON.stringify(entries))
    return true
  } catch {
    return false
  }
}
function snap() {
  const src = $('s-canvas'),
    c = document.createElement('canvas')
  c.width = 700
  c.height = Math.min(730, Math.round((src.height / src.width) * c.width))
  const g = c.getContext('2d')
  g.fillStyle = '#0e1d31'
  g.fillRect(0, 0, c.width, c.height)
  g.drawImage(src, 0, 0, c.width, c.height)
  return c.toDataURL('image/jpeg', 0.82)
}
function report(e, i, remove = false) {
  let pic = e.img.replace(/[^A-Za-z0-9/+:=,;]/g, '')
  return `<article class="s-entry"><h3>${i + 1} · ${esc(e.title)}</h3><small>${esc(e.date)}</small><p>${esc(e.subtitle)}</p>
 <img alt="Experiment snapshot" src="${pic}"><p>${esc(e.setup)}</p><strong>${esc(e.results)}</strong>
 <p>${esc(e.note)}</p><p><b>Question</b> &nbsp;${esc(e.question)}</p>${e.teacher ? '<p><b>Explanation</b> &nbsp;' + esc(e.answer) + '</p>' : ''}
 ${e.title === '3D Human Anatomy' ? '<p><small>Adapted from BodyParts3D © The Database Center for Life Science, Écorché by Charleeh and Z-Anatomy contributors. Simplified and recoloured under CC BY-SA 4.0 · https://creativecommons.org/licenses/by-sa/4.0/ · github.com/Charleeh/ecorche</small></p>' : ''}
 ${remove ? `<button data-remove="${i}" class="lab-b">Remove entry</button>` : ''}</article>`
}
function openBook() {
  modal(`<div class="s-book"><h2>Lab notebook</h2><p>Up to 25 entries on this browser. Export before closing Sightline. Restarting Python may change the address and open a fresh notebook.</p>
 ${entries.length ? `<div class="lab-inline">${button('s-book-export', 'Export report', 'Download', 'primary') + button('s-book-print', 'Print / PDF', 'Printer') + button('s-csv', 'CSV', 'Download') + (python ? button('s-docx', 'Word report', 'Download') + button('s-sheet', 'Blank worksheet', 'Download') : '')}</div>${entries.map((e, i) => report(e, i, true)).join('')}` : '<p>Open any experiment and choose Record to add its result and your observations.</p>'}</div>`)
  bind('s-csv', () =>
    csv('Sightline-Readings.csv', [
      ['Lab', 'View', 'Date', 'Setup', 'Readings', 'Observation', 'Question', 'Explanation'],
      ...entries.map((r) => [
        r.title,
        r.subtitle,
        r.date,
        r.setup,
        r.results,
        r.note,
        r.question,
        r.teacher ? r.answer : '',
      ]),
    ]),
  )
  for (const id of ['s-docx', 's-sheet'])
    bind(id, (e) =>
      busy(e.currentTarget, async () => {
        const worksheet = id === 's-sheet'
        const rows = worksheet
          ? entries.map(({ title, subtitle, setup, question }) => ({ title, subtitle, setup, question }))
          : entries
        const r = await post('lab-report', { entries: rows, worksheet })
        save(
          r.name,
          fromB64(r.b64),
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        )
      }),
    )
  bind('s-book-export', () => {
    let page = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Science notebook</title>
  <style>body{max-width:720px;margin:40px auto;font:16px/1.6 system-ui;color:#14233a;padding:0 24px}img{max-width:100%;max-height:320px;border-radius:12px}article{break-inside:avoid;padding:24px 0;border-top:2px solid #7ebead}p{white-space:pre-wrap}small{color:#596675}</style>
  <h1>Sightline · Science notebook</h1><p>Model observations from the Virtual Science Laboratory</p>${entries.map((e, i) => report(e, i)).join('')}</html>`
    save('Sightline-Notebook.html', page, 'text/html;charset=utf-8')
  })
  bind('s-book-print', () => {
    document.body.classList.add('book-print')
    window.print()
    setTimeout(() => document.body.classList.remove('book-print'), 500)
  })
  document.querySelectorAll('[data-remove]').forEach(
    (b) =>
      (b.onclick = () => {
        if (!b.dataset.confirm) {
          b.textContent = 'Confirm removal'
          b.dataset.confirm = '1'
          return
        }
        entries.splice(+b.dataset.remove, 1)
        persist()
        $('dialog').close()
        openBook()
      }),
  )
}
function record(card) {
  if (entries.length >= 25) {
    notice('Notebook full. Export it and remove an entry first.')
    openBook()
    return
  }
  let title = card[1],
    subtitle = $('s-caption').textContent
  let results = Array.from($('s-results').children)
    .map((el) => el.children[0].textContent + ' = ' + el.children[1].textContent)
    .join('  ·  ')
  let setup = Array.from($('s-panel').querySelectorAll('label'))
    .map((el) => {
      let s = el.querySelector('select'),
        inp = el.querySelector('input')
      if (s) return el.firstChild.textContent + ' ' + (s.selectedOptions[0]?.textContent || '')
      if (inp?.type === 'range')
        return inp.getAttribute('aria-label') + ' ' + el.querySelector('b').textContent
      return inp ? el.firstChild.textContent + ' = ' + inp.value : ''
    })
    .join(' · ')
  if (card[0] === 'circuit') setup += ' · ' + $('s-canvas').dataset.parts
  let shot = snap(),
    question = $('s-prompt').textContent,
    answer = $('s-answer').textContent
  modal(`<div class="s-book"><h2>Record observation</h2><p>${esc(subtitle)}</p><img src="${shot}" alt="Current view"><p>${esc(results)}</p>
 <label class="lab-select">What did you notice?<textarea id="s-note" rows="3" maxlength="900" placeholder="Prediction, result or question…"></textarea></label>
 <div class="lab-inline">${button('s-keep', 'Save to notebook', 'Check', 'primary') + button('s-png', 'Save image', 'Download')}</div></div>`)
  bind('s-png', () => {
    const c = $('s-canvas'),
      d = document.createElement('canvas')
    d.width = c.width
    d.height = c.height
    let g = d.getContext('2d')
    g.fillStyle = '#0d1930'
    g.fillRect(0, 0, d.width, d.height)
    const im = document.querySelector('.s-book img')
    g.drawImage(im, 0, 0, d.width, d.height)
    d.toBlob((blob) => save('Sightline-' + card[0] + '.png', blob))
  })
  bind('s-keep', () => {
    entries.push({
      date: new Date().toLocaleString(),
      title,
      subtitle,
      setup,
      results,
      img: shot,
      note: $('s-note').value,
      teacher,
      answer,
      question,
    })
    $('dialog').close()
    notice(persist() ? 'Saved to lab notebook.' : 'Saved for this session. Export to keep your notes.')
  })
}
function sources() {
  const docs = new TextDecoder().decode(data('lab-sources'))
  modal(
    `<div class="s-book"><h2>Models & sources</h2><p>Offline educational models. Quantities and geometry are simplified. Consult the notes below before using results for assessment.</p>${button('s-cite', 'Download credits', 'Download')}<pre>${esc(docs)}</pre></div>`,
  )
  bind('s-cite', () => save('Sightline-Science-Credits.txt', docs, 'text/plain;charset=utf-8'))
}
export function laboratory(key, solo = false) {
  const card = cards.find((x) => x[0] === key)
  document.body.classList.add('science-open')
  const life = setup(),
    root = $('panel')
  root.innerHTML = `<section class="science" id="s-science">
 <div class="lab-toolbar">
 <button id="s-all" class="lab-back">${ico(card || !solo ? 'ArrowLeft' : 'FlaskConical', 17)} ${card ? 'All labs' : solo ? 'Sightline' : 'Workspace'}</button>
 <div class="lab-inline">${button('s-teacher', 'Teacher mode', 'GraduationCap') + button('s-notes', 'Notebook', 'NotebookPen') + button('s-info', '', 'Info', 'sq')}</div></div>
 <div id="s-content"></div></section>`
  if (card || !solo) bind('s-all', () => go(card ? 'labs' : 'home'))
  else
    bind('s-all', () => {
      filter = 'All labs'
      gallery()
    })
  $('s-info').setAttribute('aria-label', 'Sources')
  $('s-info').title = 'Models and sources'
  bind('s-info', sources)
  bind('s-notes', openBook)
  function role() {
    $('s-science').classList.toggle('teach', teacher)
    $('s-teacher').classList.toggle('chosen', teacher)
    $('s-teacher').setAttribute('aria-pressed', teacher)
    if ($('s-role')) $('s-role').textContent = teacher ? 'Class discussion' : 'Try it yourself'
    if ($('s-reveal'))
      $('s-reveal').textContent = $('s-answer').hidden ? 'Reveal explanation' : 'Hide explanation'
    try {
      localStorage.setItem('sl.teacher', teacher ? 'yes' : 'no')
    } catch {}
  }
  bind('s-teacher', () => {
    teacher = !teacher
    role()
    notice(
      teacher
        ? 'Teacher mode · larger labels and discussion guides.'
        : 'Student mode · test your prediction.',
    )
  })
  function gallery() {
    const filters = ['All labs', 'Physics', 'Biology', 'Chemistry', 'Math']
    $('s-content').innerHTML =
      `<div class="lab-heading"><div><h1>Virtual Science Laboratory<span>.</span></h1>
    <p>Choose an experiment. Change one variable and see what happens.</p></div></div>
    <div class="lab-filters">${filters.map((k) => `<button data-subject="${k}" class="${filter === k ? 'act' : ''}">${k}</button>`).join('')}</div>
    <div class="lab-gallery">${cards
      .map(([k, title, sub, ic, group, fn, color], i) =>
        filter === 'All labs' || filter === group
          ? `<button class="lab-card" data-lab="${k}" style="--accent:${color}">
     <div class="lab-thumb">${thumb(k)}<span>${ico(ic, 15)} ${group}</span></div>
     <div class="lab-copy"><h3>${title}</h3><p>${sub}</p>${ico('ArrowUpRight', 18)}</div></button>`
          : '',
      )
      .join('')}</div>
     <p class="lab-foot">${ico('NotebookPen', 16)} Choose Record in any lab to save a snapshot, readings and notes.</p>`
    root.querySelectorAll('[data-subject]').forEach(
      (b) =>
        (b.onclick = () => {
          filter = b.dataset.subject
          gallery()
        }),
    )
    root.querySelectorAll('[data-lab]').forEach((b) => (b.onclick = () => go('labs/' + b.dataset.lab)))
  }
  function run() {
    $('s-content').innerHTML =
      `<div class="s-title"><div>${ico(card[3], 26)} <h1>${card[1]}</h1></div><div class="lab-inline">
   ${button('s-save', 'Record', 'Camera', 'primary') + button('s-full', '', 'Maximize', 'sq')}</div></div>
   <div class="s-tabs" id="s-tabs"></div>
   <div class="lab-body">
    <div class="lab-left">
     <section class="lab-stage">
      <div class="s-cap"><span id="s-caption"></span><small id="s-mode">${['physics', 'circuit'].includes(card[0]) ? 'SIMULATION' : 'INTERACTIVE'}</small></div>
      <div id="s-viewport"><canvas id="s-canvas" aria-label="${card[1]}"></canvas><div id="s-overlay"></div><div id="s-tools"></div></div>
      <div id="s-transport" hidden></div><small id="s-hint"></small></section>
     <div id="s-results"></div>
    </div>
    <aside class="lab-right"><div class="lab-label">${ico('SlidersHorizontal', 16)} Experiment controls</div><div id="s-panel"></div></aside>
   </div>
   <div id="s-extra"></div>
   <div class="lab-under"><div id="s-summary"></div><div id="s-question"><span class="lab-label">${ico('Lightbulb', 16)} <span id="s-role"></span></span><p id="s-prompt"></p>
   <button id="s-reveal">Reveal explanation</button><p id="s-answer" hidden></p><p class="s-teach-note">Ask for a prediction, compare two observations in the notebook, then explain the difference.</p></div></div>`
    bind('s-save', () => record(card))
    bind('s-reveal', (e) => {
      let a = $('s-answer')
      a.hidden = !a.hidden
      e.target.textContent = a.hidden ? 'Reveal explanation' : 'Hide explanation'
    })
    $('s-full').setAttribute('aria-label', 'Presentation view')
    $('s-full').title = 'Presentation view'
    async function full() {
      const state = document.body.classList.toggle('s-present')
      $('s-full').innerHTML = ico(state ? 'Minimize' : 'Maximize', 17)
      window.scrollTo(0, 0)
      try {
        if (state) await document.documentElement.requestFullscreen()
        else if (document.fullscreenElement) await document.exitFullscreen()
      } catch {}
    }
    bind('s-full', full)
    const escape = (e) => {
      if (
        e.key === 'Escape' &&
        !$('dialog').open &&
        document.body.classList.contains('s-present') &&
        !document.fullscreenElement
      )
        full()
    }
    const changed = () => {
      if (!document.fullscreenElement) {
        document.body.classList.remove('s-present')
        $('s-full').innerHTML = ico('Maximize', 17)
      }
    }
    document.addEventListener('fullscreenchange', changed)
    window.addEventListener('keydown', escape)
    life.exit(() => {
      document.removeEventListener('fullscreenchange', changed)
      window.removeEventListener('keydown', escape)
      if (document.body.classList.contains('s-present') && document.fullscreenElement)
        document.exitFullscreen().catch(() => {})
    })
    card[5](life)
  }
  onExit(() => {
    life.clean()
    document.body.classList.remove('science-open', 's-present', 'book-print')
  })
  if (card) run()
  else gallery()
  role()
  window.scrollTo(0, 0)
  if (solo) document.title = card ? 'Sightline · ' + card[1] : 'Sightline · Virtual Science Laboratory'
}
