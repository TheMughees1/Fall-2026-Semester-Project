import {
  $,
  all,
  on,
  btn,
  ico,
  field,
  select,
  input,
  esc,
  val,
  save,
  sample,
  notice,
  onExit,
  must,
  fileCheck,
  canvasBlob,
  size,
  wait,
} from './ui.js'
import { canvas, decodePicture, paint } from './paper-engine'
import { scanner } from './scan'
const put = (id, name, ic, klass = '', extra = '') => btn(id, name, ic, 'btn ' + klass, extra)
const pass = () =>
  '<details><summary>Protected PDF?</summary>' +
  field('Open password', input('stPass', '', 'type="password" autocomplete="off"')) +
  '<small>Use the correct password. The new copy will be unprotected.</small></details>'
export function studio(root, [id, title, icon, desc], portable, convert) {
  let live = true,
    running = false,
    cleaners = []
  root.innerHTML = `<div class="studio" data-tool="${id}"><div class="st-intro"><i>${ico(icon, 25)}</i><div><h2>${title}</h2><p>${desc}</p></div></div><div id="st-status" role="status"></div><div id="st-ui"></div></div>`
  const host = $('#st-ui'),
    status = $('#st-status')
  function report(msg, error = false) {
    status.textContent = msg
    status.classList.toggle('fail', error)
    if (error && status.getBoundingClientRect().top < 0) status.scrollIntoView({ block: 'center' })
  }
  const guard =
    (fn) =>
    async (...args) => {
      if (!live || running) return
      running = true
      host.inert = true
      report('Working on this device…')
      try {
        await fn(...args)
        if (live && status.textContent === 'Working on this device…') report('')
      } catch (e) {
        if (live) report(e?.message || 'Unable to open that file. Try a smaller, clear copy.', true)
      } finally {
        running = false
        host.inert = false
        if (!live) cleanup()
      }
    }
  function cleanup() {
    cleaners.splice(0).forEach((fn) => fn())
  }
  onExit(() => {
    live = false
    if (!running) cleanup()
  })
  const api = {
    id,
    host,
    guard,
    live: () => live,
    report,
    release: (f) => cleaners.push(f),
    portable,
    convert,
    file: (name, bytes, mime) => {
      if (live) {
        save(name, bytes, mime)
        report('Download ready · ' + name + ' · ' + size(bytes.length || bytes.size))
      }
    },
    savePDF: (r) => api.file(r.name, r.bytes, 'application/pdf'),
    hook: (id, fn, event = 'click') => on(id, guard(fn), event),
    drop: (node, load) => {
      node.ondragover = (e) => {
        e.preventDefault()
        node.classList.add('drag')
      }
      node.ondragleave = () => node.classList.remove('drag')
      node.ondrop = (e) => {
        e.preventDefault()
        node.classList.remove('drag')
        load(Array.from(e.dataTransfer.files))
      }
    },
  }
  if (['scan', 'enhance'].includes(id)) scanner(api)
  else if (id === 'compare') compare(api)
  else editor(api)
}
function editor({ id, host, guard, report, release, portable, hook, drop, savePDF, live }) {
  let doc,
    index = 0,
    current,
    allOps,
    redo = [],
    zoom = 100,
    active = id === 'sign' ? 'signature' : id === 'redact' ? 'redact' : 'text',
    stamp,
    drag,
    edge,
    selected = null
  const modes = {
    text: ['Add text', 'Type', 'Enter your text, then click the page to place it.'],
    replace: [
      'Edit line',
      'FilePenLine',
      'Select an outlined line, edit it and apply. The new text fits the same space on white. Use Add text on scans.',
    ],
    highlight: ['Highlight', 'Highlighter', 'Drag across a passage to highlight it.'],
    pen: ['Draw', 'PenLine', 'Draw directly on the page.'],
    signature: ['Sign', 'Signature', 'Draw your signature in place. Use Image for a saved signature.'],
    stamp: ['Image', 'ImagePlus', 'Choose a picture, then click the page to place it.'],
    box: ['Box', 'Square', 'Drag a rectangle around an area.'],
    arrow: ['Arrow', 'ArrowUpRight', 'Drag from the tail to the tip.'],
    redact: [
      'Redact',
      'Eraser',
      'Drag a black rectangle over every private area. This forces a flattened export.',
    ],
    move: ['Move', 'Move', 'Drag a mark to reposition it. Edited lines and redactions stay fixed.'],
  }
  function openForm() {
    host.innerHTML = `<div class="st-load"><div class="box flow"><button class="drop" id="st-upload">${ico('FileUp', 32)}Open a PDF<small>Choose a file or drop here · 32 MB</small></button><input id="st-in" hidden type="file" accept=".pdf,application/pdf">${pass()}${put('st-demo', 'Try a sample PDF', 'CirclePlay', 'flat')}</div>
 <div class="st-guide box"><h3>Make a new copy</h3><p>Choose a page, mark it up and review the result. The original stays unchanged.</p><div>${Object.values(
   modes,
 )
   .slice(0, 9)
   .map(([n, ic]) => `<span>${ico(ic, 17)}${n}</span>`)
   .join(
     '',
   )}</div><small>A drawn signature is a visual mark. For sensitive details, use Redact and check the exported pages.</small></div></div>`
    const load = guard(async (files) => {
      if (!files.length) {
        report('')
        return
      }
      must(files.length === 1, 'Open one PDF at a time.')
      fileCheck(files, ['pdf'])
      report('Opening the local PDF engine…')
      const engine = await portable()
      doc = await engine.paperOpen(files[0], val('stPass'))
      const ref = doc
      release(() => ref.close())
      if (!live()) return
      index = 0
      zoom = 100
      allOps = Array.from({ length: doc.n }, () => [])
      redo = []
      stamp = null
      current = await doc.page(0, 2050, true)
      if (!live()) return
      display(files[0].name)
      report('')
    })
    on('st-upload', () => $('#st-in').click())
    on(
      'st-in',
      (e) => {
        load(Array.from(e.target.files))
        e.target.value = ''
      },
      'change',
    )
    on('st-demo', () => load([sample('Physics', 'pdf')]))
    drop($('#st-upload'), load)
  }
  function display(fileName) {
    host.innerHTML = `<div class="st-editor"><div class="st-actions"><div class="st-name">${ico('FileText')}<b>${esc(fileName)}</b></div><div class="st-row">
 ${put('st-new', 'Change file', 'FileUp') + put('st-save', 'Download PDF', 'Download', 'primary')}</div></div>
 <div class="editmodes">${Object.entries(modes)
   .map(([k, [label, ic]]) => `<button data-pen="${k}">${ico(ic, 18)}${label}</button>`)
   .join('')}</div>
 <div class="st-columns"><div class="st-pad"><div class="st-pager">
 ${put('st-prev', '', 'ChevronLeft', 'sq', 'aria-label="Previous page"')}<label>Page <select id="st-pg">${Array.from({ length: doc.n }, (_, i) => `<option>${i + 1}</option>`).join('')}</select> / ${doc.n}</label>${put('st-next', '', 'ChevronRight', 'sq', 'aria-label="Next page"')}
 <div class="st-fill"></div>${put('st-out', '', 'ZoomOut', 'sq', 'aria-label="Zoom out"')}<b id="st-scale">100%</b>${put('st-plus', '', 'ZoomIn', 'sq', 'aria-label="Zoom in"')}</div>
 <div class="st-scroll"><div id="st-page"><canvas id="st-sheet" aria-label="PDF preview"></canvas><canvas id="st-ink" aria-label="Draw or add text here"></canvas></div></div></div>
 <aside class="st-options box flow"><h3 id="st-title"></h3><p id="st-tip"></p>
 <div id="st-writing">${field('Text', '<textarea id="st-text" dir="auto" rows="3" maxlength="380" placeholder="Type a note…"></textarea>')}
 <label class="st-check"><input type="checkbox" id="st-bold"> Bold</label>${put('st-apply', 'Apply line edit', 'Check', 'primary')}</div>
 <div id="st-picture">${field('PNG, JPG or WebP', '<input id="st-img" type="file" accept=".jpg,.jpeg,.png,.webp">')}</div>
 <div id="st-style">${field('Ink colour', '<input id="st-color" type="color" value="#1d3bc5">')}<div class="st-palette">${['#182339', '#ffffff', '#ffda28', '#ff475c', '#1d3bc5', '#00a497'].map((c) => `<button data-swatch="${c}" aria-label="Choose ${c}" style="background:${c}"></button>`).join('')}</div></div>
 <label id="st-sz"><span>Size <b></b></span><input id="st-weight" type="range" min="1" max="100"></label>
 <div class="st-row">${put('st-undo', 'Undo', 'Undo2') + put('st-redo', 'Redo', 'Redo2')}</div>
 ${put('st-clear', 'Clear this page', 'Trash2', 'flat')}
 <label class="st-check"><input id="st-flat" type="checkbox"> Flatten every page</label>
 <small id="st-instructions"></small><small id="st-count"></small></aside></div></div>`
    const c = $('#st-ink')
    c.onpointerdown = start
    c.onpointermove = move
    c.onpointerup = finish
    c.onpointercancel = cancel
    all('[data-pen]').forEach((b) => (b.onclick = () => mode(b.dataset.pen)))
    all('[data-swatch]').forEach((b) => (b.onclick = () => ($('#st-color').value = b.dataset.swatch)))
    on('st-weight', label, 'input')
    hook(
      'st-img',
      async (e) => {
        const f = e.target.files[0]
        if (!f) return
        fileCheck([f], ['jpg', 'png', 'jpeg', 'webp'])
        const b = await createImageBitmap(f)
        try {
          const s = Math.min(1, 1600 / Math.max(b.width, b.height))
          stamp = canvas(b.width * s, b.height * s)
          stamp.getContext('2d').drawImage(b, 0, 0, stamp.width, stamp.height)
        } finally {
          b.close()
        }
        report('Image ready. Click the page to place it.')
      },
      'change',
    )
    on('st-apply', () => {
      if (!selected) return report('Click a line on the page first.', true)
      const line = {
        ...selected,
        type: 'replace',
        words: val('st-text').replace(/\n/g, ' '),
        ink: val('st-color'),
        size: Math.min(selected.h, (+val('st-weight') * current.surface.width) / 650),
        bold: $('#st-bold').checked,
      }
      change([
        ...allOps[index].filter((a) => a.type !== 'replace' || a.x !== line.x || a.y !== line.y),
        line,
      ])
      selected = null
      $('#st-text').value = ''
      draw()
    })
    on('st-undo', () => undo(-1))
    on('st-redo', () => undo(1))
    on('st-clear', () => {
      if (allOps[index].length && confirm('Clear the changes on this page?')) change([])
    })
    on('st-new', () => {
      if (!allOps.some((r) => r.length) || confirm('Leave this document and discard unsaved edits?')) {
        doc.close()
        current = null
        openForm()
        report('')
      }
    })
    hook('st-prev', () => turn(index - 1))
    hook('st-next', () => turn(index + 1))
    hook('st-pg', (e) => turn(+e.target.value - 1), 'change')
    on('st-plus', () => resize(25))
    on('st-out', () => resize(-25))
    on('st-flat', draw, 'change')
    hook('st-save', async () => {
      const r = await doc.exportPDF(allOps, $('#st-flat').checked, report)
      savePDF(r)
    })
    documentState = []
    mode(active)
    repaint()
  }
  let documentState = []
  function change(list) {
    if (allOps.reduce((s, r) => s + r.length, 0) >= 450 && list.length > allOps[index].length)
      return report('Download before adding more marks.', true)
    documentState.push([index, allOps[index]])
    if (documentState.length > 80) documentState.shift()
    allOps[index] = list
    redo = []
    report('')
    draw()
  }
  function undo(dir) {
    const from = dir < 0 ? documentState : redo,
      to = dir < 0 ? redo : documentState
    let at = from.findLastIndex((x) => x[0] === index)
    if (at < 0) return
    to.push([index, allOps[index]])
    allOps[index] = from.splice(at, 1)[0][1]
    selected = null
    draw()
  }
  function resize(d) {
    zoom = Math.min(300, Math.max(65, zoom + d))
    $('#st-page').style.width = zoom + '%'
    $('#st-scale').textContent = zoom + '%'
  }
  async function turn(i) {
    const next = await doc.page(i, 2050, true)
    if (!live()) return
    current = next
    index = i
    repaint()
    report('')
  }
  function repaint() {
    selected = null
    drag = null
    const pic = current.surface
    for (const c of [$('#st-ink'), $('#st-sheet')]) {
      c.width = pic.width
      c.height = pic.height
    }
    $('#st-sheet').getContext('2d').drawImage(pic, 0, 0)
    $('#st-pg').value = index + 1
    $('#st-prev').disabled = !index
    $('#st-next').disabled = index >= doc.n - 1
    $('.st-scroll').scrollTo(0, 0)
    resize(0)
    draw()
  }
  function label() {
    $('#st-sz b').textContent = val('st-weight')
  }
  function mode(k) {
    active = k
    drag = null
    selected = null
    report('')
    const text = ['text', 'replace'].includes(k)
    all('[data-pen]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.pen === k))
    $('#st-title').textContent = modes[k][0]
    $('#st-tip').textContent = modes[k][2]
    $('#st-writing').hidden = !text
    $('#st-picture').hidden = k !== 'stamp'
    $('#st-apply').hidden = k !== 'replace'
    $('#st-style').hidden = ['move', 'stamp', 'redact'].includes(k)
    $('#st-sz').hidden = ['highlight', 'move', 'redact'].includes(k)
    $('#st-weight').value = text ? 16 : k === 'stamp' ? 24 : k === 'signature' ? 2 : 3
    label()
    $('#st-color').value =
      k === 'highlight' ? '#ffdf24' : k === 'replace' || k === 'signature' ? '#152340' : '#234edb'
    $('#st-ink').style.cursor = k === 'move' ? 'move' : text ? 'text' : 'crosshair'
    draw()
  }
  function pt(e) {
    const c = $('#st-ink'),
      a = c.getBoundingClientRect()
    return [
      Math.min(c.width, Math.max(0, ((e.clientX - a.left) * c.width) / a.width)),
      Math.min(c.height, Math.max(0, ((e.clientY - a.top) * c.height) / a.height)),
    ]
  }
  function draw() {
    const c = $('#st-ink'),
      g = c.getContext('2d')
    g.clearRect(0, 0, c.width, c.height)
    for (const [i, op] of allOps[index].entries()) if (i !== drag?.idx) paint(g, op)
    if (drag?.item) paint(g, drag.item)
    if (active === 'replace') {
      g.strokeStyle = '#1171e580'
      g.lineWidth = 2
      for (const a of current.lines) g.strokeRect(a.x, a.y, a.w, a.h)
      if (selected) {
        g.fillStyle = '#217bf944'
        g.fillRect(selected.x, selected.y, selected.w, selected.h)
      }
    }
    $('#st-count').textContent =
      allOps[index].length +
      ' marks on this page · ' +
      allOps.filter((a) => a.length).length +
      ' pages changed'
    $('#st-undo').disabled = !documentState.some((x) => x[0] === index)
    $('#st-redo').disabled = !redo.some((x) => x[0] === index)
    let redact = allOps.some((r) => r.some((x) => x.type === 'redact'))
    $('#st-flat').disabled = redact
    if (redact) $('#st-flat').checked = true
    $('#st-instructions').textContent = $('#st-flat').checked
      ? 'Image-only PDF. All pages are rebuilt without hidden text or attachments. Review all covered areas before sharing.'
      : 'Edited text lines and rotated pages may be rebuilt as images. Other marks overlay the original. Use Redact for confidential text.'
  }
  function start(e) {
    if (drag || e.button !== 0) return
    report('')
    const [x, y] = pt(e),
      c = $('#st-ink'),
      weight = (+val('st-weight') * c.width) / 650,
      item = { x, y, type: active, weight, ink: val('st-color') }
    if (active === 'text') {
      let words = val('st-text').trim()
      if (!words) {
        $('#st-text').focus()
        return report('Enter text in the Text field first.', true)
      }
      let g = c.getContext('2d')
      g.font = ($('#st-bold').checked ? 'bold ' : '') + weight + 'px Arial'
      let w = Math.min(c.width, Math.max(...words.split('\n').map((l) => g.measureText(l).width)) + 3),
        h = weight * 1.18 * words.split('\n').length
      if (h > c.height) return report('Choose smaller text.', true)
      return change([
        ...allOps[index],
        {
          ...item,
          x: Math.min(x, c.width - w),
          y: Math.min(y, c.height - h),
          words,
          w,
          h,
          size: weight,
          bold: $('#st-bold').checked,
        },
      ])
    }
    if (active === 'replace') {
      selected = current.lines.find((a) => x >= a.x && x <= a.x + a.w && y >= a.y && y <= a.y + a.h)
      if (!selected) {
        draw()
        return report(
          'Select an outlined text line. For a photo or scan use Add text or PDF to Word with OCR.',
          true,
        )
      }
      $('#st-text').value =
        allOps[index].find((a) => a.type === 'replace' && a.x === selected.x && a.y === selected.y)
          ?.words ?? selected.words
      $('#st-weight').value = Math.round(((selected.size || selected.h * 0.77) * 650) / c.width)
      label()
      draw()
      $('#st-text').focus()
      return
    }
    if (active === 'stamp') {
      if (!stamp) return report('Select an image first.', true)
      const w = Math.min((c.width * +val('st-weight')) / 100, (c.height * stamp.width) / stamp.height),
        h = (w * stamp.height) / stamp.width
      return change([
        ...allOps[index],
        { ...item, x: Math.min(x, c.width - w), y: Math.min(y, c.height - h), w, h, photo: stamp },
      ])
    }
    if (active === 'move') {
      const idx = allOps[index].findLastIndex(
        (o) =>
          !['replace', 'redact'].includes(o.type) &&
          (o.path
            ? o.path.some((p) => Math.hypot(p[0] - x, p[1] - y) < 26)
            : x >= Math.min(o.x, o.x + o.w) - 6 &&
              x <= Math.max(o.x, o.x + o.w) + 6 &&
              y >= Math.min(o.y, o.y + o.h) - 6 &&
              y <= Math.max(o.y, o.y + o.h) + 6),
      )
      if (idx < 0) return report('Pick a movable mark on this page.', true)
      drag = { idx, x, y, item: { ...allOps[index][idx] } }
    } else {
      if (active === 'pen' || active === 'signature') item.path = [[x, y]]
      item.w = item.h = 0
      drag = { x, y, item }
    }
    c.setPointerCapture(e.pointerId)
    drag.pointer = e.pointerId
    draw()
  }
  function move(e) {
    if (!drag || drag.pointer !== e.pointerId) return
    const [x, y] = pt(e),
      o = drag.item
    if (drag.idx != null) {
      const old = allOps[index][drag.idx],
        dx = x - drag.x,
        dy = y - drag.y
      o.x = old.x + dx
      o.y = old.y + dy
      if (o.path) o.path = old.path.map((p) => [p[0] + dx, p[1] + dy])
    } else if (o.path) {
      if (o.path.length < 12000) o.path.push([x, y])
    } else {
      o.w = x - o.x
      o.h = y - o.y
    }
    draw()
  }
  function cancel() {
    drag = null
    draw()
  }
  function finish(e) {
    if (!drag || drag.pointer !== e.pointerId) return
    move(e)
    let { item, idx } = drag
    drag = null
    if (!item.path && Math.abs(item.w) + Math.abs(item.h) < 6) return cancel()
    if (!item.path && item.type !== 'arrow') {
      if (item.w < 0) {
        item.x += item.w
        item.w *= -1
      }
      if (item.h < 0) {
        item.y += item.h
        item.h *= -1
      }
    }
    const next = allOps[index].slice()
    if (idx != null) next[idx] = item
    else next.push(item)
    change(next)
  }
  openForm()
}
function compare({ host, hook, portable, report, release, file, live }) {
  host.innerHTML = `<div class="box flow"><div class="st-pair">${['Original PDF', 'Revised PDF'].map((name, i) => field(name, `<input type="file" accept=".pdf" id="pair${i}">`)).join('')}</div>${pass()}
 <div class="st-row">${put('pairRun', 'Compare pages', 'Columns2', 'primary') + put('pairSample', 'Try a sample', 'CirclePlay', 'flat')}</div></div>
 <div id="pairResult" hidden class="box flow"><div class="st-row"><label>Page <select id="pairPg"></select></label>${field('Difference threshold', '<input type="range" min="5" max="180" value="40" id="pairTol">') + put('pairSave', 'Save comparison', 'Download')}</div>
 <p id="pairStats"></p><div class="st-diff"><div>Original<canvas id="pairA"></canvas></div><div>Revised<canvas id="pairB"></canvas></div><div>Changed pixels<canvas id="pairDiff"></canvas></div></div><small>Magenta marks visual differences at preview resolution. Layout shifts and font rendering can change the score.</small></div>`
  let a, b
  async function load(x, y) {
    must(x && y, 'Choose an original and a revised PDF.')
    fileCheck([x, y], ['pdf'])
    const engine = await portable(),
      v = await engine.paperOpen(x, val('stPass'))
    release(() => v.close())
    const w = await engine.paperOpen(y, val('stPass'))
    release(() => w.close())
    a?.close()
    b?.close()
    a = v
    b = w
    if (!live()) return
    $('#pairPg').innerHTML = Array.from(
      { length: Math.max(a.n, b.n) },
      (_, i) => '<option>' + (i + 1) + '</option>',
    ).join('')
    await page()
  }
  async function page() {
    const i = +val('pairPg') - 1
    const [x, y] = await Promise.all(
      [a, b].map(async (doc) => (i < doc.n ? (await doc.page(i, 1260)).surface : null)),
    )
    if (!live()) return
    const W = Math.max(x?.width || 0, y?.width || 0),
      H = Math.max(x?.height || 0, y?.height || 0)
    for (const [k, src] of [
      ['pairA', x],
      ['pairB', y],
    ]) {
      const c = $('#' + k)
      c.width = W
      c.height = H
      const g = c.getContext('2d')
      g.fillStyle = 'white'
      g.fillRect(0, 0, W, H)
      if (src) g.drawImage(src, 0, 0)
    }
    $('#pairResult').hidden = false
    diff()
    report('')
  }
  function diff() {
    const A = $('#pairA'),
      B = $('#pairB'),
      D = $('#pairDiff'),
      w = (D.width = A.width),
      h = (D.height = A.height)
    const x = A.getContext('2d').getImageData(0, 0, w, h),
      y = B.getContext('2d').getImageData(0, 0, w, h)
    let count = 0,
      limit = +val('pairTol'),
      i = +val('pairPg')
    for (let k = 0; k < x.data.length; k += 4) {
      const u = x.data,
        v = y.data
      let gap = Math.max(
        Math.abs(v[k] - u[k]),
        Math.abs(v[k + 1] - u[k + 1]),
        Math.abs(v[k + 2] - u[k + 2]),
      )
      if (gap > limit) {
        count++
        u[k] = 238
        u[k + 1] = 17
        u[k + 2] = 118
      } else {
        u[k] = u[k + 1] = u[k + 2] = 155 + u[k] * 0.39
      }
    }
    D.getContext('2d').putImageData(x, 0, 0)
    $('#pairStats').textContent =
      'Page ' +
      i +
      ' · ' +
      (i > a.n
        ? 'Added page'
        : i > b.n
          ? 'Removed page'
          : ((count * 100) / (w * h)).toFixed(3) + '% of pixels changed') +
      ' · ' +
      a.n +
      ' vs ' +
      b.n +
      ' pages'
  }
  hook('pairRun', () => load($('#pair0').files[0], $('#pair1').files[0]))
  hook('pairSample', async () => {
    const f = sample('Physics', 'pdf'),
      engine = await portable(),
      copy = await engine.convert('watermark', [f], { mark: 'REVISED', opacity: 72 })
    await load(f, new File([copy.bytes], 'Revised.pdf', { type: 'application/pdf' }))
  })
  hook('pairPg', page, 'change')
  on('pairTol', diff, 'input')
  hook('pairSave', async () => {
    const c = $('#pairA'),
      out = canvas(c.width * 3, c.height + 80),
      g = out.getContext('2d')
    g.fillStyle = '#0a2148'
    g.fillRect(0, 0, out.width, 80)
    g.fillStyle = 'white'
    g.font = 'bold 23px Arial'
    ;['Original', 'Revised', 'Changes'].forEach((n, i) => {
      g.fillText(n, c.width * i + 13, 48)
      g.drawImage([c, $('#pairB'), $('#pairDiff')][i], c.width * i, 80)
    })
    file('Comparison-' + val('pairPg') + '.png', await canvasBlob(out), 'image/png')
  })
}
