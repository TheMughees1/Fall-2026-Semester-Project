import { $, all, esc, ico, btn, modal, notice, on, python, post, data, onExit, csv } from './ui.js'
import { Globe, aircraftInspector } from './globe.js'
import {
  distance,
  clamp,
  airportData,
  historic,
  atTime,
  airlabsRows,
  fmtTime,
  fmtDate,
  ident,
  mergeFlights,
  currentFlight,
  hubCodes,
  getRoute,
} from './flight-data.js'
const json = (k) => JSON.parse(new TextDecoder().decode(data(k)))
const button = (id, name, icon, cls = '') => btn(id, name, icon, cls)
const round = (n) => Math.round(n).toLocaleString('en-US')
const ctrl = (id, icon, label, text = '') =>
  `<button class="map-button" type="button" title="${label}" id="${id}" aria-label="${label}">${ico(icon, 18)}${text}</button>`
const readSaved = () => {
  try {
    return new Set(JSON.parse(localStorage.getItem('sightline:planes') || '[]'))
  } catch {
    return new Set()
  }
}
const isBridge = typeof flightToken !== 'undefined' && /^[a-f0-9]{48}$/.test(flightToken)
const server = python || isBridge
const nowSec = () => Date.now() / 1000
const airportsBy = (list) =>
  Object.fromEntries(
    list.flatMap((a) => [
      [a.code, a],
      [a.icao, a],
    ]),
  )
