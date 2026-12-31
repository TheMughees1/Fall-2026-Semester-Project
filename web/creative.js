import { tutor } from './tutor.js'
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
  textFile,
  canvasBlob,
  must,
  errorBox,
  busy,
  fromB64,
} from './ui.js'
import { searchPages } from './analysis.js'
import { physics } from './study.js'
const example = 'A quiet mountain lake under a purple night sky and bright stars'
function drawScene(c, prompt, ratio) {
  const w = (c.width = ratio === 'landscape' ? 1536 : 1024),
    h = (c.height = ratio === 'portrait' ? 1536 : 1024),
    ctx = c.getContext('2d')
  let seed = 19
  for (let ch of prompt) seed = (seed * 117 + ch.charCodeAt(0)) >>> 0
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const night = /night|moon|star|space|midnight/i.test(prompt),
    sea = /sea|ocean|wave|beach/i.test(prompt),
    town = /city|tower|urban|skyline/i.test(prompt),
    desert = /sand|desert|dunes/i.test(prompt)
  const hue = /red|rose|pink/i.test(prompt)
    ? 334
    : /purple|violet|lavender/i.test(prompt)
      ? 263
      : /green|forest/i.test(prompt)
        ? 156
        : /orange|sunset|sand|desert/i.test(prompt)
          ? 22
          : /blue/i.test(prompt)
            ? 214
            : rnd() * 240
  const paint = (s, l, d = 0) => 'hsl(' + ((hue + d + 360) % 360) + ' ' + s + '% ' + l + '%)'
  let gradient = ctx.createLinearGradient(0, 0, 0, h)
  gradient.addColorStop(0, paint(64, night ? 11 : 57, 12))
  gradient.addColorStop(0.57, paint(84, night ? 65 : 85, -22))
  gradient.addColorStop(1, paint(63, 38))
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, w, h)
  function circle(x, y, r, color) {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
  if (night)
    for (let i = 0; i < 530; i++) circle(rnd() * w, rnd() * h * 0.58, 0.55 + rnd() * 1.8, '#ffffffba')
  let x = w * (0.32 + rnd() * 0.4),
    y = h * (0.22 + rnd() * 0.16),
    r = Math.min(w, h) * 0.11
  ctx.shadowBlur = 85
  ctx.shadowColor = '#fff4bda8'
  circle(x, y, r, night ? '#fff8ed' : '#ffe4a3')
  ctx.shadowBlur = 0
  for (let layer = 0; layer < 5; layer++) {
    ctx.fillStyle = paint(45, Math.max(7, (night ? 39 : 60) - layer * 8), -5 * layer)
    ctx.beginPath()
    ctx.moveTo(0, h)
    let phase = rnd() * 6
    for (let px = 0; px <= w + 30; px += town ? 34 : sea ? 8 : desert ? 16 : 24) {
      let t = px / w,
        level = (0.48 + layer * 0.093) * h
      if (town) {
        let tower = rnd() * 0.18 * h
        ctx.lineTo(px, level - tower)
        ctx.lineTo(px + 32, level - tower)
        ctx.lineTo(px + 32, level)
      } else
        ctx.lineTo(
          px,
          level +
            h * (sea ? 0.023 : desert ? 0.06 : 0.094) * Math.cos(t * (sea ? 19 : 7) + phase) +
            h * (sea ? 0.008 : desert ? 0.005 : 0.033) * Math.sin(t * 21 + phase) +
            rnd() * h * (desert || sea ? 0.003 : 0.024),
        )
    }
    ctx.lineTo(w, h)
    ctx.closePath()
    ctx.fill()
  }
  if (!desert && !town) {
    const top = h * (sea ? 0.56 : 0.73)
    const g = ctx.createLinearGradient(0, top, 0, h)
    g.addColorStop(0, paint(49, night ? 48 : 65, -9))
    g.addColorStop(1, paint(58, night ? 8 : 25, -30))
    ctx.fillStyle = g
    ctx.fillRect(0, top, w, h - top)
    for (let k = 0; k < 2200; k++) {
      let cy = top + rnd() * (h - top),
        cx = rnd() * w
      ctx.fillStyle = Math.abs(cx - x) < (cy - top) * 0.26 + rnd() * 68 ? '#ffefd28a' : '#ffffff26'
      ctx.fillRect(cx, cy, 4 + 25 * rnd(), rnd() * 3)
    }
  }
}
export function creative(key) {
  let image = key === 'image'
  $('#modes').innerHTML = tabs(
    [
      ['chat', 'Chat', 'MessagesSquare'],
      ['image', 'Image generator', 'Image'],
    ],
    key,
  )
  const panel = $('#panel')
  if (!image) return tutor(panel)
  const services = python
    ? image
      ? {
          diffusion: 'Stable Diffusion · local',
          openai: 'OpenAI · API',
          art: 'Offline illustration · templates',
        }
      : { ollama: 'Ollama · local', openai: 'OpenAI · API', notes: 'Offline notes · excerpts' }
    : image
      ? { art: 'Offline illustration · templates' }
      : {
          notes: 'Offline notes · excerpts',
          ...(window.LanguageModel ? { browser: 'Browser language model' } : {}),
        }
  panel.innerHTML = `<div class="cols"><section class="box flow"><h2>${image ? 'Create an image' : 'Start a conversation'}</h2>
 ${field(image ? 'Image engine' : 'Chat engine', select('provider', services))}
 <div id="guide" class="note"></div><label id="consentArea" hidden><input type="checkbox" id="consent"> Send this ${image ? 'prompt' : 'conversation'} to OpenAI. API charges may apply.</label>
 <div id="contextWrap" hidden>${field('Study material', `<textarea id="context" dir="auto" rows="6" maxlength="100000">${esc(state.text || physics)}</textarea>`)}<small>${state.text ? 'Loaded your study notes.' : 'Sample physics notes loaded. You can replace them.'}</small></div>
 ${image ? field('Format', select('ratio', { square: 'Square', landscape: 'Landscape', portrait: 'Portrait' })) + field('Style', select('style', { original: 'Use my prompt', photo: 'Studio photograph', paint: 'Watercolour painting', render: 'Isometric 3D illustration', poster: 'Retro travel poster' })) : ''}
 ${field(image ? 'Describe your image' : 'Message', `<textarea id="prompt" dir="auto" maxlength="${image ? 3300 : 11000}" rows="${image ? 5 : 3}" placeholder="${image ? example : 'Ask a question…'}"></textarea>`)}
 <div class="row">${btn('send', image ? 'Generate image' : 'Send message', image ? 'WandSparkles' : 'Send', 'primary')}${btn('idea', 'Try example', 'Sparkles', 'flat')}</div>
 ${errorBox}
 ${!python ? '<p class="small">For generative image models and full AI chat, open the Python edition with the same interface. Choose a local model or use START_AI.bat for OpenAI.</p>' : ''}
 </section><div class="box" id="out"></div></div>`
  const out = $('#out')
  function guide() {
    const k = val('provider')
    $('#consentArea').hidden = k !== 'openai'
    $('#consent').checked = false
    $('#contextWrap').hidden = k !== 'notes'
    if ($('#style')) $('#style').parentElement.hidden = k === 'art'
    $('#guide').textContent = {
      openai: 'Start with START_AI.bat to enter a key privately. Images and chat use your own API account.',
      ollama:
        'Requires Ollama on this computer with qwen2.5:3b or your configured model. For a key-free demonstration choose Offline notes.',
      diffusion:
        'Requires a local Stable Diffusion WebUI model with --api enabled on port 7860. Offline illustration is available for a quick demo.',
      art: 'This is a drawing template, separate from AI generation. Try mountains, beach, city or desert, plus a sky colour and time of day.',
      notes:
        'This offline search quotes matching sentences from the notes below. Enter keywords or ask for a summary.',
      browser: 'Uses a language model supported by your browser. It may require a model download.',
    }[k]
    if (image) {
      out.innerHTML = empty(
        'Image',
        'Image preview',
        'The generated image will appear here with its download button.',
      )
    }
  }
  guide()
  on('provider', guide, 'change')
  on('idea', () => {
    $('#prompt').value = image
      ? example
      : val('provider') === 'notes'
        ? 'What is momentum?'
        : 'Explain kinetic energy using a bicycle as an example.'
  })
  async function send() {
    await busy('#send', async () => {
      const provider = val('provider'),
        consent = $('#consent').checked,
        prompt = val('prompt').trim(),
        ratio = val('ratio')
      must(prompt, 'Enter a prompt first.')
      must(provider !== 'openai' || consent, 'Confirm the OpenAI request first.')
      let choice = $('#provider')
      choice.disabled = true
      try {
        if (image) {
          let detail =
            val('style') === 'original' || provider === 'art'
              ? prompt
              : $('#style').selectedOptions[0].text + ': ' + prompt
          let bytes
          if (provider === 'art') {
            let c = document.createElement('canvas')
            drawScene(c, prompt, ratio)
            bytes = await canvasBlob(c)
          } else bytes = fromB64((await post('image', { prompt: detail, provider, consent, ratio })).b64)
          if (!out.isConnected) return
          const url = URL.createObjectURL(new Blob([bytes], { type: 'image/png' }))
          out.innerHTML = `<img class="preview" src="${url}" alt="${esc(prompt)}"><div class="actions">${btn('saveImg', 'Download PNG', 'Download', 'primary')}${btn('savePrompt', 'Save prompt', 'FileText')}</div>`
          $('.preview').onload = () => URL.revokeObjectURL(url)
          on('saveImg', () => save('Sightline-image.png', bytes, 'image/png'))
          on('savePrompt', () => textFile('Image-prompt.txt', detail))
        }
        if (innerWidth < 890) out.scrollIntoView({ behavior: 'smooth' })
      } finally {
        choice.disabled = false
      }
    })
  }
  on('send', send)
  on(
    'prompt',
    (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !image && !e.isComposing) {
        e.preventDefault()
        send()
      }
    },
    'keydown',
  )
}
