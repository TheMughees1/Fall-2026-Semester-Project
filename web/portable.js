import { createReader, inspector } from './paper-engine'
// Lazy-loaded browser PDF and Office engines. No network or file-system access.
import * as lib from 'pdf-lib'
import { zipSync, unzipSync } from 'fflate'
import { Document, Paragraph, Packer, ImageRun, TextRun } from 'docx'
import mammoth from 'mammoth/mammoth.browser.js'
import * as XLSX from 'xlsx'
import PptxGenJS from 'pptxgenjs'

import { must, data, blobURL, canvasBlob, b64, wait } from './ui.js'
import { searchPages } from './analysis.js'
let mu
export async function init() {
  if (!mu) {
    window.$libmupdf_wasm_Module = { wasmBinary: data('mu_wasm'), locateFile: (name) => name }
    let url = blobURL(data('mu_js'))
    try {
      mu = await import(url)
    } finally {
      URL.revokeObjectURL(url)
      delete window.$libmupdf_wasm_Module
    }
  }
}
const decoder = new TextDecoder()
const bytes = async (f) => new Uint8Array(await f.arrayBuffer())
const result = (name, bytes, notice = '') => {
  must(bytes.length && bytes.length <= 72 * 1024 ** 2, 'Choose fewer pages or lower the resolution.')
  return { name, bytes, notice }
}
function indices(pages, n) {
  if (!pages?.trim()) return Array.from({ length: n }, (_, i) => i)
  let out = []
  for (let part of pages.split(',')) {
    const m = part.match(/^\s*(\d+)\s*(?:[-–]\s*(\d+)\s*)?$/)
    must(m, 'Use a range like 1,3-5.')
    let a = +m[1],
      b = +(m[2] || a),
      d = b >= a ? 1 : -1
    must(Math.min(a, b) > 0 && Math.max(a, b) <= n, 'Use page numbers between 1 and ' + n + '.')
    for (let k = a; k !== b + d; k += d) out.push(k - 1)
    must(out.length <= n, 'Enter each page only once.')
  }
  must(new Set(out).size === out.length, 'Enter each page only once.')
  return out
}
function open(raw, password) {
  must(
    decoder.decode(raw.subarray(0, 1024)).includes('%PDF-') &&
      decoder.decode(raw.subarray(-8192)).includes('%%EOF'),
    'The PDF is invalid or incomplete.',
  )
  const doc = mu.Document.openDocument(raw, 'application/pdf')
  const locked = doc.needsPassword()
  if (locked && (!password || !doc.authenticatePassword(password))) {
    doc.destroy()
    throw Error('Enter the correct PDF password.')
  }
  const n = doc.countPages()
  if (!n || n > 350) {
    doc.destroy()
    throw Error('Choose a PDF with 1–350 pages.')
  }
  return { doc, locked, n }
}
function rewrite(doc, pass = '') {
  const buffer = doc.saveToBuffer(
    'garbage=3,compress,compress-fonts,compress-images,' +
      (pass ? 'encrypt=aes-256,user-password=' + pass + ',owner-password=' + pass : 'decrypt'),
  )
  try {
    return buffer.asUint8Array().slice()
  } finally {
    buffer.destroy()
  }
}
function checked(name, buf, password = '', notice = '') {
  const { doc, locked, n } = open(buf, password)
  try {
    must(!!locked === !!password, 'Password verification failed.')
    doc.loadPage(n - 1).destroy()
    return result(name, buf, notice)
  } finally {
    doc.destroy()
  }
}
function render(page, dpi, format = 'png', q = 90) {
  const [x, y, r, b] = page.getBounds(),
    s = dpi / 72,
    w = (r - x) * s,
    h = (b - y) * s
  must(
    w > 0 && h > 0 && w * h <= 17000000 && Math.max(w, h) < 13000,
    'This page is too large. Lower the DPI.',
  )
  let pix = page.toPixmap(mu.Matrix.scale(s, s), mu.ColorSpace.DeviceRGB, false, true)
  try {
    return (format === 'png' ? pix.asPNG() : pix.asJPEG(q)).slice()
  } finally {
    pix.destroy()
  }
}
function text(page) {
  const obj = page.toStructuredText()
  try {
    return obj.asText().trim()
  } finally {
    obj.destroy()
  }
}
async function ocr(lang = 'eng') {
  const url = blobURL(data('ocr_worker')),
    worker = new Worker(url)
  const ask = (payload, transfer = []) =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(Error('OCR is taking too long. Try a lower resolution.')),
        90000,
      )
      worker.onmessage = ({ data: r }) => {
        clearTimeout(timer)
        r.error ? reject(Error(r.error)) : resolve(r)
      }
      worker.onerror = () => {
        clearTimeout(timer)
        reject(Error('Cannot initialize OCR. Try the Python edition.'))
      }
      worker.postMessage(payload, transfer)
    })
  const assets = Object.fromEntries(lang.split('+').map((code) => [code, data(code)]))
  try {
    await ask(
      { lang, assets },
      Object.values(assets).map((v) => v.buffer),
    )
  } catch (e) {
    worker.terminate()
    throw e
  } finally {
    URL.revokeObjectURL(url)
  }
  return { recognize: (image) => ask({ image }, [image.buffer]), terminate: () => worker.terminate() }
}
async function read(doc, ids, op, o, progress) {
  const scan = o.scan || op === 'ocr'
  must(!scan || ids.length <= 25, 'Choose at most 25 pages for OCR.')
  let engine = scan ? await ocr(o.lang) : null,
    pages = [],
    total = 0
  try {
    for (let i of ids) {
      progress((scan ? 'Reading scan' : 'Reading page') + ' ' + (i + 1) + '…')
      let pg = doc.loadPage(i)
      try {
        let line = scan ? (await engine.recognize(render(pg, +o.dpi || 180))).data.text.trim() : text(pg)
        total += line.length
        must(total < 650000, 'Use a shorter page range.')
        pages.push({ page: i + 1, text: line })
      } finally {
        pg.destroy()
      }
    }
  } finally {
    if (engine) await engine.terminate()
  }
  must(
    pages.some((p) => p.text),
    'No text found. Use OCR for scanned pages.',
  )
  if (op === 'ask') must(o.question?.trim(), 'Enter a question.')
  return ['summary', 'ask'].includes(op)
    ? searchPages(pages, op === 'ask' ? o.question : '', +o.length || 5)
    : { pages }
}
async function images(files, layout) {
  const out = await lib.PDFDocument.create()
  for (let file of files) {
    let bitmap = await createImageBitmap(file)
    let { width: w, height: h } = bitmap
    must(w * h <= 24000000, 'Choose a photo below 24 megapixels.')
    let c = document.createElement('canvas')
    c.width = w
    c.height = h
    let cx = c.getContext('2d')
    cx.fillStyle = '#fff'
    cx.fillRect(0, 0, w, h)
    cx.drawImage(bitmap, 0, 0)
    bitmap.close()
    let image = await out.embedJpg(await bytes(await canvasBlob(c, 'image/jpeg', 0.93)))
    const [pw, ph] = layout === 'fit' ? [0.75 * w, 0.75 * h] : w > h ? [842, 595] : [595, 842]
    let ratio = Math.min((pw - (layout === 'fit' ? 0 : 40)) / w, (ph - (layout === 'fit' ? 0 : 40)) / h)
    out.addPage([pw, ph]).drawImage(image, {
      width: w * ratio,
      height: h * ratio,
      x: (pw - w * ratio) / 2,
      y: (ph - h * ratio) / 2,
    })
  }
  return checked('Images.pdf', await out.save())
}
export async function docText(file) {
  const a = await bytes(file)
  let total = 0,
    n = 0
  const doc = unzipSync(a, {
    filter: (entry) => {
      total += entry.originalSize
      n++
      must(
        n < 3000 && total < 100000000 && !/vbaProject\.bin/i.test(entry.name),
        'Use a smaller Word file without macros.',
      )
      return ['word/document.xml', '[Content_Types].xml'].includes(entry.name)
    },
  })
  must(
    doc['word/document.xml'] &&
      doc['[Content_Types].xml'] &&
      !decoder.decode(doc['word/document.xml']).includes('<!DOCTYPE'),
    'This DOCX file is invalid.',
  )
  const raw = await mammoth.extractRawText({ arrayBuffer: a.buffer })
  must(raw.value.trim(), 'No text found in the Word document. Use the Python edition for embedded images.')
  return raw.value
}
async function word(file) {
  let content = await docText(file)
  must(content.length <= 220000, 'Choose a shorter document.')
  let out = await lib.PDFDocument.create(),
    font = await out.embedFont(lib.StandardFonts.Helvetica)
  let c = document.createElement('canvas')
  c.width = 1190
  c.height = 1684
  let ctx = c.getContext('2d')
  ctx.font = '24px Arial'
  const unicode = /[^\x09-\x0D\x20-\x7e\xa0-\xff]/.test(content)
  let page,
    y = 0
  const finish = async () => {
    if (page && unicode) {
      const img = await out.embedPng(await bytes(await canvasBlob(c)))
      page.drawImage(img, { x: 0, y: 0, width: 595, height: 842 })
    }
  }
  async function line(s) {
    if (y < 50) {
      await finish()
      must(out.getPageCount() < 300, 'Choose a shorter Word document.')
      page = out.addPage([595, 842])
      y = 790
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, 1190, 1684)
      ctx.fillStyle = '#17182e'
    }
    if (unicode) {
      const rtl = /[\u0600-\u06ff]/.test(s)
      ctx.textAlign = rtl ? 'right' : 'left'
      ctx.fillText(s, rtl ? 1090 : 100, 1684 - y * 2, 990)
    } else page.drawText(s, { x: 50, y, font, size: 12, maxWidth: 495 })
    y -= 18
  }
  for (let paragraph of content.split(/\n/)) {
    let row = ''
    for (let token of paragraph.split(/\s+/)) {
      for (let bit of token.match(/.{1,64}/gu) || ['']) {
        let trial = (row + ' ' + bit).trim()
        if (ctx.measureText(trial).width > 985 && row) {
          await line(row)
          row = bit
        } else row = trial
      }
    }
    await line(row)
  }
  await finish()
  return checked(
    'Word-text.pdf',
    await out.save(),
    '',
    'Reflowed text. Pictures and complex formatting need the Python edition.',
  )
}
function table(page) {
  const s = page.toStructuredText()
  try {
    let blocks = JSON.parse(s.asJSON()).blocks,
      rows = new Map()
    for (let block of blocks)
      for (let line of block.lines || []) {
        const k = Math.round(line.bbox.y / 4)
        if (!rows.has(k)) rows.set(k, [])
        rows.get(k).push(line)
      }
    return [...rows.keys()]
      .sort((a, b) => a - b)
      .map((k) =>
        rows
          .get(k)
          .sort((a, b) => a.bbox.x - b.bbox.x)
          .flatMap((l) => l.text.trim().split(/\t|\s{3,}/)),
      )
  } finally {
    s.destroy()
  }
}
async function office(doc, ids, op, o, progress) {
  let book = op === 'excel' ? XLSX.utils.book_new() : null,
    slides = op === 'ppt' ? new PptxGenJS() : null,
    paras = [],
    total = 0
  if (slides) slides.layout = 'LAYOUT_WIDE'
  for (let i of ids) {
    const pg = doc.loadPage(i)
    try {
      progress('Converting page ' + (i + 1) + '…')
      await wait(8)
      const [x, y, b, t] = pg.getBounds(),
        w = b - x,
        h = t - y,
        body = text(pg)
      if (book) {
        let rows = table(pg)
        total += rows.length
        const sheet = XLSX.utils.aoa_to_sheet(rows.length ? rows : [['No selectable text. Run OCR.']])
        sheet['!cols'] = Array.from(
          { length: Math.min(128, Math.max(1, ...rows.slice(0, 500).map((r) => r.length))) },
          () => ({ wch: 29 }),
        )
        XLSX.utils.book_append_sheet(book, sheet, 'Page ' + (i + 1))
      } else if (slides) {
        let v = render(pg, 135, 'jpg', 91),
          k = Math.min(13.333 / w, 7.5 / h),
          slide = slides.addSlide()
        total += v.length
        slide.addImage({
          data: 'data:image/jpeg;base64,' + b64(v),
          w: w * k,
          h: h * k,
          x: (13.333 - w * k) / 2,
          y: (7.5 - h * k) / 2,
        })
        if (body) slide.addNotes(body.slice(0, 24000))
      } else {
        let before = paras.length > 0
        if (o.wordMode === 'visual' || !body) {
          let v = render(pg, 130, 'jpg', 92),
            k = Math.min(570 / w, 810 / h)
          total += v.length
          paras.push(
            new Paragraph({
              pageBreakBefore: before,
              children: [
                new ImageRun({ type: 'jpg', data: v, transformation: { width: w * k, height: h * k } }),
              ],
            }),
          )
        } else
          for (let ln of body.split('\n')) {
            paras.push(
              new Paragraph({
                pageBreakBefore: before,
                children: [new TextRun({ text: ln, size: 22 })],
              }),
            )
            before = false
          }
      }
      must(total < 70000000 && paras.length < 40000, 'Convert fewer pages at once.')
    } finally {
      pg.destroy()
    }
  }
  if (slides)
    return result('Presentation.pptx', new Uint8Array(await slides.write({ outputType: 'arraybuffer' })))
  if (book) {
    must(total, 'Run OCR for image-only documents.')
    return result(
      'Tables.xlsx',
      new Uint8Array(XLSX.write(book, { type: 'array', bookType: 'xlsx', compression: true })),
    )
  }
  const docx = new Document({
    sections: [
      {
        properties: { page: { margin: { top: 800, bottom: 800, left: 800, right: 800 } } },
        children: paras,
      },
    ],
  })
  return result('Document.docx', await bytes(await Packer.toBlob(docx)))
}
async function copy(source, ids, out) {
  const dst = out || (await lib.PDFDocument.create())
  for (let p of await dst.copyPages(source, ids)) dst.addPage(p)
  return dst
}
async function marks(dst, ids, op, o) {
  const msg = op === 'watermark' ? o.mark.trim() : ''
  must(op !== 'watermark' || msg, 'Enter the watermark text.')
  for (let [idx, i] of ids.entries()) {
    const p = dst.getPage(i),
      { width: w, height: h } = p.getSize()
    let c = document.createElement('canvas')
    c.width = 1600
    c.height = 220
    let ctx = c.getContext('2d')
    ctx.fillStyle = op === 'watermark' ? '#6041bc' : '#272949'
    ctx.font = 'bold 160px Arial'
    ctx.textAlign = 'center'
    ctx.fillText(msg || String(+o.start + idx), 800, 168, 1570)
    const im = await dst.embedPng(await bytes(await canvasBlob(c))),
      width = msg ? w * 0.85 : Math.min(120, w * 0.6),
      height = (width * 220) / 1600
    p.drawImage(im, {
      x: (w - width) / 2,
      y: msg ? (h - height) / 2 : o.position === 'top' ? h - height - 12 : 12,
      width,
      height,
      opacity: msg ? +o.opacity / 100 : 1,
    })
  }
}
export async function convert(op, files, o = {}, progress = () => {}) {
  await init()
  if (op === 'word_pdf') return word(files[0])
  if (op === 'image_pdf') return images(files, o.layout)
  if (op === 'merge') {
    must(files.length >= 2, 'Choose two or more PDF files.')
    const out = await lib.PDFDocument.create()
    for (let f of files) {
      const raw = await bytes(f),
        { doc, locked, n } = open(raw, o.password)
      try {
        must(out.getPageCount() + n <= 350, 'Merge up to 350 pages in one batch.')
        await copy(await lib.PDFDocument.load(locked ? rewrite(doc) : raw), indices('', n), out)
      } finally {
        doc.destroy()
      }
    }
    return checked('Merged.pdf', await out.save())
  }
  const raw = await bytes(files[0]),
    { doc, locked, n } = open(raw, o.password)
  try {
    let ids = indices(o.pages, n)
    if (op === 'unlock') {
      must(locked, 'This PDF has no open password.')
      const unlocked = rewrite(doc),
        verify = open(unlocked, '')
      try {
        must(verify.n === n && !verify.locked, 'Unlock check failed.')
        for (let i = 0; i < n; i++) {
          let a = doc.loadPage(i),
            b = verify.doc.loadPage(i)
          try {
            must(text(a) === text(b), 'The unlocked text changed. Keep your original.')
          } finally {
            a.destroy()
            b.destroy()
          }
        }
      } finally {
        verify.doc.destroy()
      }
      return result('Unlocked.pdf', unlocked)
    }
    if (op === 'protect') {
      let pw = o.newPassword || ''
      must(
        pw.trim() === pw &&
          pw.length >= 8 &&
          new TextEncoder().encode(pw).length <= 120 &&
          !/[,=\r\n\0]/.test(pw),
        'Use at least 8 characters with no commas, equals signs or outer spaces, up to 120 bytes.',
      )
      must(pw === o.confirm, 'The new passwords do not match.')
      return checked('Protected.pdf', rewrite(doc, pw), pw)
    }
    if (['summary', 'ask', 'extract', 'ocr'].includes(op)) return await read(doc, ids, op, o, progress)
    if (op === 'pdf_word' && o.wordMode === 'ocr') {
      const { pages } = await read(doc, ids, 'ocr', o, progress)
      const paras = []
      for (const { text } of pages) {
        for (const [index, line] of text.split('\n').entries()) {
          const rtl = /[\u0600-\u06ff]/.test(line)
          paras.push(
            new Paragraph({
              pageBreakBefore: paras.length > 0 && index === 0,
              bidirectional: rtl,
              children: [
                new TextRun({
                  text: line.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, ''),
                  rightToLeft: rtl,
                  size: 23,
                }),
              ],
            }),
          )
        }
      }
      const word = new Document({ sections: [{ children: paras }] })
      return result(
        'Recognised.docx',
        await bytes(await Packer.toBlob(word)),
        'OCR text is editable. Check spelling, names and numbers.',
      )
    }
    if (['pdf_word', 'excel', 'ppt'].includes(op)) return await office(doc, ids, op, o, progress)
    if (op === 'compress') {
      let packed = rewrite(doc)
      if (o.profile !== 'lossless') {
        const out = await lib.PDFDocument.create(),
          low = o.profile === 'small'
        let total = 0
        for (let i of ids) {
          let page = doc.loadPage(i)
          try {
            const [x, y, b, t] = page.getBounds(),
              v = render(page, low ? 88 : 125, 'jpg', low ? 55 : 78)
            total += v.length
            if (total > raw.length) break
            const im = await out.embedJpg(v)
            out.addPage([b - x, t - y]).drawImage(im, { x: 0, y: 0, width: b - x, height: t - y })
          } finally {
            page.destroy()
          }
        }
        if (out.getPageCount() === n) {
          let flat = await out.save()
          if (flat.length < packed.length) packed = flat
        }
      }
      return packed.length < raw.length
        ? checked(
            'Compressed.pdf',
            packed,
            '',
            'Reduced by ' + Math.round((1 - packed.length / raw.length) * 100) + '%.',
          )
        : result('Original-size.pdf', raw, 'No smaller copy was produced. This is your original file.')
    }
    if (['jpg', 'png'].includes(op) || (op === 'split' && o.splitMode === 'each')) {
      let parts = {},
        total = 0,
        base = op === 'split' ? await lib.PDFDocument.load(locked ? rewrite(doc) : raw) : null
      for (let i of ids) {
        progress('Exporting page ' + (i + 1) + '…')
        await wait(5)
        let value
        if (base) value = await (await copy(base, [i])).save()
        else {
          let pg = doc.loadPage(i)
          try {
            value = render(pg, +o.dpi || 150, op, +o.quality || 91)
          } finally {
            pg.destroy()
          }
        }
        total += value.length
        must(total <= 72000000, 'Reduce your page range or resolution.')
        let name = 'Page-' + String(i + 1).padStart(3, '0') + '.' + (base ? 'pdf' : op)
        if (ids.length === 1 && !base) return result(name, value)
        parts[name] = value
      }
      return result('Pages.zip', zipSync(parts, { level: 2 }))
    }
    let base = await lib.PDFDocument.load(locked ? rewrite(doc) : raw),
      out = base
    if (op === 'rearrange' || op === 'split') {
      must(op !== 'rearrange' || ids.length === n, 'Include every page once.')
      out = await copy(base, ids)
    } else if (op === 'delete') {
      must(ids.length < n, 'Keep at least one page.')
      ids.sort((a, b) => b - a).forEach((i) => base.removePage(i))
    } else if (op === 'rotate') {
      for (let i of ids) {
        let pg = base.getPage(i)
        pg.setRotation(lib.degrees((pg.getRotation().angle + +o.rotation) % 360))
      }
    } else if (op === 'numbers' || op === 'watermark') await marks(base, ids, op, o)
    else throw Error('Choose a PDF operation.')
    return checked(op + '.pdf', await out.save())
  } finally {
    doc.destroy()
  }
}
export const paperOpen = createReader({ init, open, render, lib, checked, rewrite })
export const createScans = async (...args) => {
  await init()
  return inspector(lib, checked)(...args)
}
