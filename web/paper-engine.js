// The same document engine runs in the self-contained file and the local Python UI.
import { must, canvasBlob, wait } from './ui.js'
export const canvas = (w, h) => {
  let c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w))
  c.height = Math.max(1, Math.round(h))
  return c
}
export async function decodePicture(file, cap = 2500) {
  const bitmap = await createImageBitmap(file)
  try {
    const w = bitmap.width,
      h = bitmap.height
    must(w >= 6 && h >= 6 && w * h <= 75000000, 'Use a clear photo up to 75 megapixels.')
    let s = Math.min(1, cap / Math.max(w, h))
    const c = canvas(w * s, h * s),
      g = c.getContext('2d')
    g.fillStyle = 'white'
    g.fillRect(0, 0, c.width, c.height)
    g.imageSmoothingQuality = 'high'
    g.drawImage(bitmap, 0, 0, c.width, c.height)
    return c
  } finally {
    bitmap.close()
  }
}
export function paint(g, item) {
  const { type, x, y, w, h, ink, weight = 4, path, photo, words } = item
  g.save()
  g.fillStyle = g.strokeStyle = ink
  g.lineWidth = weight
  g.lineCap = g.lineJoin = 'round'
  if (type === 'pen' || type === 'signature') {
    g.beginPath()
    g.moveTo(...path[0])
    for (const p of path) g.lineTo(...p)
    if (path.length === 1) g.lineTo(path[0][0] + 1, path[0][1])
    g.stroke()
  } else if (type === 'stamp') {
    g.drawImage(photo, x, y, w, h)
  } else if (type === 'text' || type === 'replace') {
    if (type === 'replace') {
      g.fillStyle = '#ffffff'
      g.fillRect(x, y, w, h)
      g.fillStyle = ink
    }
    g.font = (item.bold ? 'bold ' : '') + item.size + 'px Arial, sans-serif'
    g.textBaseline = 'top'
    words.split('\n').forEach((line, j) => g.fillText(line, x, y + item.size * j * 1.18, Math.max(1, w)))
  } else if (type === 'highlight') {
    g.globalAlpha = 0.34
    g.fillRect(x, y, w, h)
  } else if (type === 'box') g.strokeRect(x, y, w, h)
  else if (type === 'redact') {
    g.fillStyle = '#000'
    g.fillRect(Math.floor(x), Math.floor(y), Math.ceil(w) + 1, Math.ceil(h) + 1)
  } else if (type === 'arrow') {
    let a = Math.atan2(h, w),
      k = Math.max(18, 4 * weight)
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + w, y + h)
    g.moveTo(x + w - k * Math.cos(a - 0.55), y + h - k * Math.sin(a - 0.55))
    g.lineTo(x + w, y + h)
    g.lineTo(x + w - k * Math.cos(a + 0.55), y + h - k * Math.sin(a + 0.55))
    g.stroke()
  }
  g.restore()
}
export function createReader({ init, open, render, lib, checked, rewrite }) {
  return async (file, password = '') => {
    await init()
    const raw = new Uint8Array(await file.arrayBuffer())
    const { doc, n, locked } = open(raw, password)
    let closed = false
    async function page(index, edge = 2050, withLines = false) {
      must(!closed, 'Reopen your PDF.')
      let pg = doc.loadPage(index)
      try {
        const [x, y, right, bottom] = pg.getBounds(),
          w = right - x,
          h = bottom - y
        must(w > 0 && h > 0 && Math.max(w, h) < Math.min(w, h) * 20, 'Unsupported page shape.')
        const scale = Math.min(4.2, edge / Math.max(w, h))
        const bytes = render(pg, 72 * scale)
        const lines = []
        if (withLines) {
          let blocks = pg.toStructuredText(),
            line
          try {
            blocks.walk({
              beginLine(box) {
                line = {
                  x: (box[0] - x) * scale,
                  y: (box[1] - y) * scale,
                  w: (box[2] - box[0]) * scale,
                  h: (box[3] - box[1]) * scale,
                  words: '',
                  size: 0,
                }
              },
              onChar(ch, pos, font, size) {
                if (line) {
                  line.words += ch
                  line.size = Math.max(line.size, size * scale)
                }
              },
              endLine() {
                if (line?.words.trim() && line.w > 0 && line.h > 0 && lines.length < 5000) lines.push(line)
                line = null
              },
            })
          } finally {
            blocks.destroy()
          }
        }
        return {
          surface: await decodePicture(new Blob([bytes], { type: 'image/png' }), edge + 4),
          w,
          h,
          lines,
        }
      } finally {
        pg.destroy()
      }
    }
    async function exportPDF(all, flatten, progress) {
      must(
        all.some((row) => row.length),
        'Add a change before exporting.',
      )
      let total = 0
      const clean = flatten || all.some((row) => row.some((op) => op.type === 'redact'))
      must(!clean || n <= 50, 'Flatten up to 50 pages. Use Split PDF first to create a smaller file.')
      const src = clean
        ? null
        : await lib.PDFDocument.load(locked ? rewrite(doc) : raw, { updateMetadata: false })
      const out = clean ? await lib.PDFDocument.create() : src
      const font = await out.embedFont(lib.StandardFonts.Helvetica)
      for (let i = 0; i < n; i++) {
        const ops = all[i]
        if (!clean && !ops.length) continue
        progress('Preparing page ' + (i + 1) + ' of ' + n + '…')
        await wait(10)
        let { surface, w, h } = await page(i)
        let target = clean ? null : out.getPage(i)
        let crop = target?.getCropBox()
        const rebuild =
          clean ||
          ops.some((a) => a.type === 'replace') ||
          target.getRotation().angle % 360 ||
          Math.abs(crop.width - w) > 0.5 ||
          Math.abs(crop.height - h) > 0.5
        const overlay = rebuild ? surface : canvas(surface.width, surface.height)
        const g = overlay.getContext('2d')
        const last = ops.at(-1)
        const vector =
          !clean &&
          last &&
          ['text', 'replace'].includes(last.type) &&
          !last.bold &&
          /^[\x20-\x7E]+$/.test(last.words)
        for (const item of ops) paint(g, vector && item === last ? { ...item, words: '' } : item)
        if (rebuild) {
          if (!clean) out.removePage(i)
          target = out.insertPage(i, [w, h])
          crop = { x: 0, y: 0, width: w, height: h }
        }
        const buffer = await (await canvasBlob(overlay, 'image/png')).arrayBuffer()
        total += buffer.byteLength
        must(total < 70 * 1024 ** 2, 'The output is too large. Use Split PDF first.')
        const pic = await out.embedPng(buffer)
        target.drawImage(pic, crop)
        if (vector) {
          const sx = w / surface.width,
            sy = h / surface.height
          let pointSize = Math.min(
            last.size * sy,
            (last.w * sx) / Math.max(0.001, font.widthOfTextAtSize(last.words, 1)),
          )
          const color = lib.rgb(...last.ink.match(/[a-f0-9]{2}/gi).map((c) => parseInt(c, 16) / 255))
          target.drawText(last.words, {
            font,
            size: pointSize,
            x: crop.x + sx * last.x,
            y: crop.y + h - last.y * sy - 0.81 * pointSize,
            color,
          })
        }
        surface.width = overlay.width = 1
      }
      return checked(clean ? 'Flattened.pdf' : 'Edited.pdf', await out.save())
    }
    return {
      n,
      page,
      exportPDF,
      close() {
        if (!closed) {
          closed = true
          doc.destroy()
        }
      },
    }
  }
}
export function inspector(lib, checked) {
  return async (docs, single, report) => {
    const out = await lib.PDFDocument.create()
    let total = 0
    for (const [index, entry] of docs.entries()) {
      report('Building page ' + (index + 1) + ' of ' + docs.length + '…')
      await wait(10)
      const surface = await entry.make()
      const { width: w, height: h } = surface
      const b = await canvasBlob(surface, 'image/jpeg', 0.94)
      total += b.size
      must(total < 62000000, 'Choose fewer pages per PDF.')
      let pic = await out.embedJpg(await b.arrayBuffer())
      const [W, H] = single === 'fit' ? [w * 0.6, h * 0.6] : w > h ? [842, 595] : [595, 842]
      const m = single === 'fit' ? 0 : 18,
        r = Math.min((W - m * 2) / w, (H - m * 2) / h)
      out
        .addPage([W, H])
        .drawImage(pic, { x: (W - r * w) / 2, y: (H - r * h) / 2, width: w * r, height: h * r })
      surface.width = 1
    }
    return checked('Scans.pdf', await out.save())
  }
}
