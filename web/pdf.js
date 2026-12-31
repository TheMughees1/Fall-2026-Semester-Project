import { documents, docItems } from './workspace.js'
import { studio } from './studio.js'
import {
  $,
  all,
  ico,
  btn,
  field,
  input,
  select,
  empty,
  on,
  val,
  esc,
  data,
  python,
  post,
  blobURL,
  state,
  notice,
  save,
  textFile,
  sample,
  fileCheck,
  must,
  errorBox,
  fromB64,
  b64,
  size,
  busy,
  go,
} from './ui.js'
export const groups = [
  ['Studio', docItems],
  [
    'AI & conversion',
    [
      [
        'summary',
        'Summarize PDF',
        'NotebookPen',
        'Rank key sentences locally and keep their page numbers.',
      ],
      [
        'ask',
        'Chat with PDF',
        'MessagesSquare',
        'Ask a question to find matching passages and page references.',
      ],
      [
        'pdf_word',
        'PDF to Word',
        'FileText',
        'Create editable DOCX from text or scanned pages, or preserve the appearance as page images.',
      ],
      [
        'word_pdf',
        'Word to PDF',
        'FileOutput',
        python
          ? 'Reflow DOCX paragraphs, tables and inline pictures. Complex layouts may change.'
          : 'Reflow DOCX text. Use the Python edition for tables and pictures.',
      ],
      ['jpg', 'PDF to JPG', 'Image', 'Export pages as JPEG images. Multiple pages download as a ZIP.'],
      ['png', 'PDF to PNG', 'Images', 'Export lossless PNG images. Multiple pages download as a ZIP.'],
      ['image_pdf', 'Images to PDF', 'ImagePlus', 'Combine JPG, PNG and WebP images into a single PDF.'],
      [
        'excel',
        'PDF to Excel',
        'Sheet',
        'Extract tables or positioned text to one worksheet per page. Review column boundaries.',
      ],
      [
        'ppt',
        'PDF to PowerPoint',
        'Presentation',
        'Create a slide image for each page and add selectable text to speaker notes.',
      ],
    ],
  ],
  [
    'File management',
    [
      [
        'merge',
        'Merge PDFs',
        'Combine',
        'Combine PDFs in the order shown. Use the arrows to reorder files.',
      ],
      ['split', 'Split PDF', 'Scissors', 'Keep selected pages in one PDF or save separate PDFs as a ZIP.'],
      [
        'compress',
        'Compress PDF',
        'Minimize2',
        'Compare the result with your original. An already optimized PDF may stay the same size.',
      ],
    ],
  ],
  [
    'Pages & editing',
    [
      ['delete', 'Delete pages', 'Trash2', 'Specify the pages to remove and keep at least one page.'],
      [
        'rearrange',
        'Rearrange pages',
        'ArrowDownUp',
        'Enter every page once in the new order. A range can run backwards.',
      ],
      ['rotate', 'Rotate pages', 'RotateCw', 'Rotate all pages or a selection clockwise.'],
      ['watermark', 'Add watermark', 'Stamp', 'Stamp the center of the chosen pages with a custom label.'],
      [
        'numbers',
        'Page numbers',
        'ListOrdered',
        'Add a running number at the top or bottom of each selected page.',
      ],
      [
        'extract',
        'Extract text',
        'TextSelect',
        'Read selectable PDF text and send it to your study tools.',
      ],
      [
        'ocr',
        'Scan to text · OCR',
        'ScanText',
        'Read scans in English and Urdu. Use clear scans and review names and numbers.',
      ],
    ],
  ],
  [
    'Security',
    [
      [
        'protect',
        'Protect PDF',
        'LockKeyhole',
        'Create a password-protected copy using AES-256. Keep your password in a safe place.',
      ],
      [
        'unlock',
        'Unlock PDF',
        'LockKeyholeOpen',
        'Remove the open password from a PDF you are authorized to unlock. The correct password is required.',
      ],
    ],
  ],
]
export const tools = groups.flatMap((g) => g[1])
let loading
export async function portable() {
  if (!loading) {
    let url = blobURL(data('portable'))
    loading = import(url).finally(() => URL.revokeObjectURL(url))
  }
  return loading
}
const encode = async (f) => ({ name: f.name, b64: b64(new Uint8Array(await f.arrayBuffer())) })
export async function convert(op, files, opts, progress) {
  if (!python) return (await portable()).convert(op, files, opts, progress)
  const r = await post('pdf', { op, files: await Promise.all(files.map(encode)), opts })
  if (r.b64) {
    r.bytes = fromB64(r.b64)
    delete r.b64
  }
  return r
}
export async function notes(file) {
  fileCheck([file], ['txt', 'md', 'docx', 'pdf'])
  const name = file.name.toLowerCase()
  if (name.endsWith('.pdf')) {
    let r = await convert('extract', [file], {})
    return r.pages.map((p) => p.text).join('\n')
  }
  if (name.endsWith('.docx'))
    return python
      ? (await post('notes', { files: [await encode(file)] })).text
      : await (await portable()).docText(file)
  must(file.size <= 800000, 'Use a text file below 800 KB.')
  let text = await file.text()
  must(!text.includes('\0'), 'Save this text as UTF-8.')
  return text
}
function options(op) {
  let fields = '',
    page = !['word_pdf', 'image_pdf', 'merge', 'protect', 'unlock', 'compress'].includes(op)
  const num = (id, label, v, min, max) =>
    field(label, input(id, v, `type="number" min="${min}" max="${max}" step="1" required`))
  if (op === 'ask')
    fields += field(
      'Question',
      input('question', '', 'placeholder="What is kinetic energy?" maxlength="1200" required'),
    )
  if (op === 'summary') fields += num('length', 'Summary length in sentences', 5, 1, 15)
  if (['ask', 'summary'].includes(op)) {
    fields += `<label class="flex"><input type="checkbox" id="scan"> Run OCR on scanned pages</label>`
    if (python)
      fields +=
        field(
          'Response method',
          select('ai', {
            local: 'Extract passages · on this device',
            ollama: 'Explain passages · local Ollama',
            openai: 'Explain passages · OpenAI API',
          }),
        ) +
        '<label id="consentArea" hidden><input type="checkbox" id="consent"> Send the question and selected excerpts to OpenAI. API charges may apply.</label>'
  }
  if (['ask', 'summary', 'ocr', 'pdf_word'].includes(op))
    fields += `<div class="row" id="scanOpts" ${op === 'ocr' ? '' : 'hidden'}>${field('OCR language', select('lang', { eng: 'English', urd: 'Urdu', 'eng+urd': 'English + Urdu' }))}${num('dpi', 'OCR resolution (DPI)', 180, 72, 300)}</div><p class="small" id="ocrNote" ${op === 'ocr' ? '' : 'hidden'}>Up to 25 scanned pages per batch. Start with one page on a phone.</p>`
  if (page) {
    const title = op === 'rearrange' ? 'New order' : op === 'delete' ? 'Pages to remove' : 'Page range'
    fields += field(
      title,
      input(
        'pages',
        '',
        `maxlength="3000" placeholder="${op === 'rearrange' ? '3,1,2' : op === 'delete' ? '2,4-6' : 'All pages or e.g. 1,3-5'}" ${['delete', 'rearrange'].includes(op) ? 'required' : ''}`,
      ),
    )
  }
  if (op === 'pdf_word')
    fields += field(
      'Word layout',
      select('wordMode', {
        editable: 'Editable text',
        ocr: 'Scanned pages · editable OCR',
        visual: 'Full-page images',
      }),
    )
  if (['jpg', 'png'].includes(op))
    fields += `<div class="row">${num('dpi', 'Resolution (DPI)', 150, 72, 300)}${op === 'jpg' ? num('quality', 'Quality (%)', 91, 35, 100) : ''}</div>`
  if (op === 'image_pdf')
    fields += field(
      'Page size',
      select('layout', { a4: 'A4 · automatic orientation', fit: 'Fit paper to image' }),
    )
  if (op === 'compress')
    fields +=
      field(
        'Compression',
        select('profile', {
          lossless: 'Lossless · preserve text',
          balanced: 'Balanced',
          small: 'Smaller file',
        }),
      ) +
      (!python
        ? '<p class="small">Balanced and Smaller may flatten pages into images. Choose Lossless to preserve editable content.</p>'
        : '')
  if (op === 'split')
    fields += field(
      'Result',
      select('splitMode', { single: 'One PDF with selected pages', each: 'One PDF per page · ZIP' }),
    )
  if (op === 'rotate')
    fields += field('Clockwise rotation', select('rotation', { 90: '90°', 180: '180°', 270: '270°' }))
  if (op === 'watermark')
    fields +=
      field('Watermark text', input('mark', 'DRAFT', 'maxlength="100" required')) +
      num('opacity', 'Opacity (%)', 24, 5, 100)
  if (op === 'numbers')
    fields += `<div class="row">${num('start', 'Start at', 1, 1, 99999)}${field('Placement', select('position', { bottom: 'Bottom center', top: 'Top center' }))}</div>`
  const pw = (id, title, required) =>
    field(
      title,
      input(id, '', `type="password" autocomplete="off" maxlength="120" ${required ? 'required' : ''}`),
    )
  if (op === 'protect')
    fields +=
      pw('newPassword', 'New password · 8+ characters', true) + pw('confirm', 'Confirm password', true)
  if (op === 'unlock') fields += pw('password', 'Current password', true)
  else if (!['word_pdf', 'image_pdf'].includes(op))
    fields += `<details><summary>Already password protected?</summary>${pw('password', 'Current password' + (op === 'merge' ? ' for all locked PDFs' : ''), false)}<small>Editing creates a new copy. Use Protect PDF to encrypt the output.</small></details>`
  return fields
}
export function pdf(op) {
  const panel = $('#panel'),
    tool = tools.find((t) => t[0] === op)
  if (!tool) {
    return documents(panel, groups, tools)
  }
  $('#modes').innerHTML = btn('allpdf', 'All PDF tools', 'LayoutGrid', '', 'data-to="pdf"')
  if (docItems.includes(tool)) return studio(panel, tool, portable, convert)
  const [, title, icon, description] = tool,
    multi = ['merge', 'image_pdf'].includes(op),
    accept = op === 'image_pdf' ? ['jpg', 'jpeg', 'png', 'webp'] : op === 'word_pdf' ? ['docx'] : ['pdf']
  const action =
    op === 'ask'
      ? 'Ask question'
      : op === 'summary'
        ? 'Create summary'
        : op === 'ocr'
          ? 'Recognise text'
          : title
  const box = empty(icon, title, description)
  panel.innerHTML = `<div class="cols"><form class="box flow" id="settings" autocomplete="off"><h2>${title}</h2><p>${description}</p>
 <button type="button" class="drop" id="drop">${ico('FileUp', 27)}Select ${multi ? 'files' : 'a file'} or drop here<small>${accept.join(' · ').toUpperCase()} &nbsp; / &nbsp; 32 MB total</small></button>
 <input id="openFile" hidden type="file" accept="${accept.map((v) => '.' + v).join(',')}" ${multi ? 'multiple' : ''}><div id="inputs"></div>
 ${op === 'word_pdf' ? '' : btn('sample', op === 'image_pdf' ? 'Try sample photos' : op === 'merge' ? 'Try two sample PDFs' : 'Try a sample PDF', 'CirclePlay', 'flat')}
 ${options(op)}${errorBox}<div class="row">${btn('run', action, icon, 'primary')}${btn('reset', 'Reset', 'RotateCcw', 'flat')}</div><p id="progress" class="small" role="status"></p>
 </form><section class="box" id="result" aria-live="polite">${box}</section></div>`
  let files = [],
    history = [],
    lastText = ''
  const results = $('#result'),
    form = $('#settings'),
    progress = $('#progress'),
    error = $('#error')
  function showFiles() {
    history = []
    results.innerHTML = box
    $('#inputs').innerHTML = files
      .map(
        (f, i) =>
          `<div class="file">${ico('FileText')}<span>${esc(f.name)} <small>${size(f.size)}</small></span>${(multi && i > 0 ? btn('up' + i, '', 'ArrowUp', 'icon', `aria-label="Move up" data-move="${i},-1"`) : '') + (multi && i < files.length - 1 ? btn('dn' + i, '', 'ArrowDown', 'icon', `aria-label="Move down" data-move="${i},1"`) : '') + btn('del' + i, '', 'X', 'icon', `aria-label="Remove file" data-move="${i},0"`)}</div>`,
      )
      .join('')
    all('[data-move]').forEach(
      (b) =>
        (b.onclick = () => {
          let [i, k] = b.dataset.move.split(',').map(Number)
          if (k) [files[i + k], files[i]] = [files[i], files[i + k]]
          else files.splice(i, 1)
          showFiles()
        }),
    )
  }
  function add(a) {
    if (!a.length) return
    try {
      let list = multi ? [...files, ...a] : [...a]
      must(multi || list.length === 1, 'Select one file.')
      fileCheck(list, accept)
      files = list
      showFiles()
      error.textContent = ''
    } catch (e) {
      error.textContent = e.message
    }
  }
  const drop = $('#drop')
  on('drop', () => $('#openFile').click())
  drop.ondragover = (e) => {
    e.preventDefault()
    drop.classList.add('drag')
  }
  drop.ondragleave = () => drop.classList.remove('drag')
  drop.ondrop = (e) => {
    e.preventDefault()
    drop.classList.remove('drag')
    add(e.dataTransfer.files)
  }
  on(
    'openFile',
    (e) => {
      add(e.target.files)
      e.target.value = ''
    },
    'change',
  )
  on('sample', () => {
    files = []
    let f = sample('Physics', 'pdf')
    add(
      op === 'image_pdf'
        ? [sample('pets'), sample('victory')]
        : op === 'merge'
          ? [f, new File([f], 'Second copy.pdf', { type: 'application/pdf' })]
          : [f],
    )
  })
  on('reset', () => pdf(op))
  if (op === 'pdf_word') {
    $('#wordMode').parentElement.after($('#scanOpts'), $('#ocrNote'))
    on(
      'wordMode',
      () => {
        $('#scanOpts').hidden = $('#ocrNote').hidden = val('wordMode') !== 'ocr'
      },
      'change',
    )
  }
  on('scan', (e) => ($('#ocrNote').hidden = $('#scanOpts').hidden = !e.target.checked), 'change')
  on(
    'ai',
    (e) => {
      $('#consentArea').hidden = e.target.value !== 'openai'
      $('#consent').checked = false
    },
    'change',
  )
  function output(r, opts) {
    if (r.bytes) {
      results.innerHTML = `<div class="empty"><i>${ico('FileCheck2', 32)}</i><h3>${esc(r.name)}</h3><p>${size(r.bytes.length)} ${typeof r.pages === 'number' ? '· ' + r.pages + ' pages' : ''}</p><p>${esc(r.notice)}</p><div class="actions">${btn('save', 'Download ' + esc(r.name.split('.').pop().toUpperCase()), 'Download', 'primary')}</div></div>`
      on('save', () => save(r.name, r.bytes))
    } else {
      let rows = r.passages || r.pages || []
      let body = `${r.reply ? `<div class="answer reading">${esc(r.reply)}</div>` : ''}${r.message ? `<p>${esc(r.message)}</p>` : ''}${rows.map((row) => `<article><span>Page ${row.page}</span><div dir="auto">${esc(row.text)}</div></article>`).join('')}`
      lastText = [r.reply, r.message, ...rows.map((p) => '[Page ' + p.page + ']\n' + p.text)]
        .filter(Boolean)
        .join('\n\n')
      if (op === 'ask') {
        history.push({ q: opts.question, body, text: lastText })
        history = history.slice(-20)
        body = history.map((h) => `<div class="bubble user">${esc(h.q)}</div>${h.body}`).join('')
        lastText = history.map((h) => h.q + '\n' + h.text).join('\n\n')
        $('#question').value = ''
      }
      results.innerHTML = `<h3>${{ ask: 'Conversation', summary: 'Summary', ocr: 'OCR text', extract: 'Extracted text' }[op]}</h3><div class="flex">${(r.keywords || []).map((k) => `<span class="tag">${esc(k)}</span>`).join('')}</div><div class="reading" id="readout">${body}</div><div class="actions">${btn('save', 'Download TXT', 'Download', 'primary')}${btn('toQuiz', 'Make MCQs', 'ListChecks')}${btn('toCards', 'Flashcards', 'Layers')}</div>`
      on('save', () => textFile('Sightline-' + op + '.txt', lastText))
      if (op === 'ask') $('#readout').scrollTop = $('#readout').scrollHeight
      for (let [id, target] of [
        ['toQuiz', 'quiz'],
        ['toCards', 'cards'],
      ])
        on(id, () => {
          state.text = lastText.slice(0, 200000)
          state.topic = ''
          if (lastText.length > 200000) notice('Loaded the first 200,000 characters.')
          go(target)
        })
    }
    if (innerWidth < 890) results.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  async function execute() {
    if (!form.reportValidity()) return
    await busy('#run', async () => {
      fileCheck(files, accept)
      const opts = Object.fromEntries(
        all('#settings input:not([type=file]),#settings select').map((el) => [
          el.id,
          el.type === 'checkbox' ? el.checked : el.value,
        ]),
      )
      if (opts.ai === 'openai') must(opts.consent, 'Confirm before sending passages to OpenAI.')
      progress.textContent = 'Processing locally…'
      form.inert = true
      try {
        const r = await convert(op, files, opts, (m) => (progress.textContent = m))
        if (!results.isConnected) return
        if (r.passages?.length && opts.ai && opts.ai !== 'local') {
          progress.textContent = 'Requesting an explanation…'
          const content =
            (opts.question || 'Summarize the following source passages.') +
            '\nUse only these extracts and cite pages.\n' +
            r.passages
              .map((p) => '[Page ' + p.page + '] ' + p.text)
              .join('\n')
              .slice(0, 9300)
          try {
            r.reply = (
              await post('chat', {
                provider: opts.ai,
                consent: opts.consent,
                messages: [{ role: 'user', content }],
              })
            ).text
          } catch (e) {
            error.textContent = e.message + ' Local excerpts are shown.'
          }
        }
        if (results.isConnected) output(r, opts)
      } finally {
        form.inert = false
        progress.textContent = ''
      }
    })
  }
  form.onsubmit = (e) => {
    e.preventDefault()
    execute()
  }
  on('run', execute)
  on(
    'question',
    (e) => {
      if (e.key === 'Enter') {
        e.preventDefault()
        execute()
      }
    },
    'keydown',
  )
}
