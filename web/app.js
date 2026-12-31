import { dashboard, remember, contacts } from './workspace.js'
import { laboratory, feature } from './labs/index.js'
import { cosmos } from './cosmos.js'
import { shot } from './cosmos-view.js'
import { $, all, main, esc, ico, btn, modal, notice, python, go, reset, data, save, on } from './ui.js'
import { vision } from './vision.js'
import { pdf, groups, tools } from './pdf.js'
import { study } from './study.js'
import { creative } from './creative.js'
import { flights } from './flights.js'
import { banner } from './globe.js'
const modules = [
  [
    'sign',
    'Sign recognition',
    'Turn hand signs into text and speech.',
    'Hand',
    'vision',
    'gesture language camera transcript asl numbers',
  ],
  [
    'objects',
    'Object detection',
    'Identify and count objects in a scene.',
    'Scan',
    'vision',
    'camera photo boxes live confidence',
  ],
  [
    'chat',
    'AI studio',
    'Chat with AI and turn prompts into images.',
    'Sparkles',
    'chat',
    'creative tools image generator chatbot drawing research web sources tutor',
  ],
  [
    'quiz',
    'MCQs & mind maps',
    'Build a quiz or connect ideas from notes.',
    'Network',
    'study',
    'tests questions multiple choice map diagram',
  ],
  [
    'formula',
    'Math & flashcards',
    'Solve equations, find formulas and revise.',
    'Layers',
    'study',
    'study deck spaced review solve solver flashcards',
  ],
  ['pdf', 'PDF tools', 'Scan, edit, enhance and convert files.', 'Files', 'pdf', 'document tools'],
  [
    'flights',
    'Flight tracker',
    'Explore worldwide air traffic in 3D.',
    'Plane',
    'flights',
    'airplanes flights map radar ads-b pakistan airline live plane 3d airport replay globe search',
  ],
  [
    'cosmos',
    'Beyond the Sun',
    'Fly from Earth through the Milky Way.',
    'Orbit',
    'cosmos',
    'stars galaxy Milky Way space film tour solar system planets Urdu Voyager 3d astronomy sun sky',
  ],
  [
    'labs',
    'Virtual Science Laboratory',
    'Explore eight labs with live experiments',
    'FlaskConical',
    'labs',
    'chemistry periodic table 3d human anatomy circuit physics magnetism biology DNA cell molecule molecular builder math calculus teacher virtual lab atoms',
  ],
]
const nav = [
  ['home', 'Workspace', 'LayoutGrid'],
  ['labs', 'Science', 'FlaskConical'],
  ['cosmos', 'Cosmos', 'Orbit'],
  ['flights', 'Flights', 'Plane'],
  ['vision', 'Vision', 'Scan'],
  ['chat', 'AI studio', 'Sparkles'],
  ['study', 'Study', 'BookOpen'],
  ['solve', 'Solver', 'Calculator'],
  ['pdf', 'PDF tools', 'Files'],
]
function art(i) {
  return `<span class="art" style="--pos:${(i % 3) * 50}% ${i > 2 ? 100 : 0}%"></span>`
}
function card([id, name, sub, icon], i) {
  if (id === 'labs') return feature()
  if (id === 'cosmos')
    return `<button class="cosmic-hero" data-to="cosmos"><img src="${shot(-1)}" alt=""><span class="sky-badge">${ico('Orbit', 16)} Cosmos · 3D</span><strong>Beyond the Sun</strong><small>Follow Voyager into space and explore 109,401 stars.</small><span class="hero-open">${ico('Play', 14)} Watch & explore</span></button>`
  if (id === 'flights')
    return `<button class="sky-hero" data-to="flights">
  <span class="hero-text"><span class="sky-badge">${ico('Radio', 15)} Air traffic · 3D</span><strong>Flight tracker</strong><small>Follow aircraft across an interactive globe.</small></span>
  <span class="hero-open">Explore flights ${ico('ArrowUpRight', 16)}</span>
  <span class="hero-art"><canvas id="planet"></canvas>
  <svg viewBox="0 0 500 160" fill="none" aria-hidden="true"><path d="M5 125 Q175 110 290 17 T518 95" stroke="#b7eaff" stroke-width=".9" stroke-dasharray="3 4"/><path d="M95 132 Q219 135 350 60 T505 40" stroke="#ffe4a6" stroke-width="1.45"/><circle cx="95" cy="132" r="3.3" fill="#ffde8b"/><circle cx="355" cy="57" r="4" fill="#ffe8af"/><circle cx="355" cy="57" r="7.5" stroke="#ffe7b766"/><g transform="translate(229 105) rotate(71) scale(1.1)" fill="#fff7d7" stroke="#ffd685" stroke-width=".6"><path d="M0 -22 Q3 -22 3 -16 L3 -5 L19 5 L19 8 L3 4 L2 15 L7 19 L7 21 L0 19 L-7 21 L-7 19 L-2 15 L-3 4 L-19 8 L-19 5 L-3 -5 L-3 -16 Q-3 -22 0 -22Z"/></g></svg></span></button>`
  return `<button class="card" data-to="${id}">${art(i)}<span class="caption"><span><strong>${name}</strong><small>${sub}</small></span><i class="arrow">${ico('ArrowUpRight', 20)}</i></span></button>`
}
function home(section) {
  if (section === 'home') return dashboard(main, modules, tools)
  const title =
    section === 'home' ? 'Your workspace' : section === 'vision' ? 'Computer vision' : 'Study tools'
  const subtitle =
    section === 'home'
      ? 'Choose a tool to get started.'
      : section === 'vision'
        ? 'Use a photo or turn on the camera for a live demo.'
        : 'Start with your notes or try the sample physics lesson.'
  main.innerHTML = `<div class="heading"><div><h1>${title}<span class="period">.</span></h1><p>${subtitle}</p></div>
 ${section === 'home' ? `<label class="search">${ico('Search')}<input id="search" type="search" placeholder="Search tools" aria-label="Search tools"><kbd>/</kbd></label>` : ''}</div><div id="cards" class="grid"></div><div id="matches"></div>`
  function update(q = '') {
    const term = q.toLowerCase().trim()
    $('#cards').innerHTML = modules
      .map((m, i) =>
        (section === 'home' || m[4] === section) && m.join(' ').toLowerCase().includes(term)
          ? card(m, i)
          : '',
      )
      .join('')
    if ($('#planet')) banner($('#planet')).catch(() => {})
    const related = term ? tools.filter((t) => t.join(' ').toLowerCase().includes(term)) : []
    $('#matches').innerHTML = related.length
      ? `<h2>PDF tools</h2><div class="pdfgrid">${related.map(([id, title, icon]) => btn('link' + id, title, icon, 'tile', `data-to="pdf/${id}"`)).join('')}</div>`
      : $('#cards').childElementCount
        ? ''
        : `<div class="empty">No matches for “${esc(q)}”. Try “quiz” or “merge”.</div>`
  }
  update()
  on('search', (e) => update(e.target.value), 'input')
}
function render() {
  reset()
  let [key, op] = (location.hash.slice(1) || 'home').split('/')
  const alias = { map: 'quiz', solve: 'formula', cards: 'formula', image: 'chat' }
  let i = modules.findIndex((m) => m[0] === (alias[key] || key))
  if (i < 0 && !['home', 'study', 'vision'].includes(key)) key = 'home'
  document.body.dataset.route = key
  if (!op || /^[a-z_]+$/.test(op)) remember(key + (op ? '/' + op : ''))
  const active = key === 'solve' ? 'solve' : i < 0 ? key : modules[i][4]
  $('#nav').innerHTML = nav
    .map(([id, title, icon]) =>
      btn('nav-' + id, title, icon, id === active ? 'current' : '', `data-to="${id}"`),
    )
    .join('')
  $('#actions').innerHTML =
    btn(
      'theme',
      '',
      document.body.classList.contains('dark') ? 'Sun' : 'Moon',
      'icon',
      'aria-label="Toggle theme" title="Toggle theme"',
    ) + btn('help', '', 'CircleHelp', 'icon', 'aria-label="Help" title="Help"')
  on('theme', () => {
    let dark = document.body.classList.toggle('dark')
    $('#theme').innerHTML = ico(dark ? 'Sun' : 'Moon')
    try {
      localStorage.sightlineMode = dark ? 'dark' : 'light'
    } catch {}
  })
  on('help', help)
  if (i < 0) home(key)
  else {
    const [id, name, sub, icon] = modules[i]
    main.innerHTML = `<div class="detailhead"><button class="back" data-to="home">${ico('ArrowLeft', 17)} Workspace</button><div class="row"><h1>${name}</h1><div id="modes"></div></div></div><div id="panel"></div>`
    if (id === 'labs') laboratory(op)
    else if (id === 'cosmos') cosmos()
    else if (id === 'flights') flights()
    else if (i < 2) vision(id)
    else if (i === 2) creative(key)
    else if (i === 5) pdf(op)
    else study(key)
  }
  document.title = 'Sightline · ' + (i < 0 ? 'Workspace' : modules[i][1])
  $('#tail').innerHTML =
    `${contacts()}<span>${ico('ShieldCheck', 16)} ${python ? 'Local Python session' : flightToken.length === 48 ? 'Browser tools · Python flight service' : 'Portable HTML edition'}</span><button id="about">Sightline Atlas &nbsp; 8.0</button>`
  on('about', help)
  window.scrollTo(0, 0)
}
function help() {
  modal(`<h2>Using Sightline</h2><p>${python ? 'The Python server runs on this computer. Keep its terminal open.' : 'This portable edition runs in your browser. Use the Python edition for local AI services, OpenAI and richer Office conversions.'}</p>
 <h3>Science</h3><p>Choose one of eight labs. Try a question, change the controls and use Record to save a result. Your lab notebook stays on this browser. Export it before closing Sightline. The local address can change on restart.</p><h3>Cosmos</h3><p>Play Beyond the Sun with English or Roman Urdu captions. Choose Explore stars to browse the 3D map.</p><h3>Flight tracker</h3><p>Choose Flights in the top bar. Python and Windows launchers connect to live regional data. Opening the standalone HTML directly starts in recorded mode. Choose Connect live for global feed options.</p>
 <h3>Camera</h3><p>Allow access when you press Start camera. In a file viewer, save the HTML and open it in a recent Chrome or Edge browser. Try the sample photos if your device blocks the camera.</p>
 <h3>Document studio</h3><p>Open PDF tools to edit, sign and compare documents. Use the scanner with a camera or upload a photo. Check the four corners before you export. Use PDF to Word with OCR for scans. Keep originals and review recognised text.</p><h3>Study & PDF files</h3><p>Use up to 24 files and 32 MB per operation. Select smaller page ranges on mobile. Downloads are new copies. Review exports and keep your originals.</p>
 <h3>AI & privacy</h3><p>The camera, study tools and PDF search run on your device. OpenAI is optional and requires a key in the Python app. Only submit material you can share. Save your results before closing this tab.</p>
 ${btn('credits', 'Download credits', 'Download')}`)
  on('credits', () => save('Sightline-credits.txt', data('credits'), 'text/plain'))
}
document.addEventListener('click', (e) => {
  let b = e.target.closest('[data-to]')
  if (b) go(b.dataset.to)
})
document.addEventListener('keydown', (e) => {
  if (e.key === '/' && $('#search') && !e.target.matches('input,textarea,select') && !$('#dialog').open) {
    e.preventDefault()
    $('#search').focus()
  }
})
try {
  document.body.classList.toggle('dark', localStorage.sightlineMode === 'dark')
} catch {}
window.addEventListener('hashchange', render)
render()
