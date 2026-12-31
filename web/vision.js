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
  data,
  python,
  post,
  blobURL,
  onExit,
  state,
  notice,
  pct,
  save,
  csv,
  textFile,
  canvasBlob,
  sample,
  fileCheck,
  must,
  errorBox,
} from './ui.js'
const pairs = [
  [0, 1],
  [0, 5],
  [0, 17],
  [5, 9],
  [9, 13],
  [13, 17],
  ...[1, 5, 9, 13, 17].flatMap((i) => [
    [i, i + 1],
    [i + 1, i + 2],
    [i + 2, i + 3],
  ]),
]
const palette = ['#a5f9c0', '#76e5ff', '#ffcb60', '#f9a0df', '#d5b6ff']
function paint(dest, frame, pred) {
  const w = (dest.width = frame.width),
    h = (dest.height = frame.height),
    c = dest.getContext('2d')
  c.drawImage(frame, 0, 0)
  c.lineJoin = 'round'
  c.lineWidth = Math.max(2, w / 225)
  if (pred.points?.length) {
    const pts = pred.points.map(([x, y]) => [x * w, y * h])
    c.strokeStyle = '#83fcfe'
    for (let [a, b] of pairs) {
      c.beginPath()
      c.moveTo(...pts[a])
      c.lineTo(...pts[b])
      c.stroke()
    }
    c.lineWidth = 2
    c.strokeStyle = '#182139'
    c.fillStyle = '#b0ff5c'
    for (let p of pts) {
      c.beginPath()
      c.arc(...p, Math.max(3, w / 145), 0, Math.PI * 2)
      c.fill()
      c.stroke()
    }
  }
  const font = Math.max(13, Math.round(w / 37))
  c.font = 'bold ' + font + 'px Arial'
  function tag(text, color, x, y) {
    let width = c.measureText(text).width + 14,
      ht = font + 12
    x = Math.min(w - width, Math.max(0, x))
    y = Math.min(h - ht, Math.max(0, y))
    c.fillStyle = color
    c.fillRect(x, y, width, ht)
    c.fillStyle = '#152035'
    c.fillText(text, x + 7, y + font + 4)
  }
  pred.items?.forEach(({ label, score, box }, i) => {
    const [x, y, u, v] = box.map((n, j) => Math.round(n * (j % 2 ? h : w)))
    const color = palette[i % 5]
    c.strokeStyle = color
    c.strokeRect(x, y, u, v)
    tag(label + '  ' + pct(score), color, x, y >= font + 12 ? y - font - 11 : y)
  })
  if (pred.word) tag(pred.word, '#abfce6', 10, 10)
}
export function vision(mode) {
  const sign = mode === 'sign',
    mapping = state.mapping,
    video = $('#inputVideo')
  $('#modes').innerHTML = tabs(
    [
      ['sign', 'Sign reader', 'Hand'],
      ['objects', 'Objects', 'Scan'],
    ],
    mode,
  )
  const panel = $('#panel')
  panel.innerHTML = `<div class="cols wide"><section class="box flow"><div class="spread"><strong id="status">Camera off</strong><span class="chip" id="timing">${python ? 'Python · MediaPipe' : 'On-device · TFLite'}</span></div>
 <div class="stage"><div id="placeholder">${empty(sign ? 'Hand' : 'Scan', sign ? 'Show one hand' : 'Find objects in a scene', 'Start the camera, upload a photo or use a sample below.')}</div><canvas hidden id="output"></canvas></div>
 <div class="row">${btn('live', 'Start camera', 'Video', 'primary')}${btn('flip', 'Switch', 'RefreshCw', '', 'hidden')}${btn('upload', 'Upload image', 'ImagePlus')}<input hidden id="photo" type="file" accept="image/jpeg,image/png,image/webp"></div>
 <div class="row"><span class="small">Try a sample</span>${Object.entries(
   sign
     ? { thumb_up: 'Thumb up', victory: 'Victory', fist: 'Fist', palm: 'Palm', pointing: 'Point' }
     : { pets: 'Cats & dogs' },
 )
   .map(([id, title]) => btn('ex-' + id, title, '', 'soft', `data-photo="${id}"`))
   .join('')}</div>
 ${errorBox}
 <div class="row"><label for="cut">Min. confidence</label><input id="cut" type="range" min="15" max="92" value="${sign ? 48 : 38}"><b id="percent">${sign ? 48 : 38}%</b></div>
 <div class="row" id="exports" hidden>${btn('snapshot', 'Download PNG', 'Download')}${!sign ? btn('report', 'Download CSV', 'Download') : ''}</div>
 <p class="small">Frames are processed on this device. The camera stops when you leave this tool or hide the tab.</p></section>
 <aside>${
   sign
     ? `<div class="box flow">${field('Vocabulary', select('vocab', { words: 'Seven gestures · custom phrases', digits: 'ASL numbers 1–5 · handshapes' }))}<div id="guess" class="big">Ready</div><div class="meter"><span id="hold" style="width:0%"></span></div><p id="hint">Hold a sign for half a second, then lower your hand before the next word.</p>
 ${field('Live transcript', `<textarea id="transcript" rows="3" placeholder="Your words will appear here…" dir="auto">${esc(state.transcript)}</textarea>`)}
 <div class="row">${btn('append', 'Add sign', 'Plus', 'soft')}${btn('speak', 'Speak', 'Volume2')}${btn('undo', 'Undo', 'Undo2')}</div><div class="row">${btn('downloadTxt', 'Download TXT', 'Download')}${btn('clear', 'Clear', 'Trash2', 'flat')}</div></div>
 <div class="box"><details><summary>Supported signs & custom phrases</summary><p class="small">These are editable shortcuts. Each static pose triggers one phrase. This reader does not translate continuous signed sentences.</p><div class="stack">${Object.entries(
   mapping,
 )
   .map(([key, v]) => field(key.replaceAll('_', ' '), input('phrase-' + key, v, 'maxlength="48"')))
   .join(
     '',
   )}</div></details><details style="margin-top:12px"><summary>How to show numbers</summary><p>Face your palm towards the camera. For 1 raise your index finger. For 2 add the middle finger. For 3 raise those two and the thumb. For 4 extend all except the thumb. For 5 open the whole hand. These estimates use finger positions.</p></details></div>`
     : `<div class="box flow"><div class="spread"><h3>Detected objects</h3><span id="count" class="tag">0</span></div><div id="detections"><p>Object names, counts and confidence scores will appear here.</p></div><div class="note">EfficientDet-Lite0 recognises common objects. Move closer to small objects or try a lower confidence threshold. Counts refer to the current frame.</div></div>`
 }</aside></div>`
  let worker,
    stream,
    generation = 0,
    front = sign,
    pending = null,
    still = null,
    last = null,
    lastLabel = '',
    since = 0,
    accepted = -2000,
    armed = true,
    undos = []
  const frame = document.createElement('canvas'),
    dest = $('#output'),
    status = $('#status'),
    error = $('#error')
  function message(msg, pass = []) {
    return new Promise((resolve, reject) => {
      const tm = setTimeout(
        () => reject(Error('Model startup timed out. Choose a smaller image or restart the tool.')),
        35000,
      )
      worker.onmessage = (e) => {
        clearTimeout(tm)
        e.data.error ? reject(Error(e.data.error)) : resolve(e.data)
      }
      worker.onerror = () => {
        clearTimeout(tm)
        reject(Error('Cannot load this model. Try recent Chrome or the Python app.'))
      }
      worker.postMessage(msg, pass)
    })
  }
  async function run(cut) {
    if (python)
      return post('frame?mode=' + mode + '&cut=' + cut, await canvasBlob(frame, 'image/jpeg', 0.94))
    must(
      window.Worker && window.OffscreenCanvas && window.createImageBitmap,
      'Try the latest Chrome or the Python edition for camera models.',
    )
    if (!worker) {
      const url = blobURL(data('worker'))
      worker = new Worker(url)
      URL.revokeObjectURL(url)
      const init = {}
      for (let k of [
        'tjs',
        'wasm',
        ...(sign
          ? ['hand_detector', 'hand_landmarks_detector', 'gesture_embedder', 'canned_gesture_classifier']
          : ['objects', 'anchors']),
      ])
        init[k] = data(k)
      await message(
        { init },
        Object.values(init).map((v) => v.buffer),
      )
    }
    const b = await createImageBitmap(frame)
    return message({ mode, frame: b, cut }, [b])
  }
  function stop() {
    generation++
    stream?.getTracks().forEach((t) => t.stop())
    stream = null
    video.srcObject = null
    if (panel.isConnected) {
      $('#live').innerHTML = ico('Video') + 'Start camera'
      $('#flip').hidden = true
      status.textContent = 'Camera off'
    }
    lastLabel = ''
    armed = true
  }
  function failed(e) {
    stop()
    error.textContent =
      {
        NotAllowedError: 'Camera permission blocked. Allow access in the browser or use a sample photo.',
        NotFoundError: 'No camera detected. Choose a sample or upload a photo.',
        NotReadableError: 'Camera busy. Close other camera apps and try again.',
      }[e.name] || e.message
    worker?.terminate()
    worker = null
  }
  function append(word) {
    if (!word) return notice('Show a supported sign first.')
    undos.push(state.transcript)
    state.transcript = $('#transcript').value = (state.transcript + ' ' + word).trim()
  }
  function processResult(pred, live) {
    $('#timing').textContent = Math.round(pred.ms) + ' ms · ' + (python ? 'Python' : 'TFLite')
    if (sign) {
      const numbers = val('vocab') === 'digits',
        word = (pred.word = (numbers ? pred.digit : mapping[pred.label]) || '')
      const now = performance.now()
      if (word !== lastLabel) {
        since = now
        lastLabel = word
      }
      if (!word && now - since > 230) armed = true
      if (live && armed && word && now - since >= 450 && now - accepted >= 900) {
        append(word)
        armed = false
        accepted = now
      }
      $('#guess').textContent = word || (pred.points.length ? 'Hand detected' : 'No hand detected')
      $('#hold').style.width = pct(!word ? 0 : live && armed ? Math.min(1, (now - since) / 450) : 1)
      $('#hint').textContent =
        (numbers
          ? 'Finger geometry'
          : pred.label
            ? pred.label.replaceAll('_', ' ') + ' · ' + pct(pred.score)
            : 'Keep one hand in view') +
        ' · ' +
        (live
          ? armed
            ? 'Hold steady'
            : 'Lower your hand to continue'
          : 'Use Add sign to save the result.')
    } else {
      $('#count').textContent = pred.items.length
      $('#detections').innerHTML =
        `<div class="flex">${Object.entries(pred.counts)
          .map(([k, v]) => `<span class="tag">${v} × ${esc(k)}</span>`)
          .join('')}</div>` +
        (pred.items.length
          ? pred.items
              .map(
                ({ label, score }, i) =>
                  `<div class="spread file"><span>${i + 1}. ${esc(label)}</span><b>${pct(score)}</b></div>`,
              )
              .join('')
          : '<p>No confident match. Try another view.</p>')
    }
    last = pred
    paint(dest, frame, pred)
    dest.hidden = false
    $('#placeholder').hidden = true
    $('#exports').hidden = false
  }
  async function analyse(src, live, id) {
    if (pending) await pending.catch(() => {})
    if (id !== generation) return
    let w = src.videoWidth || src.naturalWidth || src.width,
      h = src.videoHeight || src.naturalHeight || src.height
    must(w && h, 'Image is not ready yet.')
    let factor = Math.min(1, (live ? 800 : 1200) / Math.max(w, h))
    frame.width = Math.round(w * factor)
    frame.height = Math.round(h * factor)
    const c = frame.getContext('2d')
    if (live && front) {
      c.translate(frame.width, 0)
      c.scale(-1, 1)
    }
    c.drawImage(src, 0, 0, frame.width, frame.height)
    const job = (pending = run(+val('cut') / 100))
    try {
      const pred = await job
      if (id !== generation) return
      processResult(pred, live)
      status.textContent = live ? '● Camera live' : 'Image analysed'
      if (live)
        setTimeout(() => {
          if (id === generation)
            analyse(src, true, id).catch((e) => {
              if (id === generation) failed(e)
            })
        }, 55)
    } finally {
      if (pending === job) pending = null
    }
  }
  async function start() {
    stop()
    still = null
    const id = generation
    error.textContent = ''
    status.textContent = 'Starting camera…'
    try {
      must(
        navigator.mediaDevices?.getUserMedia,
        'Open Sightline in Chrome or use the Python app on localhost. You can also upload a photo.',
      )
      const feed = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: front ? 'user' : 'environment' }, width: { ideal: 960 } },
        audio: false,
      })
      if (id !== generation) {
        feed.getTracks().forEach((t) => t.stop())
        return
      }
      stream = video.srcObject = feed
      await video.play()
      if (id !== generation) return
      $('#live').innerHTML = ico('Square') + 'Stop camera'
      $('#flip').hidden = false
      await analyse(video, true, id)
    } catch (e) {
      if (id === generation) failed(e)
    }
  }
  async function load(file) {
    if (!file) return
    stop()
    let id = generation
    error.textContent = ''
    status.textContent = 'Analysing photo…'
    let url = URL.createObjectURL(file)
    try {
      fileCheck([file], ['jpg', 'jpeg', 'png', 'webp'])
      const img = new Image()
      img.src = url
      await img.decode()
      if (id !== generation) return
      must(img.naturalWidth * img.naturalHeight <= 24000000, 'Choose a photo below 24 megapixels.')
      still = img
      await analyse(img, false, id)
    } catch (e) {
      if (id === generation) failed(e)
    } finally {
      URL.revokeObjectURL(url)
    }
  }
  on('live', () => (stream ? stop() : start()))
  on('flip', () => {
    front = !front
    start()
  })
  on('upload', () => $('#photo').click())
  on(
    'photo',
    (e) => {
      load(e.target.files[0])
      e.target.value = ''
    },
    'change',
  )
  all('[data-photo]').forEach((el) => (el.onclick = () => load(sample(el.dataset.photo))))
  on('cut', () => ($('#percent').textContent = val('cut') + '%'), 'input')
  on(
    'cut',
    () => {
      if (still) analyse(still, false, ++generation).catch(failed)
    },
    'change',
  )
  on('snapshot', async () => save('Sightline-' + mode + '.png', await canvasBlob(dest)))
  on('report', () =>
    csv('Objects.csv', [
      ['Label', 'Confidence', 'Left (0-1)', 'Top (0-1)', 'Width (0-1)', 'Height (0-1)'],
      ...last.items.map((it) => [it.label, it.score, ...it.box]),
    ]),
  )
  if (sign) {
    on('append', () => append(last?.word))
    on('clear', () => {
      undos.push(state.transcript)
      state.transcript = $('#transcript').value = ''
    })
    on('transcript', (e) => (state.transcript = e.target.value), 'input')
    on('undo', () => {
      if (undos.length) state.transcript = $('#transcript').value = undos.pop()
    })
    on('speak', () => {
      if (!state.transcript || !window.speechSynthesis)
        return notice('Add text and use a browser with speech support.')
      speechSynthesis.cancel()
      const s = new SpeechSynthesisUtterance(state.transcript)
      if (/[\u0600-\u06ff]/.test(state.transcript)) s.lang = 'ur-PK'
      s.onerror = () => notice('This voice is unavailable on your device.')
      speechSynthesis.speak(s)
    })
    on('downloadTxt', () =>
      state.transcript ? textFile('Signs.txt', state.transcript) : notice('Add a sign first.'),
    )
    function refresh() {
      lastLabel = ''
      if (last && still) processResult(last, false)
    }
    for (let k of Object.keys(mapping))
      on(
        'phrase-' + k,
        (e) => {
          mapping[k] = e.target.value.trim().slice(0, 48)
          refresh()
        },
        'change',
      )
    on('vocab', refresh, 'change')
  }
  const hide = () => {
    if (document.hidden) stop()
  }
  document.addEventListener('visibilitychange', hide)
  window.addEventListener('pagehide', stop)
  onExit(() => {
    stop()
    worker?.terminate()
    document.removeEventListener('visibilitychange', hide)
    window.removeEventListener('pagehide', stop)
  })
}
