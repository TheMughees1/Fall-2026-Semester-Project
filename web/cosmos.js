import { $, all, ico, on, onExit, data, save, notice } from './ui.js'
import { Matrix4 } from 'three'
import {
  V,
  stage,
  scenes,
  intro,
  clamp,
  duration,
  center,
  solar,
  sun,
  levels,
  pose,
  fly,
  catalogue,
  director,
  LY,
  smooth,
} from './astronomy'
import { createEngine, coords } from './cosmos-engine'
import { liteEngine } from './cosmos-lite'
import { labels } from './star-labels'
import { clock, layout, details, chapterMenu, aboutMenu, findMenu, listing, shot } from './cosmos-view'
const msec = () => performance.now() / 1000
const fmt = (i) => String(i).padStart(2, '0')
const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches

export function cosmos(solo = false) {
  document.body.classList.add('cosmos-open')
  const holder = $('#panel')
  holder.innerHTML = layout(solo)
  const root = $('#cosmos'),
    drawer = $('#cc-drawer'),
    veil = $('#cc-scrim'),
    summary = $('#cc-reading')
  let surface = $('#cc-stage')
  const overlay = $('#cc-names'),
    ctx = overlay.getContext('2d')
  const catalog = catalogue(),
    direct = director(catalog)
  const poster = shot(-1)
  root.style.backgroundImage = 'url(' + poster + ')'
  let sound = new Audio(),
    audioSrc = URL.createObjectURL(new Blob([data('beyond')], { type: 'audio/mpeg' }))
  sound.preload = 'auto'
  sound.src = audioSrc
  let engine,
    disposed = false,
    mode = 'cover',
    playing = false,
    subMode = 0,
    at = 0,
    muted = false,
    rate = 1,
    lastChapter = -1
  let manual = false,
    base = 0,
    baseAt = 0,
    idleAt = 0,
    handle,
    lastFrame = 0,
    dirty = true,
    labelsOn = true
  let pan = levels[3][1],
    transition,
    hits = [],
    zoomR = pan.r,
    selected = null,
    previous = pan
  let jumpBack = false,
    wasPlaying = false,
    lastActive,
    filter = 0,
    slow = 0,
    quality = 1
  let preloadAt = msec(),
    seekHold = false,
    seekPlay = false,
    subLast = ''
  const inputs = new AbortController(),
    signal = inputs.signal
  const listen = (el, type, fn, extra = {}) => el.addEventListener(type, fn, { signal, ...extra })
  let diff = 0
  const current = () =>
    playing ? clamp(manual ? baseAt + (msec() - base) * rate : sound.currentTime, 0, duration) : at
  const active = () => {
    idleAt = msec()
    root.classList.remove('resting')
    dirty = true
  }
  function setMode(m) {
    mode = m
    root.dataset.mode = mode
    lastChapter = -1
    active()
    if (m !== 'film') stop()
    if (m === 'atlas') {
      $('#cc-resume span').textContent = at > 0.25 && at < duration - 0.5 ? 'Resume film' : 'Play film'
    }
  }
  function stop() {
    if (playing) at = current()
    playing = false
    sound.pause()
    root.classList.remove('rolling', 'resting')
    $('#cc-play').innerHTML = ico('Play', 20)
    dirty = true
  }
  function silence() {
    if (disposed || manual || !playing) return
    manual = true
    base = msec()
    baseAt = at
    notice('Sound could not load. Continuing with captions.')
    if (subMode === 2) setCaptions(0)
  }
  function play(time = at) {
    if (!engine) {
      jumpBack = time
      return
    }
    closePanel(false)
    if (mode !== 'film') setMode('film')
    at = clamp(time, 0, duration)
    if (at >= duration - 0.03) at = 0
    manual = false
    sound.currentTime = at
    sound.playbackRate = rate
    sound.muted = muted
    playing = true
    root.classList.add('rolling')
    $('#cc-play').innerHTML = ico('Pause', 21)
    active()
    sound.play().catch((e) => {
      if (e.name !== 'AbortError') silence()
    })
  }
  function seek(t) {
    at = clamp(t, 0, duration)
    if (manual) {
      base = msec()
      baseAt = at
    } else sound.currentTime = at
    dirty = true
  }
  function next(step) {
    const j = stage(current()) + step
    if (j >= scenes.length) {
      seek(duration)
      setMode('end')
      return
    }
    const t = scenes[Math.max(0, j)].start
    if (playing) play(t)
    else seek(t)
    active()
  }
  function toggle() {
    if (playing) stop()
    else play()
  }
  function changeSpeed() {
    const t = current()
    rate = { 1: 1.25, 1.25: 1.5, 1.5: 2, 2: 0.75, 0.75: 1 }[rate]
    baseAt = t
    base = msec()
    sound.playbackRate = rate
    $('#cc-rate').textContent = rate + '×'
  }
  function setCaptions(n) {
    subMode = n
    const name = ['English', 'Roman Urdu', 'Captions off'][n]
    $('#cc-lang span').textContent = ['EN', 'UR', 'Off'][n]
    $('#cc-lang').title = name + ' · Switch captions'
    $('#cc-lang').setAttribute('aria-label', 'Subtitles · ' + name)
    $('#cc-sub').lang = ['en', 'ur-Latn', 'en'][n]
    try {
      localStorage.cosmosCaptions = String(n)
    } catch {}
    dirty = true
  }
  try {
    setCaptions(clamp(parseInt(localStorage.cosmosCaptions) || 0, 0, 2))
  } catch {
    setCaptions(0)
  }
  function cc() {
    setCaptions((subMode + 1) % 3)
    notice(['English subtitles', 'Roman Urdu subtitles', 'Subtitles off'][subMode])
  }
  function mute() {
    muted = !muted
    sound.muted = muted
    const b = $('#cc-sound')
    b.title = muted ? 'Unmute film' : 'Mute film'
    b.setAttribute('aria-label', b.title)
    b.innerHTML = ico(muted ? 'VolumeX' : 'Volume2', 19)
  }
  async function full() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await root.requestFullscreen()
    } catch {
      notice('Use full screen from your browser menu.')
    }
  }
  function filmUI(t, i) {
    const c = scenes[i]
    if (i !== lastChapter) {
      lastChapter = i
      $('#cc-chapter').innerHTML =
        `<small>${fmt(i + 1)} &nbsp; / &nbsp; 14</small><h2>${c.name}</h2><p>${c.tag}</p>`
    }
    $('#cc-chapter').style.opacity = playing ? smooth((Math.min(t - c.start, c.end - t) + 0.07) / 1.15) : 1
    let line = c.lines.find(([a, b]) => t >= a - 0.12 && t < b + 0.32)
    const copy = line && subMode < 2 ? line[subMode + 2] : ''
    if (copy !== subLast) {
      $('#cc-sub').textContent = copy
      subLast = copy
    }
    const period = clock(t)
    if ($('#cc-clock').textContent !== period) $('#cc-clock').textContent = period
    if (!seekHold) $('#cc-time').value = t
    root.style.setProperty('--progress', (100 * t) / duration + '%')
  }
  function panel(markup) {
    if (!drawer.hidden) return
    lastActive = document.activeElement
    wasPlaying = playing
    stop()
    drawer.innerHTML = markup
    drawer.hidden = false
    veil.hidden = false
    root.classList.add('panel-open')
    on('cc-dismiss', () => closePanel(true))
    $(drawer.querySelector('input') ? '#cc-query' : '#cc-dismiss').focus()
  }
  function closePanel(resume = true) {
    if (drawer.hidden) return
    drawer.hidden = veil.hidden = true
    drawer.innerHTML = ''
    root.classList.remove('panel-open')
    if (lastActive?.isConnected) lastActive.focus({ preventScroll: true })
    const again = wasPlaying
    wasPlaying = false
    if (resume && again) play()
  }
  function find() {
    panel(findMenu())
    filter = 0
    const el = $('#cc-query')
    function results() {
      $('#cc-results').innerHTML = listing(catalog, el.value, filter)
      $('#cc-results').scrollTop = 0
    }
    el.oninput = results
    el.onkeydown = (e) => {
      if (e.key === 'Enter') {
        e.preventDefault()
        e.stopPropagation()
        $('#cc-results button')?.click()
      }
    }
    $('#cc-filters').onclick = (e) => {
      let b = e.target.closest('button')
      if (!b) return
      filter = +b.dataset.filter
      all('#cc-filters button').forEach((x) => x.classList.toggle('active', x === b))
      results()
    }
    results()
  }
  function chapters() {
    panel(chapterMenu())
    const b = drawer.querySelector('[data-jump="' + stage(at) + '"]')
    b?.classList.add('here')
    if (at > 2) b?.scrollIntoView({ block: 'center' })
  }
  function help() {
    panel(aboutMenu())
    on('cc-references', () => save('Cosmos-credits.txt', data('cc-notes'), 'text/plain;charset=utf-8'))
  }
  function home() {
    closePanel(false)
    setMode('cover')
    jumpBack = false
    $('#cc-start').innerHTML =
      ico('Play', 17) +
      (at > 0 && at < duration - 0.5 ? ' Resume ' : ' Play film ') +
      `<span>${clock(at > 0 && at < duration - 0.5 ? at : Math.ceil(duration))}</span>`
  }
  function transit(dest, secs = 1.9) {
    transition = { a: pan, b: dest, t: msec(), duration: reduce() ? 0.01 : secs }
    zoomR = dest.r
    dirty = true
  }
  function cancelMotion() {
    if (transition) {
      transition = null
      zoomR = pan.r
    }
  }
  function level(i, noTween = false) {
    selected = null
    summary.hidden = true
    summary.innerHTML = ''
    root.classList.remove('cc-reading-open')
    if (noTween) {
      transition = null
      pan = levels[i][1]
      zoomR = pan.r
    } else transit(levels[i][1], 1.95)
    dirty = true
  }
  function explore() {
    closePanel(false)
    let was = mode
    setMode('atlas')
    const i = was === 'film' ? stage(at) : -1
    if (i === 2 || i === 3 || i === 4 || i === 0 || i === 13) level(1, true)
    else if (i === 5) level(2, true)
    else if (i === 11) level(5, true)
    else if (i === 10 || i === 12) level(4, true)
    else level(3, true)
    if (i === 6 || i === 7) inspect(catalog.byName[i === 6 ? 'Proxima Centauri' : 'Sirius'])
    if (i === 0 || i === 3 || i === 13) inspect(solar[i === 3 ? 5 : 2])
    if (i === 1) inspect(catalog.byName.Sun)
  }
  function inspect(x) {
    if (!x) return
    closePanel(false)
    if (!selected) previous = transition?.b || pan
    selected = x
    summary.hidden = false
    summary.innerHTML = details(x)
    on('cc-backmap', back)
    on('cc-return', back)
    root.classList.add('cc-reading-open')
    const b = x.k !== undefined
    let dest = pose(
      b ? x.point : x.pos,
      b ? x.r * (x.k === 5 ? 8.3 : 4.8) : x.name === 'Sirius' ? 6.1 : 5.16,
      b && x.k === 2 ? -0.31 : 0.43,
      b && x.k === 5 ? 0.15 : 0.21,
    )
    if (!b && x.i !== 0) dest.focus = x
    if (b) dest.planet = x
    transit(dest, 2.25)
  }
  function back() {
    selected = null
    summary.hidden = true
    root.classList.remove('cc-reading-open')
    transit(previous, 1.85)
  }
  function zoom(logDelta) {
    cancelMotion()
    const radius = selected?.r || 1
    const lo = selected ? radius * 1.65 : 1.65
    const hi = selected ? radius * (selected.k === 5 ? 24 : 14) : LY * 280000
    zoomR = clamp(zoomR * Math.exp(logDelta), lo, hi)
    active()
  }
  const touches = new Map()
  let lastPoint,
    pinch = 0
  const span = () => {
    const [a, b] = [...touches.values()]
    return Math.hypot(a[0] - b[0], a[1] - b[1])
  }
  function down(e) {
    if (mode !== 'atlas') return
    if (e.button !== 0) return
    overlay.setPointerCapture(e.pointerId)
    touches.set(e.pointerId, [e.clientX, e.clientY])
    cancelMotion()
    if (touches.size === 2) pinch = span()
    lastPoint = touches.size === 1 ? [e.clientX, e.clientY] : null
  }
  function move(e) {
    if (mode !== 'atlas' || !touches.has(e.pointerId)) return
    let [x, y] = touches.get(e.pointerId)
    touches.set(e.pointerId, [e.clientX, e.clientY])
    if (touches.size === 2) {
      const s = span()
      if (s > 4 && pinch > 4) zoom(Math.log(pinch / s) * 1.55)
      pinch = s
    } else if (touches.size === 1) {
      const f = 3.45 / Math.min(overlay.clientWidth, overlay.clientHeight)
      pan = { ...pan, a: pan.a - (e.clientX - x) * f, h: clamp(pan.h + (e.clientY - y) * f, -1.5, 1.5) }
      if (lastPoint && Math.hypot(e.clientX - lastPoint[0], e.clientY - lastPoint[1]) > 6) lastPoint = null
    }
    active()
  }
  function up(e) {
    if (!touches.has(e.pointerId)) return
    touches.delete(e.pointerId)
    if (lastPoint && e.type === 'pointerup') {
      const r = overlay.getBoundingClientRect()
      pick(e.clientX - r.left, e.clientY - r.top)
    }
    lastPoint = null
  }
  function pick(x, y) {
    if (!engine || selected) return
    const w = overlay.clientWidth,
      h = overlay.clientHeight,
      cam = engine.cam
    const hit = hits.find(
      (b) =>
        (x >= b.l - 6 && x <= b.l + b.w + 6 && y >= b.ty - 20 && y <= b.ty + 12) ||
        Math.hypot(x - b.x, y - b.y) < 12,
    )
    if (hit) return inspect(hit.action)
    let best = 17,
      choice = null
    if (pan.r < 1200) {
      for (let b of [catalog.byName.Sun, ...solar]) {
        if (pan.r < 7 && b.k !== undefined) continue
        let pos = b.pos || b.point
        let [u, v, ok] = coords(pos, cam, w, h)
        let r = ((b.r || 1) * h * 0.5) / Math.tan((cam.fov * Math.PI) / 360) / cam.position.distanceTo(pos)
        const d = Math.hypot(u - x, v - y) - r
        if (ok && d < best) {
          best = d
          choice = b
        }
      }
    } else if (pan.r < 4.6e6) {
      const matrix = new Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
      const pos = V()
      let idx = -1
      best = 13 ** 2
      for (let i = 0; i < catalog.n; i++) {
        pos.fromArray(catalog.positions, i * 3).applyMatrix4(matrix)
        if (pos.z > 1 || pos.z < -1) continue
        const dist = ((pos.x + 1) * w * 0.5 - x) ** 2 + ((1 - pos.y) * h * 0.5 - y) ** 2
        if (dist < best) {
          idx = i
          best = dist
        }
      }
      if (idx >= 0) choice = catalog.get(idx)
    }
    if (choice) inspect(choice)
  }
  function frame(now) {
    let view = pan
    if (transition) {
      let { a, b, t, duration } = transition
      let k = clamp((now - t) / duration, 0, 1)
      view = fly(a, b, k)
      view.rush = Math.sin(k * Math.PI) ** 2 * 0.86
      let show = k < 0.5 ? a : b
      view.focus = show.focus
      view.planet = show.planet
      if (k >= 1) {
        transition = null
        view = b
      }
      pan = view
    } else {
      const r =
        Math.abs(zoomR - pan.r) < 0.00025 * pan.r
          ? zoomR
          : Math.exp(lerpLog(pan.r, zoomR, 1 - Math.exp(-Math.max(0, diff) * 11)))
      view = { ...pan, r }
      if (!selected) {
        let k = smooth((Math.log10(r) - 5.94) / 1.1)
        view.p = center.clone().multiplyScalar(k)
        if (r > 2e6 && Math.abs(view.h) < 0.01) view.h = 0.01
      }
      pan = view
    }
    return { ...view }
  }
  function lerpLog(a, b, t) {
    return Math.log(a) * (1 - t) + Math.log(b) * t
  }
  function atlasUI(view) {
    if (selected) return
    const idx = levels.reduce(
      (a, b, i) =>
        Math.abs(Math.log(b[1].r / view.r)) < Math.abs(Math.log(levels[a][1].r / view.r)) ? i : a,
      0,
    )
    if (idx === lastChapter) return
    lastChapter = idx
    $('#cc-legend .cc-mapmode').textContent = [
      'Our Sun',
      'Solar System',
      'Oort Cloud',
      'Nearby stars',
      '109,401 stars',
      'Milky Way',
    ][idx]
    $('#cc-legend span').textContent = [
      'G-type star',
      'Compressed orbits',
      'Hypothetical shell',
      'Distances in light-years',
      'HYG 4.1 catalogue',
      'Artist’s view',
    ][idx]
    all('#cc-levels button').forEach((b, i) => b.classList.toggle('active', idx === i))
  }
  function paint() {
    if (disposed || !engine) return
    const now = msec(),
      w = overlay.clientWidth,
      h = overlay.clientHeight
    if (!w || !h) return
    diff = lastFrame ? now - lastFrame : 0
    const once =
      !drawer.hidden || (mode === 'film' && !playing) || (reduce() && mode === 'cover') || mode === 'end'
    if (
      !dirty &&
      (once ||
        (mode === 'atlas' && !transition && zoomR === pan.r && now - lastFrame < 0.042) ||
        (mode === 'cover' && now - lastFrame < 0.031))
    )
      return
    lastFrame = now
    if (!dirty && diff > 0.055 && diff < 0.65 && ++slow > 11 && quality > 0.6) {
      quality *= 0.84
      engine.quality(quality)
      slow = 0
    }
    dirty = false
    let t = now - preloadAt,
      view
    const px = Math.min(2, window.devicePixelRatio || 1)
    if (overlay.width !== Math.round(w * px) || overlay.height !== Math.round(h * px)) {
      overlay.width = Math.round(w * px)
      overlay.height = Math.round(h * px)
    }
    ctx.setTransform(px, 0, 0, px, 0, 0)
    ctx.clearRect(0, 0, w, h)
    let tall = w < h * 0.985
    if (mode === 'cover') {
      if (reduce()) t = 4
      view = {
        ...intro,
        a: intro.a + 0.046 * Math.sin(t * 0.099),
        h: 0.077 * Math.cos(t * 0.111),
        cover: true,
      }
      if (tall) {
        view.x = 0
        view.y = -0.218
        view.r = Math.max(4.4, (6.6 * w) / h)
      } else {
        view.x = 0.222
        view.y = -0.049
        view.r = Math.max(3.95, (5.36 * h) / w)
      }
    } else if (mode === 'film') {
      at = current()
      t = at
      view = direct(t)
      if (tall) {
        view.x *= 0.32
        view.y -= 0.033
        if (view.scene === 7) view.x -= 0.095 * (1 - view.rush)
        if (view.scene === 11) view.r *= 1 + 0.26 * (1 - view.rush)
      }
      filmUI(t, view.scene)
      if (playing && now - idleAt > 3.3 && !seekHold) root.classList.add('resting')
      if (t >= duration - 0.022) {
        finish()
        return
      }
    } else if (mode === 'end') {
      t = duration
      view = direct(t)
    } else {
      view = frame(now)
      if (selected) {
        const k = transition ? smooth((now - transition.t) / transition.duration) : 1
        if (tall) {
          view.y = -0.115 * k
          view.x = selected.name === 'Sirius' ? -0.113 * k : 0
        } else view.x = 0.143 * k
      }
      if (tall && !selected && view.r > 5e6) view.r *= 1 + 0.19 * smooth((view.r - 5e6) / 7e6)
      atlasUI(view)
    }
    const cam = engine.draw(view, t, w, h)
    hits = []
    if ((mode === 'atlas' && labelsOn && !selected) || (mode === 'film' && !engine.lite))
      hits = labels(ctx, w, h, cam, view, catalog, t, mode === 'film', selected)
  }
  function tick() {
    if (disposed) return
    handle = requestAnimationFrame(tick)
    if (!document.hidden) paint()
  }
  function finish() {
    at = duration
    stop()
    at = duration
    setMode('end')
  }
  function keys(e) {
    if (!drawer.hidden) {
      if (e.key === 'Escape') {
        e.preventDefault()
        closePanel(true)
      }
      if (e.key === 'Tab') {
        const options = [...drawer.querySelectorAll('input,a,button')]
        const atStart = e.shiftKey && document.activeElement === options[0],
          atEnd = !e.shiftKey && document.activeElement === options.at(-1)
        if (atStart || atEnd) {
          e.preventDefault()
          options[atStart ? options.length - 1 : 0].focus()
        }
      }
      return
    }
    if (e.altKey || e.ctrlKey || e.metaKey) return
    let k = e.key.toLowerCase()
    if (k === 'f') full()
    else if (k === 'm') mute()
    else if (k === 'c') cc()
    else if (k === 'escape') {
      if (mode === 'atlas' && selected) back()
      else if (mode !== 'cover') home()
      else if (!solo) location.hash = 'home'
    } else if (k === ' ' && !(e.target.matches('button:focus-visible') && e.target.id !== 'cc-play')) {
      if (mode === 'film') toggle()
      else if (mode === 'cover' || mode === 'end') play()
      else return
    } else if (mode === 'film' && k.startsWith('arrow') && e.target.id !== 'cc-time')
      next(k === 'arrowleft' || k === 'arrowup' ? -1 : 1)
    else if (mode === 'atlas' && ['+', '=', '-'].includes(k)) zoom(k === '-' ? 0.52 : -0.52)
    else if (mode === 'atlas' && k === '/') find()
    else return
    e.preventDefault()
    active()
  }
  const bindings = {
    title: home,
    intro: home,
    start: () => play(),
    play: toggle,
    prev: () => next(-1),
    next: () => next(1),
    sound: mute,
    lang: cc,
    full: full,
    about: help,
    left: () => $('#cc-strip').scrollBy({ left: -root.clientWidth * 0.7, behavior: 'smooth' }),
    right: () => $('#cc-strip').scrollBy({ left: root.clientWidth * 0.7, behavior: 'smooth' }),
    list: chapters,
    show: chapters,
    replay: () => play(0),
    explore: explore,
    free: explore,
    endExplore: explore,
    rate: changeSpeed,
    find: find,
    resume: () => play(),
    scrim: () => closePanel(true),
    plus: () => zoom(-0.83),
    minus: () => zoom(0.83),
    reset: () => level(3),
    tags: () => {
      labelsOn = !labelsOn
      $('#cc-tags').classList.toggle('dim', !labelsOn)
      active()
    },
  }
  for (let [k, fn] of Object.entries(bindings)) on('cc-' + k, fn)
  listen(root, 'click', (e) => {
    const b = e.target.closest('button')
    if (!b) return
    if (b.dataset.jump !== undefined) {
      closePanel(false)
      play(scenes[+b.dataset.jump].start)
    }
    if (b.dataset.level !== undefined) level(+b.dataset.level)
    if (b.dataset.pick !== undefined) {
      const n = b.dataset.pick
      inspect(n[0] === 'p' ? solar[+n.slice(1)] : catalog.get(+n))
    }
  })
  listen(document, 'visibilitychange', () => {
    if (document.hidden && playing) stop()
    else active()
  })
  listen(document, 'keydown', keys)
  listen(window, 'resize', active)
  listen(document, 'fullscreenchange', () => {
    $('#cc-full').innerHTML = ico(document.fullscreenElement ? 'Minimize' : 'Maximize')
    active()
  })
  if (!root.requestFullscreen) $('#cc-full').hidden = true
  listen(sound, 'ended', () => {
    if (mode === 'film' && !manual) finish()
  })
  listen(root, 'pointermove', () => {
    if (mode === 'film') active()
  })
  listen(root, 'focusin', active)
  listen(root, 'pointerdown', active)
  listen(overlay, 'pointerdown', down)
  listen(overlay, 'pointermove', move)
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) listen(overlay, event, up)
  listen(
    overlay,
    'wheel',
    (e) => {
      if (mode === 'atlas') {
        e.preventDefault()
        zoom(clamp(e.deltaY * 0.003, -1.22, 1.22))
      }
    },
    { passive: false },
  )
  listen(overlay, 'click', (e) => {
    if (mode !== 'film') return
    if (e.pointerType === 'touch') active()
    else toggle()
  })
  const track = $('#cc-time')
  listen(track, 'input', () => {
    if (!seekHold) {
      seekHold = true
      seekPlay = playing
      stop()
    }
    seek(+track.value)
    active()
  })
  function release() {
    if (seekHold) {
      seekHold = false
      if (seekPlay) play(at)
    }
  }
  listen(track, 'change', release)
  listen(track, 'pointercancel', release)
  listen(track, 'blur', release)
  function dispose() {
    disposed = true
    inputs.abort()
    cancelAnimationFrame(handle)
    sound.pause()
    sound.removeAttribute('src')
    sound.load()
    URL.revokeObjectURL(audioSrc)
    engine?.dispose()
    engine = null
    document.body.classList.remove('cosmos-open')
  }
  onExit(dispose)
  async function boot(lite = false) {
    if (disposed) return
    let result
    try {
      result = lite ? await liteEngine(surface, catalog) : await createEngine(surface, catalog)
    } catch (err) {
      if (disposed) return
      if (lite) {
        $('#cc-load').textContent = 'Graphics unavailable. Open the complete file in Chrome or Edge.'
        return
      }
      const fresh = surface.cloneNode(false)
      surface.replaceWith(fresh)
      surface = fresh
      return boot(true)
    }
    if (disposed) {
      result.dispose()
      return
    }
    engine = result
    if (lite) {
      $('#cc-lite').hidden = false
    } else
      listen(
        surface,
        'webglcontextlost',
        () => {
          if (disposed) return
          cancelAnimationFrame(handle)
          const fresh = surface.cloneNode(false)
          surface.replaceWith(fresh)
          surface = fresh
          engine = null
          boot(true)
        },
        { once: true },
      )
    root.style.backgroundImage = 'none'
    dirty = true
    tick()
    $('#cc-load').hidden = true
    root.classList.add('ready')
    if (jumpBack !== false) {
      let t = jumpBack
      jumpBack = false
      play(t)
    }
  }
  boot()
}
