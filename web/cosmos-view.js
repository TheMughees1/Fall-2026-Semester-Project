import { ico, esc } from './ui'
import { scenes, levels, duration, LY, heat, starInfo, solar, tint } from './astronomy'
const two = (n) => String(n).padStart(2, '0')
export const clock = (t) => Math.floor(t / 60) + ':' + two(Math.floor(t % 60))
export const icon = (key, svg, label, cls = '') =>
  `<button type="button" id="${key}" class="cc-icon ${cls}" aria-label="${label}" title="${label}">${ico(svg, 19)}</button>`
export const shot = (i) => 'data:image/webp;base64,' + document.getElementById('data-cc' + i).textContent
const mini = (s, i) =>
  `<button class="cc-mini" data-jump="${i}"><img src="${shot(i)}" alt=""><span><small>${two(i + 1)} &nbsp; / &nbsp; ${clock(s.start)}</small><b>${s.name}</b></span></button>`
const logo = `<svg viewBox="0 0 42 42" fill="none" width="39" height="39" aria-hidden="true"><ellipse transform="rotate(-34 21 21)" cx="21" cy="21" rx="22" ry="8" stroke="currentColor" stroke-width="1.4"/><path d="M22 2Q23 19 35 20Q23 22 20 39Q19 23 7 22Q19 20 22 2Z" fill="currentColor"/><circle cx="6.5" cy="15" r="1.65" fill="currentColor"/></svg>`
export function layout(solo) {
  return `<section id="cosmos" aria-label="Beyond the Sun" data-mode="cover">
 <canvas id="cc-stage" aria-label="Interactive three-dimensional space scene"></canvas><canvas id="cc-names" aria-hidden="true"></canvas>
 <div class="cc-wash"></div>
 <div class="cc-head">
  <div class="cc-logogroup">${solo ? '' : '<button class="cc-icon" id="cc-exit" data-to="home" title="Workspace" aria-label="Back to workspace">' + ico('ArrowLeft') + '</button>'}
  <button id="cc-title" class="cc-logo" aria-label="Cosmos title screen">${logo}<strong>Sightline</strong><span>COSMOS</span></button></div>
  <div class="cc-line">
    <button id="cc-intro" class="cc-chip">${ico('ArrowLeft', 16)} <span>Title screen</span></button>
    <button id="cc-lang" class="cc-chip" aria-label="Subtitle language" title="Switch subtitles">${ico('Captions', 18)} <span>EN</span></button>
    ${icon('cc-sound', 'Volume2', 'Mute film') + icon('cc-about', 'Info', 'Guide & credits') + icon('cc-full', 'Maximize', 'Full screen')}
  </div>
 </div>
 <div class="cc-cover">
   <div class="cc-copy"><div class="cc-kicker"><i></i> An interactive space film</div>
     <h1>Beyond<br><em>the Sun</em></h1>
     <p>A greeting in Urdu left Earth in 1977. Follow Voyager’s journey, then fly beyond it to the stars.</p>
     <div class="cc-line">
       <button class="cc-action" id="cc-start">${ico('Play', 17)} Play film <span>${clock(Math.ceil(duration))}</span></button>
       <button class="cc-action ghost" id="cc-explore">${ico('Orbit', 20)} Explore stars</button>
     </div>
   </div>
   <div class="cc-reel">
    <div class="cc-reelHead"><button id="cc-show">${ico('ListVideo', 18)} 14 chapters ${ico('ChevronRight', 15)}</button>
    <div class="cc-line">${icon('cc-left', 'ChevronLeft', 'Previous chapters') + icon('cc-right', 'ChevronRight', 'More chapters')}</div></div>
    <div id="cc-strip">${scenes.map(mini).join('')}</div>
   </div>
 </div>
 <div class="cc-cinema">
  <div id="cc-chapter"></div>
  <div id="cc-sub" dir="ltr"></div>
  <div class="cc-player">
    <div class="cc-track">
    <input type="range" min="0" max="${duration}" step=".01" id="cc-time" value="0" aria-label="Seek film">
    ${scenes
      .slice(1)
      .map((s) => `<i style="left:${(100 * s.start) / duration}%"></i>`)
      .join('')}
    </div>
    <div class="cc-split">
      <div class="cc-line">
      ${icon('cc-prev', 'SkipBack', 'Previous chapter') + icon('cc-play', 'Play', 'Play or pause', 'cc-play') + icon('cc-next', 'SkipForward', 'Next chapter')}
      <span id="cc-clock">0:00</span><span class="cc-total">/ &nbsp; ${clock(Math.ceil(duration))}</span>
      </div>
      <div class="cc-line">
      <button id="cc-rate" class="cc-icon" title="Playback speed">1×</button>
      <button id="cc-list" class="cc-chip" title="Chapters" aria-label="Chapters">${ico('ListVideo', 19)} <span>Chapters</span></button>
      <button id="cc-free" class="cc-chip" title="Explore stars" aria-label="Explore stars">${ico('Orbit', 20)} <span>Explore</span></button>
      </div>
    </div>
  </div>
 </div>
 <div class="cc-final">
   <div class="cc-kicker">14 &nbsp; / &nbsp; 14</div><h2>One small world.</h2>
   <div class="cc-line"><button class="cc-action" id="cc-replay">${ico('RotateCcw', 18)} Replay film</button><button class="cc-action ghost" id="cc-endExplore">${ico('Orbit', 18)} Explore stars</button></div>
 </div>
 <div class="cc-atlas">
   <div class="cc-finder">
     <button id="cc-find" class="cc-chip">${ico('Search', 17)} Find a star or planet</button>
     <button id="cc-resume" class="cc-chip">${ico('Play', 16)} <span>Play film</span></button>
   </div>
   <div id="cc-legend"><div class="cc-mapmode"></div><span></span></div>
   <div id="cc-reading" hidden></div>
   <div id="cc-zoom">
    ${icon('cc-plus', 'Plus', 'Zoom in')}${icon('cc-minus', 'Minus', 'Zoom out')}${icon('cc-reset', 'Crosshair', 'Reset view')}${icon('cc-tags', 'BookOpenText', 'Show or hide labels')}
   </div>
   <div class="cc-controls">
   <div id="cc-instruct">Drag to orbit &nbsp; · &nbsp; Scroll or pinch to zoom &nbsp; · &nbsp; Select a point to inspect</div>
   <div id="cc-levels">${levels.map(([n], i) => `<button data-level="${i}">${n}</button>`).join('')}</div>
   </div>
 </div>
 <div id="cc-load">Opening the star atlas…</div>
 <span id="cc-lite" hidden>Reduced graphics</span>
 <div id="cc-scrim" hidden></div><aside id="cc-drawer" role="dialog" aria-modal="true" hidden></aside>
 </section>`
}
export function menu(title, body) {
  return `<div class="cc-split"><h2>${title}</h2>${icon('cc-dismiss', 'X', 'Close')}</div>${body}`
}
export function chapterMenu() {
  return menu('Film chapters', `<div class="cc-menu">${scenes.map(mini).join('')}</div>`)
}
export function aboutMenu() {
  return menu(
    'Inside Cosmos',
    `<div class="cc-about">
 <h3>Beyond the Sun</h3>
 <p>A journey from Pakistan’s night sky to the edge of our galaxy. The Urdu greeting carried by both Voyager spacecraft is real. Voyager 1 follows its own trajectory. The film’s visits to other stars are imagined.</p>
 <h3>Control the film</h3>
 <p>Press Space to pause, ← or → to change chapters and F for full screen. Use CC to switch between English, Roman Urdu and no captions. The English voice and original score play locally.</p>
 <h3>Explore stars</h3>
 <p>Drag to orbit and scroll or pinch to zoom. Use the six scale buttons for longer journeys. Select a label or star, or search for the name, HIP or HYG number. The compact view uses stills if 3D graphics are unavailable.</p>
 <h3>The map behind the film</h3>
 <p>109,401 entries including our Sun. The HYG positions use catalogue distances. One light-year is the distance light travels in a year. B−V is a colour index. Lower values usually indicate hotter stars.</p>
 <p>Sizes, planetary separations, motion and colours are exaggerated. The close-ups, background sky, Oort Cloud and wider Milky Way are illustrations. This is an educational model.</p>
 <h3>Sources</h3>
 <p><a href="https://github.com/astronexus/HYG-Database/blob/main/hyg/README.md" rel="noopener noreferrer" target="_blank">HYG 4.1 · David Nash / Astronexus</a>, adapted under CC BY-SA 4.0. Earth maps from the Three.js examples. Inspired by Google Data Arts Team’s 100,000 Stars. Original scenes, writing and music for Sightline. Synthetic English narration.</p>
 <p><a href="https://science.nasa.gov/mission/voyager/golden-record-contents/greetings/" rel="noopener noreferrer" target="_blank">Read the Voyager greetings at NASA ↗</a></p>
 <button class="cc-action ghost" id="cc-references">${ico('Download', 16)} Sources & credits</button></div>`,
  )
}
const fmt = (n) => n?.toLocaleString('en-US', { maximumFractionDigits: 2 })
export const planetDetails = (b) => [
  ['From Sun', b.au + ' AU'],
  ['Orbit', b.period + ' yr'],
]
export const bodyIcon = ([r, g, b]) =>
  `<i style="--orb:rgb(${[r, g, b].map((x) => Math.round(x * 255)).join(',')})"></i>`
