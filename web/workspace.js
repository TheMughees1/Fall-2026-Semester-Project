import { $, all, ico, esc, on } from './ui.js'
import { shot } from './cosmos-view'
import { banner } from './globe'
const docItems = [
  ['edit', 'PDF editor', 'FilePenLine', 'Change a text line, add notes, highlight or draw on a page.'],
  [
    'scan',
    'Document scanner',
    'ScanLine',
    'Use your camera or photos. Straighten corners and assemble a PDF.',
  ],
  [
    'enhance',
    'Quality enhancer',
    'WandSparkles',
    'Clean shadows, sharpen faded text and compare the result.',
  ],
  ['sign', 'Sign PDF', 'Signature', 'Draw a signature or place a signature image.'],
  ['redact', 'Redact PDF', 'Eraser', 'Mask sensitive areas in a fresh, flattened copy.'],
  ['compare', 'Compare PDFs', 'Columns2', 'See changed pixels and inspect pages side by side.'],
]
export { docItems }
const key = 'sightline8.'
function read(k) {
  try {
    const v = JSON.parse(localStorage.getItem(key + k) || '[]')
    return Array.isArray(v) ? v : []
  } catch {
    return []
  }
}
function save(k, v) {
  try {
    localStorage.setItem(key + k, JSON.stringify(v))
  } catch {}
}
let stars = read('stars'),
  recent = read('recent')
