import {
  $,
  all,
  btn,
  ico,
  on,
  esc,
  val,
  select,
  field,
  input,
  must,
  canvasBlob,
  fileCheck,
  wait,
  textFile,
} from './ui.js'
import { canvas, decodePicture } from './paper-engine'
import { full, clamp, valid, turned, detect, warp, presets, enhance, examplePage } from './filters'
export function scanner({
  id,
  host,
  report,
  guard,
  hook,
  drop,
  portable,
  convert,
  live,
  release,
  file,
  savePDF,
}) {
  const pages = [],
    sources = new Set(),
    names = ['light', 'contrast', 'shadows', 'sharp'],
    sliderNames = ['Brightness', 'Contrast', 'Remove shadows', 'Sharpen']
  let current = 0,
    src,
    poly,
    preview,
    view = 'result',
    drag = -1,
    frame,
    stream,
    token = 0
  const scan = id === 'scan',
    cur = () => pages[current],
    cut = () => $('#scanCut')
  host.innerHTML = `<div class="scanLoad box">
 <input type="file" id="photos" accept=".jpg,.jpeg,.webp,.png,.pdf" multiple hidden>
 <button id="choosePhotos" class="drop">${ico('FileUp', 26)} <b>Add photos or PDF</b> <small>JPG · PNG · WebP · PDF &nbsp; / &nbsp; 24 pages, 32 MB</small></button>
 <div class="flow">${btn('openCamera', 'Open camera', 'Camera', 'primary')} ${btn('mockPhoto', 'Try a sample', 'CirclePlay')}<details><summary>Protected PDF?</summary>${field('PDF password', input('scanPw', '', 'type="password" autocomplete="off"'))}</details>
 <p class="small">Everything stays on this device. Enhanced PDFs contain page images. For editable text choose Word with OCR.</p></div>
 </div>
 <div id="captureBox" hidden><video id="scanFeed" autoplay playsinline muted></video><div class="st-row">${btn('shoot', 'Capture page', 'Camera', 'primary') + btn('stopShot', 'Close camera', 'X')}</div></div>
 <div id="scanMain" hidden><div class="st-actions"><div class="st-row">${btn('morePages', 'Add pages', 'Plus') + btn('anotherShot', 'Camera', 'Camera')}<b id="pageCount"></b></div>
 <div class="st-row">${btn('toPdf', 'Download PDF', 'Download', 'primary')}${btn('toWord', 'Word with OCR', 'FileText')}</div></div>
 <div class="st-columns"><section class="st-pad"><div class="scanViews">${[
   ['result', 'Enhanced'],
   ['original', 'Original'],
   ['crop', 'Crop'],
   ['compare', 'Compare'],
 ]
   .map(([k, n]) => `<button data-view="${k}">${n}</button>`)
   .join('')}</div>
 <div class="scanDesk"><canvas id="scanCut" aria-label="Page preview"></canvas></div>
 <label id="mix" hidden>Before / after<input id="wipe" type="range" min="0" max="100" value="50"></label>
 <div class="st-pager">${btn('scanPrev', '', 'ChevronLeft', 'btn sq', 'aria-label="Previous page"')}<select id="pageList" aria-label="Select a scanned page"></select>${btn('scanNext', '', 'ChevronRight', 'btn sq', 'aria-label="Next page"')}
 ${btn('earlier', '', 'ArrowUp', 'btn sq', 'title="Move earlier" aria-label="Move earlier"') + btn('later', '', 'ArrowDown', 'btn sq', 'title="Move later" aria-label="Move later"') + btn('dropPage', '', 'Trash2', 'btn sq', 'title="Remove page" aria-label="Remove page"')}</div></section>
 <aside class="box st-options flow"><h3>Page controls</h3><div class="st-row">${btn('findPage', 'Find edges', 'ScanLine') + btn('turnPage', 'Rotate', 'RotateCw') + btn('uncrop', 'Full frame', 'Maximize', 'flat')}</div>
 <p id="cropHelp">For a tilted page, choose Crop and move the four corners.</p>
 <div class="scanPresets">${Object.keys(presets)
   .map(
     (key, i) =>
       `<button data-preset="${key}">${['Original', 'Clean', 'Grey', 'B&W', 'Vivid'][i]}</button>`,
   )
   .join('')}</div>
 ${names.map((k, i) => `<label class="st-range"><span>${sliderNames[i]} <b id="val-${k}"></b></span><input id="opt-${k}" type="range" min="${i < 2 ? -50 : 0}" max="${i < 2 ? 65 : 100}" step="1"></label>`).join('')}
 ${btn('allStyle', 'Apply adjustments to all', 'Layers')}
 <div class="st-more">${field('PDF size', select('paperSize', { a4: 'A4 · auto orientation', fit: 'Fit to image' })) + field('Text recognition', select('scanLang', { eng: 'English', urd: 'Urdu', 'eng+urd': 'English + Urdu' }))}</div>
 <div class="st-row">${btn('jpeg', 'JPG', 'Download') + btn('png', 'PNG', 'Download') + btn('readScan', 'Read text', 'ScanText')}</div>
 <small id="dimensions"></small></aside></div><div id="ocrOut" class="box flow" hidden></div></div>`
  const feed = $('#scanFeed'),
    shoot = $('#shoot')
  shoot.disabled = true
  feed.onloadeddata = feed.oncanplay = () => {
    shoot.disabled = !(feed.videoWidth && feed.readyState >= 2 && stream)
  }
  feed.onemptied = () => {
    shoot.disabled = true
  }
  function stop() {
    ++token
    shoot.disabled = true
    stream?.getTracks().forEach((t) => t.stop())
    stream = null
    feed.srcObject = null
    if (live()) $('#captureBox').hidden = true
  }
  release(() => {
    stop()
    cancelAnimationFrame(frame)
    for (const d of sources) d.close()
    sources.clear()
  })
  async function openCamera() {
    if (stream) return
    const seq = ++token
    try {
      must(navigator.mediaDevices?.getUserMedia, 'No camera access')
      const media = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 2400 }, height: { ideal: 1800 } },
        audio: false,
      })
      if (!live() || seq !== token) {
        media.getTracks().forEach((t) => t.stop())
        return
      }
      stream = media
      shoot.disabled = true
      feed.srcObject = media
      $('#captureBox').hidden = false
      await feed.play()
      if (seq !== token || !live()) return
      shoot.disabled = !feed.videoWidth || feed.readyState < 2
      report('Fit the page inside the frame, then capture.')
      $('#captureBox').scrollIntoView({ block: 'center' })
    } catch (e) {
      if (live() && seq === token) {
        stop()
        report(
          'Camera unavailable. Allow camera access in Chrome or Edge, or add a photo from your device.',
          true,
        )
      }
    }
  }
  on('openCamera', openCamera)
  on('anotherShot', openCamera)
  on('stopShot', stop)
  hook('shoot', async () => {
    must(feed.videoWidth && feed.readyState >= 2, 'Wait for the camera to focus.')
    const c = canvas(feed.videoWidth, feed.videoHeight)
    c.getContext('2d').drawImage(feed, 0, 0)
    const f = new File([await canvasBlob(c, 'image/jpeg', 0.96)], 'Camera ' + (pages.length + 1) + '.jpg', {
      type: 'image/jpeg',
    })
    stop()
    if (live()) await add([f])
  })
  function choose() {
    $('#photos').click()
  }
  on('choosePhotos', choose)
  on('morePages', choose)
  const load = guard(add)
  drop($('#choosePhotos'), load)
  on(
    'photos',
    (e) => {
      load(Array.from(e.target.files))
      e.target.value = ''
    },
    'change',
  )
  hook('mockPhoto', async () => {
    const f = new File([await canvasBlob(examplePage(), 'image/jpeg', 0.96)], 'Lab notes.jpg', {
      type: 'image/jpeg',
    })
    if (live()) await add([f], true)
  })
  function entry(f, i, reader) {
    return {
      name: f.name + (reader ? ' · p. ' + (i + 1) : ''),
      f,
      reader,
      make: async () => (reader ? (await reader.page(i, 2450)).surface : decodePicture(f)),
      rotation: 0,
      corners: null,
      preset: 'clean',
      style: { ...presets.clean },
    }
  }
  async function add(list, sample = false) {
    if (!list.length) {
      report('')
      return
    }
    if (stream) stop()
    const existing = [...new Set(pages.map((p) => p.f))]
    fileCheck([...existing, ...list], ['jpg', 'jpeg', 'png', 'webp', 'pdf'])
    const stack = [],
      newDocs = []
    try {
      for (const f of list) {
        if (f.name.toLowerCase().endsWith('.pdf')) {
          const d = await (await portable()).paperOpen(f, val('scanPw'))
          newDocs.push(d)
          must(
            d.n + pages.length + stack.length <= 24,
            'Open up to 24 pages. Use Split PDF for a larger file.',
          )
          for (let n = 0; n < d.n; n++) stack.push(entry(f, n, d))
        } else {
          const pg = entry(f, 0),
            img = await pg.make()
          must(Math.min(img.width, img.height) > 75, 'Choose photos at least 76 pixels wide and tall.')
          pg.corners = scan || sample ? detect(img) || full() : full()
          img.width = 1
          stack.push(pg)
        }
      }
      must(stack.length + pages.length <= 24, 'Add up to 24 pages per scan.')
      if (!live()) {
        newDocs.forEach((x) => x.close())
        return
      }
      const next = pages.length
      pages.push(...stack)
      newDocs.forEach((x) => sources.add(x))
      try {
        await show(next)
      } catch (e) {
        pages.splice(next)
        throw e
      }
    } catch (e) {
      for (const x of newDocs) {
        sources.delete(x)
        x.close()
      }
      throw e
    }
  }
  async function show(i) {
    let p = pages[i],
      original = await p.make()
    must(Math.min(original.width, original.height) > 75, 'Choose a page at least 76 pixels wide and tall.')
    if (!live()) return
    src = turned(original, p.rotation)
    current = i
    poly = p.corners ?? full()
    p.corners = poly
    $('.scanLoad').hidden = true
    $('#scanMain').hidden = false
    $('#ocrOut').hidden = true
    $('#pageList').innerHTML = pages
      .map((p, j) => `<option value="${j}">${j + 1} · ${esc(p.name)}</option>`)
      .join('')
    $('#pageList').value = i
    $('#pageCount').textContent = pages.length + (pages.length === 1 ? ' page' : ' pages')
    $('#scanPrev').disabled = $('#earlier').disabled = i === 0
    $('#scanNext').disabled = $('#later').disabled = i === pages.length - 1
    view = 'result'
    sync()
    refresh()
    report(
      p.corners.some((v, i) => v.some((a, j) => a !== full()[i][j]))
        ? 'Corners detected or adjusted. Check the crop before exporting.'
        : '',
    )
  }
  function sync() {
    const p = cur()
    for (const k of names) {
      $('#opt-' + k).value = p.style[k]
      $('#val-' + k).textContent = p.style[k]
    }
    all('[data-preset]').forEach((b) => b.setAttribute('aria-pressed', p.preset === b.dataset.preset))
  }
  function refresh() {
    if (!live() || !src) return
    $('#ocrOut').hidden = true
    preview = warp(src, poly, 1250)
    const enhanced = canvas(preview.width, preview.height)
    enhanced.getContext('2d').drawImage(preview, 0, 0)
    preview.after = enhance(enhanced, cur().style)
    $('#dimensions').textContent =
      src.width + ' × ' + src.height + ' px input · JPG and PNG save the current enhanced page.'
    draw()
  }
  function draw() {
    const c = cut(),
      g = c.getContext('2d')
    all('[data-view]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.view === view))
    $('#mix').hidden = view !== 'compare'
    c.style.touchAction = view === 'crop' ? 'none' : 'auto'
    c.style.cursor = view === 'crop' ? 'crosshair' : 'default'
    $('#cropHelp').textContent =
      view === 'crop'
        ? 'Drag each blue handle to a page corner. Select Enhanced when ready.'
        : 'Use Crop to adjust the four corners.'
    let img = view === 'crop' ? src : view === 'original' ? preview : preview.after
    const s = Math.min(1, 1400 / Math.max(img.width, img.height)),
      w = (c.width = Math.round(img.width * s)),
      h = (c.height = Math.round(img.height * s))
    g.drawImage(img, 0, 0, w, h)
    if (view === 'crop') {
      g.beginPath()
      g.rect(0, 0, w, h)
      poly.forEach(([x, y], i) => (i ? g.lineTo(x * w, y * h) : g.moveTo(x * w, y * h)))
      g.closePath()
      g.fillStyle = '#00112288'
      g.fill('evenodd')
      g.strokeStyle = '#00ccec'
      g.lineWidth = Math.max(3, w * 0.005)
      g.stroke()
      for (const [x, y] of poly) {
        g.beginPath()
        g.arc(x * w, y * h, Math.max(w, h) * 0.021, 0, Math.PI * 2)
        g.fillStyle = '#2364ff'
        g.fill()
        g.strokeStyle = '#fff'
        g.stroke()
      }
    } else if (view === 'compare') {
      const split = (w * val('wipe')) / 100
      g.save()
      g.beginPath()
      g.rect(0, 0, split, h)
      g.clip()
      g.drawImage(preview, 0, 0, w, h)
      g.restore()
      g.fillStyle = '#316ffe'
      g.fillRect(split - 3, 0, 6, h)
    }
  }
  const point = (e) => {
    const r = cut().getBoundingClientRect()
    return [clamp((e.clientX - r.left) / r.width, 0, 1), clamp((e.clientY - r.top) / r.height, 0, 1)]
  }
  cut().onpointerdown = (e) => {
    if (view !== 'crop') return
    const [x, y] = point(e),
      distances = poly.map(([u, v]) => Math.hypot(u - x, v - y))
    if (Math.min(...distances) > 0.19) return
    drag = distances.indexOf(Math.min(...distances))
    cut().setPointerCapture(e.pointerId)
  }
  cut().onpointermove = (e) => {
    if (drag === -1) return
    let next = poly.slice()
    next[drag] = point(e)
    if (valid(next) && Math.min(src.width, src.height) > 75) {
      cur().corners = poly = next
      draw()
    }
  }
  cut().onpointerup = cut().onpointercancel = () => {
    if (drag === -1) return
    drag = -1
    refresh()
  }
  all('[data-view]').forEach(
    (b) =>
      (b.onclick = () => {
        view = b.dataset.view
        draw()
      }),
  )
  on('wipe', draw, 'input')
  on('findPage', () => {
    const v = detect(src)
    if (v) cur().corners = poly = v
    view = 'crop'
    refresh()
    report(v ? 'Check the four corners.' : 'No clear border found. Drag the corners by hand.')
  })
  on('uncrop', () => {
    cur().corners = poly = full()
    view = 'result'
    refresh()
    report('')
  })
  on('turnPage', () => {
    cur().rotation = (cur().rotation + 1) % 4
    src = turned(src, 1)
    cur().corners = poly = [poly[3], ...poly.slice(0, 3)].map(([x, y]) => [1 - y, x])
    refresh()
  })
  all('[data-preset]').forEach(
    (b) =>
      (b.onclick = () => {
        cur().preset = b.dataset.preset
        cur().style = { ...presets[cur().preset] }
        view = 'result'
        sync()
        refresh()
      }),
  )
  for (let k of names)
    on(
      'opt-' + k,
      (e) => {
        cur().style[k] = +e.target.value
        cur().preset = 'custom'
        sync()
        if (view !== 'compare') view = 'result'
        cancelAnimationFrame(frame)
        frame = requestAnimationFrame(refresh)
      },
      'input',
    )
  on('allStyle', () => {
    for (let p of pages) {
      p.style = { ...cur().style }
      p.preset = cur().preset
    }
    report('Adjustments applied. Each page keeps its own crop and rotation.')
  })
  hook('pageList', () => show(+val('pageList')), 'change')
  for (const [k, j] of [
    ['scanPrev', -1],
    ['scanNext', 1],
    ['earlier', -1],
    ['later', 1],
  ])
    hook(k, async () => {
      if (k === 'earlier' || k === 'later')
        [pages[current], pages[current + j]] = [pages[current + j], pages[current]]
      await show(current + j)
    })
  hook('dropPage', async () => {
    const [old] = pages.splice(current, 1)
    if (old.reader && !pages.some((p) => p.reader === old.reader)) {
      old.reader.close()
      sources.delete(old.reader)
    }
    if (pages.length) return show(Math.min(current, pages.length - 1))
    current = 0
    src = preview = null
    $('#scanMain').hidden = true
    $('.scanLoad').hidden = false
    report('')
  })
  async function make(p) {
    const img = turned(await p.make(), p.rotation)
    return enhance(warp(img, p.corners || full()), p.style)
  }
  for (const ext of ['jpeg', 'png'])
    hook(ext, async () => {
      const blob = await canvasBlob(await make(cur()), 'image/' + ext, 0.96)
      file('Page-' + (current + 1) + '.' + ext, blob, blob.type)
    })
  async function build() {
    return (await portable()).createScans(
      pages.map((p) => ({ make: () => make(p) })),
      val('paperSize'),
      report,
    )
  }
  hook('toPdf', async () => savePDF(await build()))
  for (const name of ['toWord', 'readScan'])
    hook(name, async () => {
      const word = name === 'toWord',
        lang = val('scanLang'),
        out = $('#ocrOut')
      const doc = await build(),
        f = new File([doc.bytes], 'Scans.pdf', { type: 'application/pdf' })
      fileCheck([f], ['pdf'])
      report('Recognising text on this device…')
      const r = await convert(word ? 'pdf_word' : 'ocr', [f], { wordMode: 'ocr', lang, dpi: 180 }, report)
      if (!live()) return
      if (word)
        file(
          'Scans.docx',
          r.bytes,
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        )
      else {
        out.hidden = false
        out.innerHTML =
          '<h3>Recognised text</h3><textarea id="scanText" dir="auto" rows="9"></textarea>' +
          btn('scanTextDownload', 'Save TXT', 'Download')
        $('#scanText').value = r.pages.map((x) => x.text).join('\n\n')
        on('scanTextDownload', () => textFile('Recognised.txt', val('scanText')))
        report('Review names and numbers before using recognised text.')
        out.scrollIntoView({ block: 'center' })
      }
    })
}
