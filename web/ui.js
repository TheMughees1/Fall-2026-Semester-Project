import { gunzipSync } from 'fflate'
export const python = /^[a-f0-9]{48}$/.test(nativeToken)
export const $ = (selector) => document.querySelector(selector)
export const main = $('#main')
export const all = (selector) => [...document.querySelectorAll(selector)]
export const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[m],
  )
export const ico = (name, size = 19) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">${iconSet[name]}</svg>`
export const btn = (id, label, icon = '', cls = '', attrs = '') =>
  `<button type="button" id="${id}" class="btn ${cls}" ${attrs}>${icon ? ico(icon, 17) : ''}${label}</button>`
export const field = (label, content) => `<label class="field"><span>${label}</span>${content}</label>`
export const input = (id, val = '', attrs = '') => `<input id="${id}" value="${esc(val)}" ${attrs}>`
export const select = (id, options) =>
  `<select id="${id}">${Object.entries(options)
    .map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`)
    .join('')}</select>`
export const tabs = (arr, key) =>
  `<div class="tabs">${arr.map(([id, title, icon]) => btn('goto-' + id, title, icon, id === key ? 'selected' : '', `data-to="${id}"`)).join('')}</div>`
export const empty = (icon, title, detail) =>
  `<div class="empty"><i>${ico(icon, 31)}</i><h3>${title}</h3><p>${detail}</p></div>`
export const must = (val, msg) => {
  if (!val) throw Error(msg)
  return val
}
export const wait = (ms) => new Promise((r) => setTimeout(r, ms))
export const size = (b) => (b < 1048576 ? Math.ceil(b / 1024) + ' KB' : (b / 1048576).toFixed(1) + ' MB')
export const pct = (v) => Math.round(100 * v) + '%'
export const val = (id) => $('#' + id)?.value
export const on = (id, handler, event = 'click') => {
  const el = $('#' + id)
  if (el) el.addEventListener(event, handler)
}
let tt
export function notice(msg) {
  const el = $('#notice')
  el.textContent = msg
  el.className = 'on'
  clearTimeout(tt)
  tt = setTimeout(() => (el.className = ''), 3900)
}
export function modal(html) {
  const d = $('#dialog')
  d.innerHTML = `<button class="icon close" id="close" aria-label="Close">${ico('X')}</button>${html}`
  on('close', () => d.close())
  d.showModal()
}
export function go(id) {
  if (location.hash === '#' + id) window.dispatchEvent(new Event('hashchange'))
  else location.hash = id
}
export async function busy(button, fn, where = '#error') {
  const el = $(where),
    b = typeof button === 'string' ? $(button) : button
  if (b?.disabled) return
  const orig = b?.innerHTML
  if (el) el.textContent = ''
  if (b) {
    b.disabled = true
    b.innerHTML = '<i class="spinner"></i> Working…'
  }
  try {
    await wait(20)
    await fn()
  } catch (err) {
    if (el?.isConnected) el.textContent = err.message || 'Something went wrong. Try a smaller file.'
    else notice(err.message)
  } finally {
    if (b) {
      b.disabled = false
      b.innerHTML = orig
    }
  }
}
export function save(name, bytes, type = 'application/octet-stream') {
  const blob = bytes instanceof Blob ? bytes : new Blob([bytes], { type })
  must(blob.size, 'Nothing to download.')
  const a = document.createElement('a'),
    u = URL.createObjectURL(blob)
  a.href = u
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(u), 60000)
}
export const textFile = (name, text) => save(name, text, 'text/plain;charset=utf-8')
export const csv = (name, table) =>
  save(
    name,
    '\uFEFF' +
      table
        .map((row) =>
          row
            .map(
              (v) =>
                '"' +
                String(v)
                  .replace(/^(\s*[+=@-])/, "'$1")
                  .replaceAll('"', '""') +
                '"',
            )
            .join(','),
        )
        .join('\r\n'),
    'text/csv;charset=utf-8',
  )
export const fromB64 = (s) => {
  const str = atob(s),
    bytes = new Uint8Array(str.length)
  for (let i = 0; i < str.length; i++) bytes[i] = str.charCodeAt(i)
  return bytes
}
export function data(k) {
  const d = document.getElementById('data-' + k)
  must(d, 'Missing asset. Reopen the complete file.')
  const a = fromB64(d.textContent)
  return d.dataset.zip ? gunzipSync(a) : a
}
export const b64 = (bytes) => {
  let temp = ''
  for (let i = 0; i < bytes.length; i += 24576)
    temp += btoa(String.fromCharCode(...bytes.subarray(i, i + 24576)))
  return temp
}
export const blobURL = (bytes) => URL.createObjectURL(new Blob([bytes], { type: 'text/javascript' }))
export const sample = (name, ext = 'jpg') =>
  new File([data('img_' + name)], name + '.' + ext, {
    type: ext === 'jpg' ? 'image/jpeg' : 'application/pdf',
  })
export const canvasBlob = (c, fmt = 'image/png', q = 0.92) =>
  new Promise((res, rej) =>
    c.toBlob((b) => (b ? res(b) : rej(Error('Could not save this image.'))), fmt, q),
  )
export function fileCheck(files, allowed) {
  must(files.length && files.length <= 24, 'Select between 1 and 24 files.')
  must(files.reduce((a, f) => a + f.size, 0) <= 32 * 1024 ** 2, 'The combined upload limit is 32 MB.')
  for (let f of files) {
    must(f.size > 0 && f.name.length <= 240, 'This file is empty or its name is too long.')
    must(
      allowed.includes(f.name.toLowerCase().split('.').pop()),
      'Choose a valid ' + allowed.join(', ').toUpperCase() + ' file.',
    )
  }
}
export async function post(url, payload) {
  let r
  try {
    r = await fetch('/api/' + url, {
      method: 'POST',
      headers: {
        'X-Sightline': nativeToken,
        'Content-Type': payload instanceof Blob ? payload.type : 'application/json',
      },
      body: payload instanceof Blob ? payload : JSON.stringify(payload),
    })
  } catch {
    throw Error('The local Python app is unavailable. Restart Sightline and open the new tab.')
  }
  const result = await r.json()
  must(r.ok, result.error || 'Unable to process this input.')
  return result
}
export const state = {
  text: '',
  topic: '',
  chat: [],
  transcript: '',
  history: [],
  mapping: {
    Open_Palm: 'Hello',
    Closed_Fist: 'Stop',
    Pointing_Up: 'One moment',
    Thumb_Up: 'Yes',
    Thumb_Down: 'No',
    Victory: 'Peace',
    ILoveYou: 'I love you',
  },
}
let cleanup
export const onExit = (fn) => (cleanup = fn)
export function reset() {
  cleanup?.()
  cleanup = null
  $('#dialog').close()
  $('#notice').className = ''
}
export const errorBox = '<div id="error" class="error" role="alert"></div>'