export function remember(k) {
  if (k !== 'home' && k !== 'pdf' && k !== 'study' && k !== 'vision') {
    recent = [k, ...recent.filter((i) => i !== k)].slice(0, 12)
    save('recent', recent)
  }
}
export function contacts() {
  return `<div class="contact"><b>${ico('Code2', 16)} Developer contact</b><a href="https://wa.me/923116254740" target="_blank" rel="noopener noreferrer">${ico('MessageCircle', 16)} WhatsApp · 03116254740</a><a href="mailto:muhammadbhatti417@gmail.com">${ico('Mail', 16)} muhammadbhatti417@gmail.com</a></div>`
}
const scanner = () => `<svg class="paperScene" viewBox="0 0 680 340" aria-hidden="true"><defs>
<linearGradient id="plate" x2="1" y2="1"><stop stop-color="#e3ffff"/><stop offset=".5" stop-color="#52c6ff"/><stop offset="1" stop-color="#4669ff"/></linearGradient>
<linearGradient id="glass" x2="1" y2=".8"><stop stop-color="#5c6afa" stop-opacity=".22"/><stop offset=".6" stop-color="#3dcfff" stop-opacity=".33"/><stop offset="1" stop-color="#2847e5" stop-opacity=".6"/></linearGradient>
<linearGradient id="sheet" x2=".62" y2="1"><stop stop-color="#fff"/><stop offset=".66" stop-color="#e5f4ff"/><stop offset="1" stop-color="#9ab5ff"/></linearGradient>
<linearGradient id="light" x2="0" y2="1"><stop stop-color="#40ffff" stop-opacity="0"/><stop offset="1" stop-color="#29f7ec" stop-opacity=".75"/></linearGradient>
<filter id="lightBlur" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="6"/></filter>
<g id="page"><path d="M3 12Q3 0 16 0H206L254 46V309Q254 322 240 322H16Q3 322 3 308Z" fill="url(#sheet)" stroke="#f0fbff" stroke-width="2"/>
<path d="M206 0V34Q206 47 219 47H254" fill="#94aeeb"/><rect x="27" y="40" rx="4" width="116" height="16" fill="#283c82"/>
<path d="M28 79H219M28 94H190M28 109H207M28 244H215M28 260H137M28 276H194" fill="none" stroke="#7593d4" stroke-width="6" stroke-linecap="round"/>
<rect x="27" y="132" width="200" height="89" rx="8" fill="#d5e1ff"/>
<path d="M38 207L85 172L116 191L148 151L190 165L217 141V207Z" fill="#839aff"/>
<path d="M39 209L78 185L118 200L152 179L182 191L217 157V209Z" fill="#395edf"/>
</g></defs>
<g fill="none" stroke="#9ab9ff" opacity=".2" stroke-dasharray="3 7"><ellipse cx="365" cy="184" rx="317" ry="98" transform="rotate(-12 365 184)"/><ellipse cx="365" cy="181" rx="303" ry="119" transform="rotate(16 365 181)"/></g>
<ellipse cx="348" cy="232" rx="168" ry="73" fill="#12259c" filter="url(#lightBlur)"/>
<g transform="matrix(.91 .31 -.73 .45 355 87)">
<rect x="-28" y="-23" width="312" height="371" rx="28" fill="#12258a" stroke="#6d78fd" stroke-width="5"/>
<rect x="-36" y="-32" width="312" height="371" rx="24" fill="url(#glass)" stroke="url(#plate)" stroke-width="3"/>
</g>
<g class="paper-float">
<g transform="matrix(.91 .31 -.73 .45 355 63)"><use href="#page" opacity=".42"/></g>
<g transform="matrix(.91 .31 -.73 .45 355 44)"><use href="#page"/></g>
<g transform="matrix(.91 .31 -.73 .45 355 17)">
<rect x="-22" y="-9" width="296" height="350" rx="22" fill="url(#glass)" stroke="url(#plate)" stroke-width="2"/>
<path d="M-22 39V9Q-22 -9 -4 -9H36M218 -9H257Q274 -9 274 8V47M274 288V322Q274 341 254 341H216M27 341H-3Q-22 341 -22 322V287" stroke="#8dffff" stroke-width="6" fill="none" stroke-linecap="round"/>
<g class="scan-ray"><rect x="-20" y="91" width="292" height="79" fill="url(#light)"/><path d="M-39 170H292" stroke="#00fffa" stroke-width="14" filter="url(#lightBlur)"/><path d="M-39 170H292" stroke="#cff" stroke-width="5" stroke-linecap="round"/></g></g>
<g transform="translate(435 86) rotate(12)"><rect width="99" height="55" rx="14" y="5" fill="#aa225b"/><rect width="99" height="55" rx="14" fill="#ff536c" stroke="#ffa6ae" stroke-width="2"/><text x="49" y="38" text-anchor="middle" font-family="Space" font-size="31" font-weight="700" fill="white">PDF</text></g></g>
<g fill="#93ffff"><path d="M152 64l4 14 14 4-14 4-4 14-4-14-14-4 14-4ZM557 223l3 12 12 3-12 3-3 12-3-12-12-3 12-3Z"/><circle cx="525" cy="45" r="3"/><circle cx="126" cy="234" r="4"/></g></svg>`
const thumb = (k) => 'data:image/webp;base64,' + document.getElementById('data-lab-' + k).textContent
const subjects = [
  ['physics', 'Physics simulator'],
  ['cell', 'Cell explorer'],
  ['periodic', '3D periodic table'],
  ['molecule', 'Molecular builder'],
  ['anatomy', 'Human anatomy'],
  ['circuit', 'Circuit simulator'],
  ['math', 'Mathematics visualizer'],
  ['dna', 'DNA explorer'],
]
const slides = [
  [
    'Documents',
    'Document studio',
    'Edit a PDF, turn a photo into a clean scan or convert your notes to Word.',
    'Open PDF editor',
    'pdf/edit',
    'Scan a document',
    'pdf/scan',
    'FilePenLine',
    'ScanLine',
  ],
  [
    'Space',
    'Beyond the Sun',
    'Follow Voyager through the Milky Way. Explore a catalogue of 109,401 stars.',
    'Watch the film',
    'cosmos',
    'Explore science',
    'labs',
    'Play',
    'FlaskConical',
  ],
  [
    'Science',
    'Virtual laboratory',
    'Build circuits, explore the human body and experiment in eight interactive labs.',
    'Open all labs',
    'labs',
    'Explore DNA',
    'labs/dna',
    'FlaskConical',
    'Dna',
  ],
  [
    'Aviation',
    'Flight tracker',
    'Explore aircraft on a 3D globe, find a flight and inspect its track.',
    'Explore flights',
    'flights',
    'Explore space',
    'cosmos',
    'Plane',
    'Orbit',
  ],
]
function hero(i = 0) {
  const [topic, name, copy, act, to, second, next, ic, ic2] = slides[i]
  const picture = [
    scanner,
    () => `<img class="astral" src="${shot(-1)}" alt="">`,
    () => `<img class="labPicture" src="${thumb('cell')}" alt="">`,
    () => '<canvas id="heroEarth"></canvas>',
  ][i]()
  return `<div class="heroPic">${picture}</div><div class="mastcopy"><div class="hlabel"><i></i>SIGHTLINE &nbsp; / &nbsp; ${topic.toUpperCase()}</div><h1>${name}</h1><p>${copy}</p><div class="heroacts"><button data-to="${to}">${ico(ic, 18)}${act}</button><button data-to="${next}">${ico(ic2, 18)}${second}</button></div></div>
 <div class="slidepicker">${slides.map(([t], k) => `<button data-slide="${k}" title="${t}" aria-label="${t}" aria-pressed="${k === i}"></button>`).join('')}</div><div class="slidenav"><button aria-label="Previous slide" data-slide="${(i + 3) % 4}">${ico('ChevronLeft', 18)}</button><button aria-label="Next slide" data-slide="${(i + 1) % 4}">${ico('ChevronRight', 18)}</button></div>`
}
const quick = ['edit', 'pdf_word', 'scan', 'enhance', 'sign', 'merge', 'compress', 'ocr']
function shortcuts(tools) {
  return `<div class="quickBar">${quick
    .map((id, i) => {
      const t = tools.find((o) => o[0] === id)
      return `<button class="ink${i}" data-to="pdf/${id}"><i>${ico(t[2], 23)}</i><b>${['Edit PDF', 'PDF to Word', 'Scanner', 'Enhance', 'Sign PDF', 'Merge', 'Compress', 'OCR'][i]}</b></button>`
    })
    .join('')}</div>`
}
function star(k, name) {
  return `<button class="starpin" data-pin="${k}" aria-pressed="${stars.includes(k)}" aria-label="Favourite ${esc(name)}" title="Favourite">${ico('Star', 17)}</button>`
}
function row(t, i) {
  let [k, title, icon, desc] = t
  return `<div class="paperlink ink${i % 8}"><button data-to="${k}"><i>${ico(icon, 21)}</i><span><b>${esc(title)}</b><small>${esc(desc || '')}</small></span></button>${star(k, title)}</div>`
}
function pins(parent, refresh) {
  parent.addEventListener('click', (e) => {
    let b = e.target.closest('[data-pin]')
    if (!b) return
    let k = b.dataset.pin
    stars = stars.includes(k) ? stars.filter((x) => x !== k) : [k, ...stars]
    save('stars', stars)
    b.setAttribute('aria-pressed', stars.includes(k))
    refresh()
  })
}
function finder(label) {
  return `<label class="search">${ico('Search', 18)}<input id="search" type="search" aria-label="${label}" placeholder="${label}"><kbd>/</kbd></label>`
}
function listing(allTools, section) {
  return allTools.map(([id, name, icon, detail]) => [section + '/' + id, name, icon, detail])
}
export function dashboard(root, modules, tools) {
  let filter = 0
  const catalog = [
    ...modules.map(([id, title, sub, icon, g, h]) => [id, title, icon, sub, h]),
    ...listing(tools, 'pdf'),
    ...subjects.map(([k, n]) => ['labs/' + k, n, 'FlaskConical', 'Science laboratory']),
    ['solve', 'Equation solver', 'Calculator', 'Work through an equation.'],
    ['image', 'Image generator', 'Image', 'Create an image from a prompt.'],
  ]
  root.innerHTML = `<div class="desk"><div class="deskTitle"><h2>Workspace</h2>${finder('Search all tools')}</div><section id="mast" class="mast"></section><div id="quick"><div class="deskTitle"><h2>Quick tools</h2><button data-to="pdf" class="viewall">All PDF tools ${ico('ArrowRight', 16)}</button></div>${shortcuts(tools)}</div>
 <div class="deskTitle"><h2 id="toolHead">Explore</h2><div class="shelf">${['All tools', 'Favourites', 'Recent'].map((x, i) => `<button data-filter="${i}" aria-pressed="${!i}">${x}</button>`).join('')}</div></div><div id="deskc" class="waGrid"></div></div>`
  const mast = $('#mast')
  function slide(i) {
    mast.innerHTML = hero(i)
    mast.dataset.index = i
    if ($('#heroEarth')) banner($('#heroEarth')).catch(() => {})
  }
  slide(0)
  mast.onclick = (e) => {
    const b = e.target.closest('[data-slide]')
    if (b) slide(+b.dataset.slide)
  }
  const grid = $('#deskc')
  function show() {
    const q = $('#search').value.trim().toLowerCase()
    mast.hidden = $('#quick').hidden = !!q
    $('#toolHead').textContent = q ? 'Results' : 'Explore'
    let main = !filter && !q
    grid.className = main ? 'waGrid' : 'linkGrid'
    let list = (
      filter
        ? (filter === 1 ? stars : recent).map((k) => catalog.find((x) => x[0] === k)).filter(Boolean)
        : catalog
    ).filter((z) => q.split(/\s+/).every((word) => z.join(' ').toLowerCase().includes(word)))
    grid.innerHTML = main
      ? [7, 8, 6, 2, 0, 1, 3, 4, 5]
          .map((n, i) => {
            const [k, name, desc, ic] = modules[n]
            let media =
              n === 7
                ? `<img src="${shot(-1)}" alt="">`
                : n === 6
                  ? '<canvas id="planet"></canvas><div class="airtrail">' + ico('Plane', 32) + '</div>'
                  : n === 8
                    ? `<img class="labDn" src="${thumb('dna')}" alt=""><img class="labCe" src="${thumb('cell')}" alt="">`
                    : `<span class="art" style="--pos:${(n % 3) * 50}% ${n > 2 ? 100 : 0}%"></span>`
            return `<div class="appTile"><button data-to="${k}"><div class="tileMedia media-${k}">${media}</div><div class="tileInfo"><b>${name}</b><small>${desc}</small>${ico('ArrowUpRight', 19)}</div></button>${star(k, name)}</div>`
          })
          .join('')
      : list.map(row).join('') ||
        `<p class="noHits">${q ? 'No results. Try “Word” or “scan”.' : filter === 1 ? 'Use the star on a tool to add it here.' : 'Open a tool to see it here.'}</p>`
    if ($('#planet')) banner($('#planet')).catch(() => {})
  }
  on('search', show, 'input')
  all('[data-filter]').forEach(
    (b) =>
      (b.onclick = () => {
        filter = +b.dataset.filter
        all('[data-filter]').forEach((x) => x.setAttribute('aria-pressed', x === b))
        show()
      }),
  )
  pins(grid, () => {
    if (filter === 1) show()
  })
  show()
}
export function documents(root, groups, tools) {
  let mode = -1
  root.innerHTML = `<div class="docdesk"><div class="pdhero"><div><small>DOCUMENT STUDIO &nbsp; / &nbsp; ${tools.length} TOOLS</small><h2>PDF workspace</h2><p>Choose a tool to get started. Downloads are saved as new files.</p></div>${scanner()}</div>
 <div class="picks">${[0, 8, 1, 2].map((i) => row(listing(tools, 'pdf')[i], i)).join('')}</div>
 <div class="deskTitle"><h2>All PDF tools</h2>${finder('Find a PDF tool')}</div><div class="pillFilters">${['All', ...groups.map((g) => g[0])].map((s, i) => `<button data-group="${i - 1}" aria-pressed="${i === 0}">${s}</button>`).join('')}</div><div id="pdlist"></div></div>`
  function show() {
    let q = $('#search').value.toLowerCase().trim()
    $('#pdlist').innerHTML =
      groups
        .map(([group, list], i) => {
          if (mode !== -1 && mode !== i) return ''
          const items = listing(list, 'pdf').filter((t) =>
            q.split(/\s+/).every((word) => t.join(' ').toLowerCase().includes(word)),
          )
          return items.length
            ? `<section class="pdgroup"><h3>${group}</h3><div class="linkGrid">${items.map(row).join('')}</div></section>`
            : ''
        })
        .join('') || '<p class="noHits">No tools match. Try clearing your category or search.</p>'
  }
  on('search', show, 'input')
  all('[data-group]').forEach(
    (b) =>
      (b.onclick = () => {
        mode = +b.dataset.group
        all('[data-group]').forEach((x) => x.setAttribute('aria-pressed', x === b))
        show()
      }),
  )
  pins($('.docdesk'), () =>
    all('[data-pin]').forEach((x) => x.setAttribute('aria-pressed', stars.includes(x.dataset.pin))),
  )
  show()
}