export function details(entry) {
  const planet = entry.k !== undefined,
    colour = planet ? [0.98, 0.76, 0.43] : tint(entry.ci)
  let extra = planet
    ? entry.info
    : starInfo[entry.name] ||
      (entry.dist < 1
        ? ''
        : `The light reaching us today left this star about ${fmt(entry.dist)} years ago. Its position on the map comes from the HYG catalogue.`)
  let temp = heat(entry.ci)
  let facts = planet
    ? planetDetails(entry)
    : [
        ['Distance', entry.i === 0 ? 'Our Sun' : fmt(entry.dist) + ' ly'],
        ['B−V', entry.ci == null ? '—' : entry.ci.toFixed(2)],
        ['Surface', temp ? '≈ ' + fmt(temp) + ' K' : 'Unknown'],
        ['Visual mag.', entry.mag.toFixed(1)],
      ]
  let meta = planet
    ? 'Planet ' + (entry.k + 1) + ' of 8'
    : `HYG ${entry.id} ${entry.hip ? ' · HIP ' + entry.hip : ''} ${entry.spect ? ' · ' + esc(entry.spect) : ''}`
  return `<div class="cc-split"><div class="cc-id">${meta}</div>${icon('cc-backmap', 'X', 'Return to map')}</div>
 <h3>${bodyIcon(colour)}${esc(entry.name)}</h3>
 <div class="cc-facts">${facts.map(([a, b]) => `<div><small>${a}</small><b>${b}</b></div>`).join('')}</div>
 <p>${extra}</p><button class="cc-chip" id="cc-return">${ico('ArrowLeft', 16)} Back to map</button>`
}
export function findMenu() {
  return menu(
    'Find a destination',
    `<input autofocus id="cc-query" type="search" autocomplete="off" placeholder="Try Sirius, Earth or HYG 70666" aria-label="Find by name, HIP or HYG number">
 <div class="cc-tabs" id="cc-filters">${['All', 'Planets', 'Cooler', 'Hotter'].map((x, i) => `<button data-filter="${i}" class="${i ? '' : 'active'}">${x}</button>`).join('')}</div>
 <p class="cc-note">461 named entries · Distances from our Sun</p><div class="cc-results" id="cc-results"></div>`,
  )
}
export function listing(cat, term, filter) {
  const q = term.toLowerCase().trim()
  const code = /^(?:hyg\s*)?(\d+)$/.exec(q)
  let list
  if (code) {
    const i = cat.ids.indexOf(Number(code[1]))
    list = i < 0 ? [] : [cat.get(i)]
  } else
    list = [...cat.named.slice(0, 1), ...solar, ...cat.named.slice(1)].filter((x) => {
      let label =
        x.name.toLowerCase() + (x.hip ? ' hip' + x.hip : '') + (x.con ? ' ' + x.con.toLowerCase() : '')
      return (
        label.includes(q.replace(/^hip\s*/, 'hip')) &&
        (!filter ||
          (filter === 1 && x.k !== undefined) ||
          (filter === 2 && x.ci != null && x.ci > 1) ||
          (filter === 3 && x.ci != null && x.ci < 0.25))
      )
    })
  return (
    list
      .map(
        (x) =>
          `<button data-pick="${x.k !== undefined ? 'p' + x.k : x.i}">${bodyIcon(x.k !== undefined ? [1, 0.72, 0.39] : tint(x.ci))}<strong>${esc(x.name)}</strong><span>${x.k !== undefined ? x.au + ' AU' : x.i ? fmt(x.dist) + ' ly' : 'Home star'}</span>${ico('ArrowUpRight', 14)}</button>`,
      )
      .join('') || '<p>No match. Try a shorter name or another filter.</p>'
  )
}