async function api(params, signal) {
  if (python) return post('traffic', params)
  if (!isBridge) throw Error('Use the Python or Windows launcher to scan a region.')
  const r = await fetch('/api/traffic', {
    method: 'POST',
    body: JSON.stringify(params),
    signal,
    headers: { 'Content-Type': 'application/json', 'X-Sightline': flightToken },
  })
  const body = await r.json()
  if (!r.ok) throw Error(body.error || 'The flight service is unavailable.')
  return body
}
async function personalFeed(key, signal) {
  const req = await fetch('https://airlabs.co/api/v9/flights?api_key=' + encodeURIComponent(key), {
    referrerPolicy: 'no-referrer',
    credentials: 'omit',
    redirect: 'error',
    cache: 'no-store',
    signal,
  })
  if (req.status === 429) return { retry: 180, reason: 'AirLabs quota reached. Check your account.' }
  if (!req.ok) throw Error('AirLabs did not accept this request. Check the key or quota.')
  const v = await req.json()
  if (!Array.isArray(v.response))
    throw Error('AirLabs returned no feed. Check your account, allowance and key.')
  return { airlabs: v.response, now: nowSec() }
}
function routeUrl(call) {
  return 'https://api.adsbdb.com/v0/callsign/' + encodeURIComponent(call)
}
function display(p, metric) {
  const number = (n, factor, units) => (n == null ? '—' : round(n * factor) + ' ' + units)
  const alt = p.ground ? 'Ground' : number(p.alt, metric ? 0.3048 : 1, metric ? 'm' : 'ft')
  const gs = number(p.gs, metric ? 1.852 : 1, metric ? 'km/h' : 'kt')
  const vs =
    p.vs == null
      ? '—'
      : (p.vs > 0 ? '+' : '') + (metric ? (p.vs * 0.00508).toFixed(1) + ' m/s' : round(p.vs) + ' ft/min')
  const dir = p.dir == null ? '—' : ((Math.round(p.dir) + 360) % 360) + '°'
  const phase = p.ground
    ? 'On ground'
    : p.vs == null
      ? 'Airborne'
      : p.vs > 250
        ? 'Climbing'
        : p.vs < -250
          ? 'Descending'
          : 'Level'
  return { alt, gs, vs, dir, phase }
}
function shell() {
  return `<div class="sky" id="sky">
 <div class="sky-top">
 <div class="sky-title"><i>${ico('Plane', 22)}</i><span><h1>Flight tracker</h1><small id="sourceTitle"></small></span></div>
 <div class="row sky-sources">
 <button id="source" class="sky-switch">${ico('Radio', 17)}<span id="sourceName">Data source</span>${ico('ChevronDown', 15)}</button>
 ${ctrl('sPause', 'Pause', 'Pause live updates')}${ctrl('sInfo', 'Info', 'How tracking works')}${ctrl('fullscreen', 'Maximize', 'Full screen')}
 </div></div>
 <div class="sky-grid">
 <div class="sky-main">
 <div class="sky-stage" id="skyStage">
 <canvas class="sky-stars"></canvas><canvas class="earth"></canvas><canvas class="base"></canvas>
 <canvas class="overlay" tabindex="0" aria-label="Interactive globe. Drag, use the arrow keys, pinch or zoom with plus and minus. Select an aircraft in the list for details."></canvas>
 <div class="sky-hud"><span class="mode" id="sMode" role="status">Connecting</span><span id="clock"></span></div>
 <div class="sky-controls">
 ${ctrl('zoomIn', 'Plus', 'Zoom in')}${ctrl('zoomOut', 'Minus', 'Zoom out')}${ctrl('resetGlobe', 'Earth', 'World view')}${ctrl('earthMode', 'Moon', 'Switch day or night imagery')}${ctrl('options', 'SlidersHorizontal', 'Map settings')}</div>
 <div class="sky-caption"><div class="sky-key"><span><b></b>High</span><span><b></b>Low</span><span><b></b>Ground</span></div><button id="scanCenter">${ico('Scan', 15)} Scan this area</button></div>
 <div id="sWaiting" class="s-wait" hidden></div>
 </div>
 <div class="sky-bar"><div id="sCounts"></div><div class="s-under"><span id="sUpdate"></span><span id="sCenter"></span></div></div>
 <div id="skyError" role="alert" hidden></div>
 <div id="playbar" hidden></div>
 <div class="sky-places" aria-label="Airport shortcuts"><strong>Jump to</strong>${['LHE', 'KHI', 'ISB', 'BHV', 'DXB', 'LHR', 'JFK', 'SIN'].map((k) => `<button data-hub="${k}">${k}</button>`).join('')}</div>
 </div>
 <aside class="radar-side">
 <label class="sky-search">${ico('Search', 18)}<input type="search" id="sSearch" placeholder="Flight, registration, city or airport" aria-label="Search flights and airports" maxlength="60" autocomplete="off"></label>
 <div id="searchAir"></div>
 <div id="details"></div>
 <div class="sky-list-title"><strong id="trafficTitle">Aircraft</strong><button id="unit" title="Switch units">ft · kt</button></div>
 <div class="sky-tabs"><button data-filter="all" class="on">All</button><button data-filter="air">Airborne</button><button data-filter="ground">Ground</button><button data-filter="stars">${ico('Star', 13)} Saved</button></div>
 <div id="planeList" class="flight-list"></div>
 <button id="trackCSV" class="sky-export">${ico('Download', 15)} Export filtered results</button>
 </aside></div>
 <div class="sky-foot"><span id="sCredit"></span><span>For education only · Not for navigation</span></div>
 </div>`
}
export function flights() {
  document.body.classList.add('flight-open')
  const panel = $('#panel')
  panel.innerHTML = shell()
  const app = $('#sky'),
    stage = $('#skyStage'),
    marked = readSaved()
  const airports = airportData(json('airports')),
    byAirport = airportsBy(airports)
  airports.forEach((a) => (a.hub = hubCodes.includes(a.code)))
  airports.sort((a, b) => Number(b.hub) - Number(a.hub) || b.major - a.major)
  const recorded = historic(json('observations')),
    history = new Map(recorded.map((f) => [f.id, f]))
  const recent = new Map(),
    rcache = new Map()
  let options = { airlabs: false, feeder: false },
    key = '',
    mode = '',
    seq = 0,
    sourceEpoch = 0,
    viewAt = nowSec(),
    lastUpdate = 0,
    sourceInfo = '',
    active = false,
    locked = false
  let timer,
    request,
    cancelled = false,
    error = '',
    expiresAt = 0,
    failures = 0,
    touched = new Set(),
    scope,
    focus,
    choice,
    selected,
    follow = false,
    filter = 'all',
    keyword = '',
    metric = false,
    labels = true,
    zone = 'UTC',
    maxRows = 40,
    shown = [],
    frame,
    paintAt = 0,
    infoAt = 0,
    visibleCount = 0,
    lastList = ''
  let replay = null,
    prevClock = 0,
    routeBusy = false
  const map = new Globe(stage, {
    select: (id) => {
      if (id.startsWith('@')) return airport(id.slice(1))
      select(id, false)
    },
    pan: () => {
      follow = false
      updateButtons()
    },
    problem: (e) => showError(e),
  })
  const stars = $('.sky-stars')
  function starfield() {
    const w = (stars.width = stage.clientWidth * 2),
      h = (stars.height = stage.clientHeight * 2),
      c = stars.getContext('2d')
    let seed = 61
    const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
    for (let i = 0; i < (w * h) / 1250; i++) {
      let z = rand()
      c.fillStyle = 'rgba(180,219,255,' + (0.15 + z * 0.62) + ')'
      c.beginPath()
      c.arc(rand() * w, rand() * h, 0.35 + z ** 5 * 1.3, 0, Math.PI * 2)
      c.fill()
    }
  }
  const resize = new ResizeObserver(starfield)
  resize.observe(stage)
  const small = () => window.innerWidth < 860
  function showError(message) {
    const e = $('#skyError')
    if (!e) return
    e.hidden = !message
    e.textContent = message || ''
    if (message) {
      let b = document.createElement('button')
      b.textContent = 'Data sources'
      b.onclick = sources
      e.append(' ', b)
    }
  }
  function resetSearch() {
    keyword = ''
    filter = 'all'
    maxRows = 40
    $('#sSearch').value = ''
    $('#searchAir').innerHTML = ''
    all('[data-filter]').forEach((b) => b.classList.toggle('on', b.dataset.filter === filter))
  }
  function makeTitle() {
    $('#sourceTitle').textContent = sourceInfo
    $('#sourceName').textContent =
      mode === 'replay'
        ? 'Connect live'
        : {
            hubs: 'World hubs',
            area: 'Local radar',
            lookup: 'Flight lookup',
            airlabs: 'AirLabs global',
            snapshot: 'Network snapshot',
          }[mode] || 'Data source'
    const credit =
      mode === 'replay'
        ? '<a href="https://www.adsb.lol/" rel="noreferrer" target="_blank">adsb.lol</a> · <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noreferrer">ODbL 1.0</a>'
        : mode === 'airlabs'
          ? '<a href="https://airlabs.co/" target="_blank" rel="noreferrer">AirLabs</a>'
          : '<a href="https://adsb.fi/" target="_blank" rel="noreferrer">adsb.fi</a>'
    $('#sCredit').innerHTML =
      `Traffic · ${credit} &nbsp; / &nbsp; Airports · <a href="https://ourairports.com/data/" target="_blank" rel="noreferrer">OurAirports</a> &nbsp; / &nbsp; Routes · adsbdb`
    $('#scanCenter').hidden = !server
    $('#trackCSV').hidden = mode !== 'replay'
  }
  function pauseButton() {
    const el = $('#sPause'),
      paused = mode === 'replay' ? !replay?.playing : locked
    const label =
      mode === 'replay'
        ? replay?.playing
          ? 'Pause track'
          : 'Replay recorded track'
        : locked
          ? 'Resume live updates'
          : 'Pause live updates'
    el.title = label
    el.setAttribute('aria-label', label)
    el.innerHTML = ico(paused ? 'Play' : 'Pause', 17)
  }
  function start(kind, settings = null) {
    if (kind !== 'airlabs') key = ''
    const token = ++sourceEpoch
    clearTimeout(timer)
    request?.abort()
    request = null
    error = ''
    showError('')
    failures = 0
    touched.clear()
    mode = kind
    scope = settings
    lastUpdate = 0
    expiresAt = 0
    seq = 0
    active = false
    locked = false
    viewAt = nowSec()
    replay = null
    focus = settings?.code
    map.dirty = true
    recent.clear()
    choice = null
    selected = null
    follow = false
    routeBusy = false
    resetSearch()
    $('#details').innerHTML = ''
    $('#playbar').hidden = true
    $('#sWaiting').hidden = true
    if (kind === 'replay') {
      sourceInfo = 'Recorded flights · ' + fmtDate(recorded[0].at)
      history.forEach((f, id) => recent.set(id, f))
      select(recorded[0].id, false)
      map.fly(33, 33, 1)
    } else {
      sourceInfo = {
        hubs: 'Live regional sweeps around 30 hubs',
        area: 'Within 230 NM of ' + (settings?.code || 'map center'),
        lookup: 'Worldwide lookup · ' + (settings?.query || ''),
        snapshot: 'All available positions · adsb.fi',
        airlabs: 'Worldwide positions · AirLabs',
      }[kind]
      if (kind === 'hubs') map.fly(32, 28, 1)
      if (kind === 'area') map.fly(settings.lat, settings.lon, 11)
      poll(token)
    }
    pauseButton()
    makeTitle()
    list()
    status()
  }
  async function poll(token) {
    if (cancelled || token !== sourceEpoch || mode === 'replay' || document.hidden || locked || active)
      return
    const job = mode,
      region = job === 'hubs' ? byAirport[hubCodes[seq % hubCodes.length]] : scope
    const query =
      job === 'area' || job === 'hubs'
        ? { kind: 'area', lat: region.lat, lon: region.lon, nm: 230 }
        : job === 'lookup'
          ? { kind: 'lookup', ...scope }
          : { kind: job }
    let delay = { area: 11000, hubs: 1850, snapshot: 36000, lookup: 11000, airlabs: 90000 }[job]
    active = true
    request = new AbortController()
    const signal = request.signal,
      timeout = setTimeout(() => request?.signal === signal && request.abort(), 21500)
    if (!recent.size && !lastUpdate) {
      $('#sWaiting').hidden = false
      $('#sWaiting').innerHTML =
        '<i class="spinner"></i> Connecting to ' + (job === 'airlabs' ? 'AirLabs' : 'adsb.fi') + '…'
    }
    try {
      let result =
        job === 'airlabs' && !server ? await personalFeed(key, signal) : await api(query, signal)
      if (cancelled || token !== sourceEpoch || locked) return
      if (result.retry) {
        delay = Math.max(delay, result.retry * 1000)
        throw Error(result.reason + ' Retry in ' + Math.ceil(delay / 1000) + ' seconds.')
      }
      const now = nowSec(),
        age = now - result.now
      if (!Number.isFinite(age) || age > 200 || age < -100)
        throw Error('The feed timestamp is stale. Check your clock and connection.')
      const rows = result.airlabs ? airlabsRows(result.airlabs, result.now) : result.items
      if (!Array.isArray(rows)) throw Error('No usable aircraft response.')
      failures = 0
      error = ''
      showError('')
      lastUpdate = result.now
      if (job === 'hubs') {
        touched.add(region.code)
        seq++
      }
      mergeFlights(recent, rows, now, job === 'airlabs' ? 420 : 180)
      if (job !== 'hubs') {
        const ids = new Set(rows.map((p) => p.id))
        for (let [k, f] of recent) if (!ids.has(k)) recent.delete(k)
      }
      if (choice && !recent.has(choice)) unselect()
      if (job === 'lookup' && !recent.size)
        showError('No recent position matched this identifier. Try an ICAO callsign or another source.')
      if (job === 'lookup' && recent.size && !choice) select(recent.keys().next().value, true)
      if (recent.size === 0 && job === 'area')
        showError('No aircraft are reporting here right now. Try another airport or World hubs.')
      if (recent.size === 0 && job === 'airlabs')
        showError('No fresh positions in this response. Check your plan or use another source.')
      if (choice && recent.has(choice)) selected = withRoute(recent.get(choice))
      list()
    } catch (e) {
      if (cancelled || token !== sourceEpoch || locked || (e.name === 'AbortError' && document.hidden))
        return
      failures++
      error =
        e.name === 'AbortError'
          ? 'Connection timed out.'
          : e.message || 'Could not reach the flight service.'
      if (job === 'airlabs' && !server && !(error.includes('AirLabs') || error.includes('provider')))
        error = 'Could not reach AirLabs. Check internet access or try the desktop app.'
      delay = Math.max(delay, Math.min(180000, 14000 * 2 ** Math.min(failures - 1, 4)))
      if (job === 'airlabs' || failures >= 4) {
        locked = true
        pauseButton()
      }
      showError(
        error + ' ' + (locked ? 'Updates paused.' : 'Data is frozen until the next successful update.'),
      )
    } finally {
      clearTimeout(timeout)
      if (!cancelled && token === sourceEpoch) {
        active = false
        request = null
        $('#sWaiting').hidden = true
        status()
        if (!locked && !document.hidden) {
          expiresAt = nowSec() + delay / 1000
          timer = setTimeout(() => poll(token), delay)
        }
      }
    }
  }
  function status() {
    let now = nowSec(),
      record = mode === 'replay',
      age = now - lastUpdate
    const freshness = mode === 'airlabs' ? 145 : mode === 'snapshot' ? 75 : 45
    const name = record
      ? replay?.playing
        ? 'Replay'
        : 'Recorded'
      : error
        ? 'Feed error'
        : locked
          ? 'Paused'
          : !lastUpdate
            ? 'Connecting'
            : age > freshness
              ? 'Delayed'
              : !recent.size
                ? 'No signals'
                : 'Live'
    const stat = $('#sMode')
    stat.className = 'mode ' + (name === 'Live' ? 'is-live' : error ? 'is-error' : '')
    stat.textContent = name
    const shownTime = record ? replay?.at || selected?.at || recorded[0].at : locked ? viewAt : now
    $('#clock').textContent = fmtTime(shownTime, zone) + (zone === 'UTC' ? ' UTC' : ' PKT')
    const onGround = shown.reduce((v, p) => v + Number(!!p.ground), 0)
    $('#sCounts').innerHTML =
      `<span><b>${round(shown.length)}</b> aircraft</span><span><b>${round(shown.length - onGround)}</b> airborne</span><span><b>${round(visibleCount)}</b> in view</span>`
    const info = record
      ? replay
        ? 'Selected track · ' + fmtDate(shownTime)
        : 'Recorded observations · 17 Dec 2026'
      : !lastUpdate
        ? 'Waiting for a fresh position report'
        : (mode === 'hubs' ? touched.size + '/30 regions · ' : '') +
          'Last response ' +
          Math.max(0, Math.round(age)) +
          's ago'
    $('#sUpdate').textContent = info
    $('#sCenter').textContent =
      `${map.lat.toFixed(2)}°, ${map.lon.toFixed(2)}° · ${map.zoom.toFixed(1)}×`
  }
  function withRoute(p) {
    return { ...p, ...rcache.get(p.call) }
  }
  function searchAirport() {
    if (keyword.length < 2) return []
    let m = airports
      .filter((a) => a.key.includes(keyword))
      .sort((a, b) => {
        const score = (a) =>
          a.code === keyword || a.icao === keyword
            ? 10
            : a.city.toUpperCase().startsWith(keyword)
              ? 4
              : a.major
                ? 2
                : 0
        return score(b) - score(a)
      })
    return m.slice(0, 4)
  }
  function matches(p) {
    return (
      (filter === 'all' ||
        (filter === 'air' && !p.ground) ||
        (filter === 'ground' && p.ground) ||
        (filter === 'stars' && marked.has(p.id))) &&
      (!keyword ||
        [p.call, p.type, p.reg, p.id, p.iata, p.from, p.to, p.name].some(
          (v) => v && v.toUpperCase().includes(keyword),
        ))
    )
  }
  function list() {
    if (!app.isConnected) return
    shown = [...recent.values()].filter(matches)
    const hits = searchAirport()
    let near = hits
      .map(
        (a) =>
          `<button class="air-suggest" data-hub="${esc(a.code)}"><b>${esc(a.code)}</b><span>${esc(a.city || a.name)} · ${esc(a.country)}</span>${ico('ArrowUpRight', 15)}</button>`,
      )
      .join('')
    if (server && keyword.length >= 2 && /^[A-Z0-9-]{2,12}$/.test(keyword))
      near += `<button class="lookup" id="direct">${ico('Radio', 15)} Find ${esc(keyword)} worldwide</button>`
    $('#searchAir').innerHTML = near
    on('direct', () => searchDialog(keyword))
    $('#trafficTitle').textContent =
      (filter === 'stars' ? 'Saved in feed' : 'Aircraft') + ' · ' + round(shown.length)
    let rows = shown
      .slice(0, maxRows)
      .map((p) => {
        const { alt, gs } = display(p, metric)
        return `<button class="traffic-item ${p.id === choice ? 'is-picked' : ''}" data-id="${esc(p.id)}"><i class="category ${p.ground ? 'landed' : p.alt > 27000 ? 'high' : ''}"><svg viewBox="0 0 24 24" width="16" height="16" style="transform:rotate(${(p.dir ?? 45) - 45}deg)">${ico('Plane', 20)}</svg></i><span><b>${esc(ident(p))} ${marked.has(p.id) ? '★' : ''}</b><small>${esc([p.type, p.reg].filter(Boolean).join(' · ') || p.id)}</small></span><span><b>${alt}</b><small>${gs}</small></span></button>`
      })
      .join('')
    if (shown.length > maxRows) rows += button('more', 'Show more', 'ChevronDown', 'sky-alt')
    if (!shown.length)
      rows = `<p class="none">${filter === 'stars' ? 'Use the star on a flight to save it. This list only shows saved aircraft in the current feed.' : keyword ? 'No matching aircraft in this view.' : mode !== 'replay' && !lastUpdate ? 'Waiting for data…' : 'No aircraft in this filter.'}</p>`
    if (rows !== lastList) {
      lastList = rows
      $('#planeList').innerHTML = rows
      on('more', () => {
        maxRows += 50
        list()
      })
    }
  }
  function gotoFlight(p) {
    map.fly(p.lat, p.lon, Math.max(map.zoom, 9))
  }
  function select(id, zoom) {
    const p = recent.get(id)
    if (!p) return
    choice = id
    selected = withRoute(p)
    follow = false
    replay = null
    routeBusy = false
    showDetail(selected)
    pauseButton()
    player()
    if (zoom) gotoFlight(p)
    list()
    if (small() && !zoom) $('#details').scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    if (small() && zoom) stage.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  function unselect() {
    selected = null
    choice = null
    follow = false
    replay = null
    $('#details').innerHTML = ''
    $('#playbar').hidden = true
    pauseButton()
    list()
  }
  function updateButtons() {
    if (!$('#follow')) return
    $('#follow').classList.toggle('on', follow)
    $('#follow').innerHTML = ico('Crosshair', 16) + (follow ? 'Following' : 'Follow')
    $('#star').classList.toggle('on', marked.has(choice))
    $('#star').setAttribute('aria-pressed', String(marked.has(choice)))
  }
  function player() {
    const p = selected,
      el = $('#playbar')
    if (mode !== 'replay' || !p || p.trail.length < 2) {
      el.hidden = true
      return
    }
    const start = p.trail[0].at,
      end = p.trail.at(-1).at
    el.hidden = false
    el.innerHTML = `<div class="pbar">${ctrl('replayBtn', 'Play', 'Play or pause recorded track')}<div><b>${esc(ident(p))}</b><small>${p.trail.length} reports · 8×</small></div><input id="trackTime" type="range" aria-label="Recorded flight time" min="${start}" max="${end}" step=".1" value="${end}"><b id="trackTimeLbl">${fmtTime(end, zone)}${zone === 'UTC' ? ' UTC' : ' PKT'}</b></div><p>Replay interpolates the selected track between reports. Other aircraft stay at their recorded positions.</p>`
    on('replayBtn', togglePause)
    on(
      'trackTime',
      (e) => {
        replay = { at: +e.target.value, playing: false }
        pauseButton()
        $('#replayBtn').innerHTML = ico('Play', 17)
        map.dirty = true
      },
      'input',
    )
  }
  function showDetail(p) {
    const e = $('#details')
    let from = byAirport[p.from],
      to = byAirport[p.to]
    e.innerHTML = `<div class="air-card">
   <div class="ac-top"><div><small>${esc(p.airline || p.name || 'Selected aircraft')}</small><h2>${esc(ident(p))} <em>${esc(p.iata || p.type || '')}</em></h2></div>
   ${ctrl('star', 'Star', 'Save aircraft')}${ctrl('closeFlight', 'X', 'Deselect aircraft')}</div>
   ${
     p.from && p.to
       ? `<div class="ac-route"><div><b>${esc(p.from)}</b><small>${esc(from?.city || 'Origin')}</small></div><span>${ico('Plane', 19)}</span><div><b>${esc(p.to)}</b><small>${esc(to?.city || 'Destination')}</small></div></div><small class="routeHint">${esc(p.via || 'Reported route')} · dashed line is a route guide</small>`
       : p.call
         ? `<button id="routeLookup" title="Request a route match from adsbdb.com">${ico('Route', 15)} Look up route on adsbdb</button>`
         : '<small>No callsign for route matching</small>'
   }
   <div id="metrics"></div>
   <div class="ac-tools"><button id="aircraft3d" aria-label="Inspect 3D aircraft">3D</button><button id="follow"></button><button id="viewRoute">${ico('Globe', 16)} ${from && to ? 'Route' : 'Globe'}</button></div>
   <details class="ac-extra"><summary>More details</summary><div id="coords"></div><button id="trackExport">${ico('Download', 14)} Download track CSV</button></details>
   </div>`
    on('aircraft3d', () => {
      modal(
        `<h2>${esc(ident(p))} · 3D</h2><p>${esc([p.type, p.reg, p.airline].filter(Boolean).join(' · '))}</p><canvas id="jet3d" width="720" height="560" tabindex="0" aria-label="3D jet. Drag to rotate or use left and right arrow keys."></canvas><p class="small">Drag to rotate. This twin-engine model illustrates the flight. Airframe shape and paint are generic.</p>`,
      )
      aircraftInspector($('#jet3d'))
    })
    on('closeFlight', unselect)
    on('follow', () => {
      follow = !follow
      if (follow) {
        gotoFlight(selected)
        if (small()) stage.scrollIntoView({ block: 'start' })
      }
      updateButtons()
    })
    on('star', () => {
      if (marked.has(choice)) marked.delete(choice)
      else marked.add(choice)
      try {
        localStorage.setItem('sightline:planes', JSON.stringify([...marked]))
      } catch {}
      updateButtons()
      list()
    })
    on('viewRoute', () => {
      follow = false
      updateButtons()
      const a = from && to ? from : selected,
        b = from && to ? to : selected
      const lon = a.lon + (((b.lon - a.lon + 540) % 360) - 180) / 2
      map.fly(
        (a.lat + b.lat) / 2,
        lon,
        from && to ? clamp(6100 / Math.max(1, distance(a, b)), 1, 20) : 1,
      )
      if (small()) stage.scrollIntoView({ block: 'start' })
    })
    on('trackExport', () =>
      csv('Sightline-' + p.id + '-track.csv', [
        [
          'UTC',
          'Aircraft',
          'Latitude',
          'Longitude',
          'Altitude ft',
          'Speed kt',
          'Track deg',
          'Vertical ft/min',
          'Source',
        ],
        ...selected.trail.map((t) => [
          new Date(t.at * 1000).toISOString(),
          ident(selected),
          t.lat,
          t.lon,
          t.alt ?? '',
          t.gs ?? '',
          t.dir ?? '',
          t.vs ?? '',
          sourceInfo,
        ]),
      ]),
    )
    $('#trackExport').hidden = mode !== 'replay'
    on('routeLookup', async () => {
      if (routeBusy || !p.call) return
      const b = $('#routeLookup')
      b.disabled = true
      routeBusy = true
      b.textContent = 'Checking callsign…'
      try {
        const response = await fetch(routeUrl(p.call), {
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
          signal: AbortSignal.timeout(12500),
        })
        if (!response.ok) throw Error('No match')
        const r = getRoute((await response.json())?.response?.flightroute)
        rcache.set(p.call, r)
        if (b.isConnected && choice === p.id) {
          selected = withRoute(selected)
          showDetail(selected)
        }
      } catch {
        if (b.isConnected) b.textContent = 'Route unavailable · Retry'
      } finally {
        b.disabled = false
        routeBusy = false
      }
    })
    updateButtons()
    updateDetail(p)
  }
  function updateDetail(p) {
    if (!$('#metrics')) return
    const { alt, gs, vs, dir, phase } = display(p, metric)
    const secs = Math.max(0, Math.round(nowSec() - p.at))
    const age =
      mode === 'replay'
        ? fmtTime(p.at, zone) + (zone === 'UTC' ? ' UTC' : ' PKT')
        : p.unknownAge
          ? 'Time unknown'
          : secs + 's ago'
    $('#metrics').innerHTML =
      `<div class="ac-tags"><span>${esc([p.type, p.reg || p.id].filter(Boolean).join(' · '))}</span><span>${phase}</span></div><div class="metric-grid">${[
        ['Altitude', alt],
        ['Ground speed', gs],
        ['Track', dir],
        ['Vertical rate', vs],
      ]
        .map(([k, v]) => `<div><small>${k}</small><b>${v}</b></div>`)
        .join('')}</div>
  <div class="ac-time">${ico('Clock', 14)} ${replay ? 'Replay time' : 'Position'} · ${age}</div>`
    let closest = airports[0],
      dist = Infinity
    for (let a of airports) {
      const d = distance(a, p)
      if (d < dist) {
        dist = d
        closest = a
      }
    }
    $('#coords').innerHTML = [
      ['ICAO / ID', p.id],
      ['Coordinates', p.lat.toFixed(4) + ', ' + p.lon.toFixed(4)],
      ['Squawk', p.squawk || '—'],
      [
        'Nearest airport',
        closest.code + ' · ' + round(dist / (metric ? 1 : 1.852)) + (metric ? ' km' : ' NM'),
      ],
      ['Recorded points', p.trail.length],
    ]
      .map(([k, v]) => `<div><span>${k}</span><strong>${esc(v)}</strong></div>`)
      .join('')
  }
  function airport(code) {
    const a = byAirport[code]
    if (!a) return
    if (server && ['area', 'hubs', 'lookup'].includes(mode)) {
      start('area', a)
    } else {
      unselect()
      resetSearch()
      focus = code
      map.dirty = true
      map.fly(a.lat, a.lon, 10)
      list()
      if (mode === 'replay') notice(a.city + ' · Recorded area. Connect live for current reports.')
    }
    if (small()) stage.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  function searchDialog(input) {
    modal(`<h2>Find an aircraft</h2><p>Search adsb.fi for a recent position anywhere in its network. Use the radio callsign, such as PIA758.</p>
   <div class="stack"><select aria-label="Identifier type" id="by"><option value="callsign">ICAO callsign</option><option value="registration">Registration</option><option value="hex">ICAO 24-bit hex</option></select>
   <input id="query" aria-label="Aircraft identifier" value="${esc(input || '')}" maxlength="12" placeholder="PIA758"><p id="lookupError" class="error"></p>${button('locateNow', 'Find position', 'Search', 'primary')}</div>`)
    if (input?.includes('-')) $('#by').value = 'registration'
    else if (/^[0-9A-F]{6}$/.test(input) && /^[0-9]/.test(input)) $('#by').value = 'hex'
    on('locateNow', () => {
      const query = $('#query').value.toUpperCase().trim(),
        by = $('#by').value
      if (
        !{ hex: /^[0-9A-F]{6}$/, callsign: /^[A-Z0-9]{2,8}$/, registration: /^[A-Z0-9-]{2,12}$/ }[
          by
        ].test(query)
      ) {
        $('#lookupError').textContent = 'Check the format for the selected identifier.'
        return
      }
      $('#dialog').close()
      start('lookup', { by, query })
    })
  }
  function sources() {
    const option = (id, title, icon, caption) =>
      `<button class="feed-option" id="${id}">${ico(icon, 21)}<span><strong>${title}</strong><small>${caption}</small></span>${ico('ChevronRight', 16)}</button>`
    modal(`<h2>Traffic source</h2><p>Choose how Sightline receives positions.</p><div class="feed-options">
  ${server ? option('world', 'World hubs', 'Earth', 'No key · rolling observations near 30 airports') + option('scanHere', 'Scan map center', 'Scan', '230 NM radius · updates about every 11 seconds') + option('lookupPlane', 'Find an aircraft worldwide', 'Search', 'By callsign, registration or ICAO hex') : ''}
  ${options.feeder ? option('whole', 'adsb.fi network snapshot', 'Earth', 'For eligible receiver networks · about every 36 seconds') : ''}
  ${option('al', 'AirLabs global feed', 'Radio', options.airlabs ? 'API key configured · about every 90 seconds' : 'Use your own API key · availability depends on your plan')}
  ${option('offline', 'Recorded atlas', 'History', '17 Dec 2026 · real observations and track playback')}
  </div>
  <div id="sourceSetup"></div>
  <p class="small">${server ? 'adsb.fi data is for personal, non-commercial use. World hubs covers selected regions.' : 'For live tracking without an API key, extract the project and launch START_SIGHTLINE.bat. To view live traffic on a phone, use START_PHONE.bat on a trusted Wi-Fi network.'}</p>`)
    const choose = (kind, o) => {
      $('#dialog').close()
      start(kind, o)
    }
    on('world', () => choose('hubs'))
    on('scanHere', () => choose('area', { lat: map.lat, lon: map.lon }))
    on('offline', () => choose('replay'))
    on('whole', () => choose('snapshot'))
    on('lookupPlane', () => {
      $('#dialog').close()
      searchDialog(keyword)
    })
    on('al', () => {
      if (options.airlabs || key) {
        choose('airlabs')
        return
      }
      if (server) {
        $('#sourceSetup').innerHTML =
          '<p>Restart with START_GLOBAL.bat and supply a personal AirLabs API key in the terminal. Keep the terminal open.</p>'
        return
      }
      $('#sourceSetup').innerHTML =
        `<div class="stack"><p>Personal <a href="https://airlabs.co/" target="_blank" rel="noreferrer">AirLabs</a> key. Sent directly to AirLabs from this tab. The provider may log URLs. A request counts against your plan every 90 seconds. The key is cleared when you leave the tracker.</p><input id="alKey" type="password" placeholder="AirLabs key" autocomplete="off" aria-label="AirLabs key" maxlength="160">${button('join', 'Connect to AirLabs', 'Radio', 'primary')}</div>`
      on('join', () => {
        const v = $('#alKey').value.trim()
        if (v) {
          key = v
          $('#alKey').value = ''
          choose('airlabs')
        }
      })
    })
  }
  function pauseLive() {
    locked = !locked
    if (locked) {
      viewAt = nowSec()
      clearTimeout(timer)
      request?.abort()
      sourceEpoch++
      active = false
      $('#sWaiting').hidden = true
    } else {
      viewAt = nowSec()
      clearTimeout(timer)
      poll(++sourceEpoch)
    }
    status()
    pauseButton()
  }
  function togglePause() {
    if (mode !== 'replay') return pauseLive()
    if (!selected || selected.trail.length < 2) select(recorded[0].id, false)
    if (!replay || replay.at >= selected.at) {
      replay = { at: selected.trail[0].at, playing: true }
      follow = true
      updateButtons()
      map.fly(selected.trail[0].lat, selected.trail[0].lon, 36)
    } else replay.playing = !replay.playing
    prevClock = performance.now()
    pauseButton()
    $('#replayBtn').innerHTML = ico(replay.playing ? 'Pause' : 'Play', 17)
  }
  function settings() {
    modal(
      `<h2>Map settings</h2><p>Drag to rotate. Pinch, scroll or double-click to zoom. Select a plane to see its reports.</p><div class="stack">${[
        ['airNames', 'Airport labels', map.airportsOn],
        ['airLabels', 'Flight labels when zoomed', labels],
        ['outlines', 'Borders and coastlines', map.borders],
        ['darkSky', 'Night imagery', map.night],
        ['useMetric', 'Metric units', metric],
        ['pak', 'Pakistan time · PKT', zone !== 'UTC'],
      ]
        .map(
          ([id, label, enabled]) =>
            `<label class="flex"><input type="checkbox" id="${id}" ${enabled ? 'checked' : ''}> ${label}</label>`,
        )
        .join('')}${button('applyMap', 'Apply settings', 'Check', 'primary')}</div>`,
    )
    on('applyMap', () => {
      map.airportsOn = $('#airNames').checked
      map.borders = $('#outlines').checked
      labels = $('#airLabels').checked
      if ($('#darkSky').checked !== map.night) changeTheme()
      if ($('#useMetric').checked !== metric) changeUnits()
      zone = $('#pak').checked ? 'Asia/Karachi' : 'UTC'
      map.dirty = true
      $('#dialog').close()
      status()
    })
  }
  function changeTheme() {
    map.style(!map.night)
    $('#earthMode').innerHTML = ico(map.night ? 'Sun' : 'Moon', 18)
  }
  function changeUnits() {
    metric = !metric
    $('#unit').textContent = metric ? 'm · km/h' : 'ft · kt'
    list()
    if (selected) updateDetail(replay ? atTime(selected, replay.at) : selected)
  }
  on('sInfo', () =>
    modal(`<h2>Reading the globe</h2><p>World hubs samples 30 busy regions in turn. Use Scan this area to follow the map center anywhere. Full-network feeds require separate access. No source sees every aircraft.</p>
 <h3>Position accuracy</h3><p>Live icons may move along the reported track for up to 17 seconds using the reported speed. Ground, old and missing reports are never extrapolated. Grey icons can also mean delayed data. Zoom in to separate overlapping aircraft.</p>
 <h3>Routes and tracks</h3><p>Cyan shows recent observations. A gold dashed line connects airports and is only a route guide. A callsign lookup sends that callsign to adsbdb. Matches can refer to a different day. Replay interpolates between dated samples.</p>
 <p>Imagery is a static day or night texture. Aircraft size is exaggerated. Use official sources for travel or safety decisions.</p>`),
  )
  on('source', sources)
  on('sPause', togglePause)
  on('options', settings)
  on('unit', changeUnits)
  on('earthMode', changeTheme)
  on('resetGlobe', () => {
    follow = false
    updateButtons()
    map.fly(32, 35, 1)
  })
  on('zoomIn', () => map.fly(map.lat, map.lon, map.zoom * 1.8))
  on('zoomOut', () => map.fly(map.lat, map.lon, map.zoom / 1.8))
  on('scanCenter', () => start('area', { lat: map.lat, lon: map.lon }))
  on('fullscreen', async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else if (app.requestFullscreen) await app.requestFullscreen()
      else app.classList.toggle('expanded')
    } catch {
      app.classList.toggle('expanded')
    }
  })
  on(
    'sSearch',
    (e) => {
      keyword = e.target.value.trim().toUpperCase()
      maxRows = 40
      list()
    },
    'input',
  )
  on(
    'sSearch',
    (e) => {
      if (e.key !== 'Enter' || !keyword) return
      const a = searchAirport()[0]
      if (a && (a.code === keyword || a.icao === keyword || !shown.length)) airport(a.code)
      else if (shown.length) select(shown[0].id, true)
      else if (server) searchDialog(keyword)
    },
    'keydown',
  )
  app.addEventListener('click', (e) => {
    const el = e.target.closest('[data-filter],[data-hub],[data-id]')
    if (!el) return
    if (el.dataset.hub) airport(el.dataset.hub)
    if (el.dataset.id) select(el.dataset.id, true)
    if (el.dataset.filter) {
      filter = el.dataset.filter
      maxRows = 40
      all('[data-filter]').forEach((b) => b.classList.toggle('on', b === el))
      list()
    }
  })
  on('trackCSV', () => {
    if (!shown.length) return notice('No aircraft in this filter.')
    csv('Sightline-observations.csv', [
      [
        'Source · adsb.lol ODbL 1.0',
        'UTC',
        'Callsign',
        'Aircraft',
        'Latitude',
        'Longitude',
        'Altitude ft',
        'Ground speed kt',
        'Track deg',
      ],
      ...shown.map((p) => [
        'adsb.lol',
        new Date(p.at * 1000).toISOString(),
        p.call,
        p.type,
        p.lat,
        p.lon,
        p.alt,
        p.gs,
        p.dir,
      ]),
    ])
  })
  function redraw(t) {
    if (cancelled) return
    frame = requestAnimationFrame(redraw)
    if (
      document.hidden ||
      t - paintAt <
        (map.target || map.dirty || map.interacting
          ? 20
          : replay?.playing
            ? 55
            : mode === 'replay'
              ? 420
              : 180)
    )
      return
    paintAt = t
    map.tick()
    const now = locked ? viewAt : nowSec()
    let moving = selected
    if (selected) {
      if (replay) {
        if (replay.playing) {
          replay.at = Math.min(selected.at, replay.at + ((t - prevClock) / 1000) * 8)
          if (replay.at >= selected.at) {
            replay.playing = false
            pauseButton()
            $('#replayBtn').innerHTML = ico('Play', 17)
          }
        }
        prevClock = t
        moving = atTime(selected, replay.at)
        $('#trackTime').value = replay.at
        $('#trackTimeLbl').textContent = fmtTime(replay.at, zone) + (zone === 'UTC' ? ' UTC' : ' PKT')
      } else if (mode !== 'replay' && !error) moving = currentFlight(selected, now)
      if (
        follow &&
        !map.target &&
        !map.interacting &&
        Math.abs(map.lat - moving.lat) + Math.abs(map.lon - moving.lon) > (map.gl ? 0.00003 : 0.003)
      ) {
        map.lat = moving.lat
        map.lon = moving.lon
        map.update()
      }
    }
    const route =
      moving && byAirport[moving.from] && byAirport[moving.to]
        ? [byAirport[moving.from], byAirport[moving.to]]
        : null
    const points =
      mode === 'replay'
        ? shown
        : shown.map((f) => {
            if (now - f.at > 75 && !f.unknownAge) return { ...f, stale: true }
            return error ? f : currentFlight(f, now)
          })
    const r = map.draw(points, moving, airports, route, focus, marked, labels)
    visibleCount = r.total
    if (t - infoAt > (replay ? 140 : 660)) {
      infoAt = t
      status()
      if (moving) updateDetail(replay ? moving : selected)
    }
  }
  const visibility = () => {
    if (document.hidden) {
      clearTimeout(timer)
      if (replay) replay.playing = false
      pauseButton()
      if ($('#replayBtn')) $('#replayBtn').innerHTML = ico('Play', 17)
    } else if (mode && !locked && mode !== 'replay' && !active) {
      clearTimeout(timer)
      timer = setTimeout(() => poll(sourceEpoch), Math.max(0, (expiresAt - nowSec()) * 1000))
    }
  }
  document.addEventListener('visibilitychange', visibility)
  if (server) {
    $('#sourceTitle').textContent = 'Connecting to your Python session…'
    $('#sPause').disabled = true
    api({ kind: 'options' })
      .then((result) => {
        if (cancelled) return
        options = result
        if (!mode) start(result.airlabs ? 'airlabs' : result.feeder ? 'snapshot' : 'hubs')
      })
      .catch(() => {
        if (!cancelled && !mode) start('hubs')
      })
      .finally(() => {
        if (!cancelled) $('#sPause').disabled = false
      })
  } else start('replay')
  frame = requestAnimationFrame(redraw)
  onExit(() => {
    cancelled = true
    sourceEpoch++
    key = ''
    request?.abort()
    clearTimeout(timer)
    cancelAnimationFrame(frame)
    map.dispose()
    resize.disconnect()
    document.removeEventListener('visibilitychange', visibility)
    document.body.classList.remove('flight-open')
  })
}
