import { V, solar, sun, center, LY, heat, smooth, scenes } from './astronomy'
import { coords } from './cosmos-engine'
export function colourKey(ctx, w, h, y) {
  let x = w / 2,
    span = Math.min(w * 0.37, 148)
  const ramp = ctx.createLinearGradient(x - span, y, x + span, y)
  for (let [k, c] of [
    [0, '#ff7035'],
    [0.35, '#ffcb87'],
    [0.62, '#fbfbff'],
    [1, '#67a5ff'],
  ])
    ramp.addColorStop(k, c)
  ctx.fillStyle = ramp
  ctx.fillRect(x - span, y, 2 * span, 3)
  ctx.font = '600 11px Manrope, sans-serif'
  ctx.fillStyle = '#dce7ff'
  ctx.textAlign = 'left'
  ctx.fillText('Cooler', x - span, y - 8)
  ctx.textAlign = 'right'
  ctx.fillText('Hotter', x + span, y - 8)
  ctx.textAlign = 'center'
  ctx.fillText('B − V', x, y - 8)
}
export function labels(ctx, w, h, cam, v, cat, t, film, selected) {
  const hits = [],
    busy = []
  const ch = v.scene,
    compact = w < 600,
    margin = compact ? 10 : 22,
    scale = Math.min(1.25, Math.max(1, w / 1450))
  const size = Math.round((compact ? 11 : 13) * scale)
  ctx.save()
  if (film) {
    const c = scenes[ch]
    ctx.globalAlpha = smooth((Math.min(t - c.start, c.end - t) - 1.45) / 1.16)
    if (ch === 9) colourKey(ctx, w, h, h * 0.67)
  }
  function pin(pos, text, action, accent = false, sub = '', special = false) {
    const [x, y, ok] = coords(pos, cam, w, h)
    if (
      !ok ||
      x < margin ||
      x > w - margin ||
      y < (film ? 0.21 * h : 72) ||
      y > h - (film ? 0.245 * h : 102)
    )
      return
    const r = accent ? 10 : 5
    ctx.font = (accent ? '700 ' : '600 ') + (size + (accent ? 2 : 0)) + 'px Manrope, sans-serif'
    let wid = Math.max(ctx.measureText(text).width, sub ? ctx.measureText(sub).width * 0.8 : 0)
    let dir = x + wid + 50 > w - margin ? -1 : 1
    if (x + dir * (wid + 30) < 5) return
    let tx = x + dir * (accent ? 30 : 14),
      ty = y - (accent ? 25 : 7),
      l = dir === 1 ? tx : tx - wid
    if (special) ty -= 13
    if (
      !accent &&
      busy.some(([a, b, c, d]) => l + wid > a - 15 && l < c + 15 && ty > b - 11 && ty < d + 18)
    )
      return
    busy.push([l, ty - 14, l + wid, ty + (sub ? 20 : 2)])
    let col = accent ? '#ffda95' : '#ebf1ff'
    if (special) {
      const glow = ctx.createRadialGradient(x, y, 0, x, y, 56)
      glow.addColorStop(0, text === 'Vega' ? '#70b8ffcd' : '#ff8236ce')
      glow.addColorStop(1, 'transparent')
      ctx.fillStyle = glow
      ctx.fillRect(x - 56, y - 56, 112, 112)
    }
    ctx.shadowBlur = 5
    ctx.shadowColor = '#010416'
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.strokeStyle = accent ? '#ffdca6bf' : '#ccd5fb7d'
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(x + r * 0.75 * dir, y - r * 0.75)
    ctx.lineTo(tx - dir * 6, ty + 4)
    ctx.lineTo(tx + wid * dir, ty + 4)
    ctx.lineWidth = 0.8
    ctx.stroke()
    ctx.textAlign = dir === 1 ? 'left' : 'right'
    ctx.fillStyle = col
    ctx.strokeStyle = '#050716cb'
    ctx.lineWidth = 2.5
    ctx.lineJoin = 'round'
    ctx.strokeText(text, tx, ty)
    ctx.fillText(text, tx, ty)
    if (sub) {
      ctx.font = '500 ' + (size - 1) + 'px Manrope, sans-serif'
      ctx.fillStyle = '#dce7ff'
      ctx.fillText(sub, tx, ty + 21)
    }
    if (action) hits.push({ x, y, l, tx, ty, w: wid, action })
  }
  const r = v.r
  if ((film && ch === 11) || (!film && r > 4.6e6)) {
    pin(sun, 'Our Sun', cat.byName.Sun, true, 'Orion Spur')
    pin(center, 'Galactic centre', null)
  } else if (film && ch === 9) {
    for (let name of ['Arcturus', 'Vega']) {
      let s = cat.byName[name]
      pin(s.pos, s.name, s, true, '≈ ' + heat(s.ci).toLocaleString('en-US') + ' K', true)
    }
  } else if ((film && (ch === 8 || ch === 10)) || (!film && r > 1150)) {
    const candidates = cat.named.filter((s) => s.dist < Math.max(22, (r / LY) * 1.5))
    candidates.sort((a, b) => a.mag - b.mag)
    for (const s of candidates) {
      if (hits.length > (compact ? 6 : 14)) break
      if (s === selected || (!s.i && r > 1.2e6)) continue
      if (cam.position.distanceTo(s.pos) > r * 2.5) continue
      pin(s.pos, s.name, s, s.name === 'Sun')
    }
  } else if ((film && ch === 5) || (!film && r > 260 && r <= 1150)) {
    pin(sun, 'Sun', cat.byName.Sun, true)
  } else if ((film && ch === 2) || (!film && r >= 12 && r <= 260)) {
    for (let s of [solar[2], solar[5], ...solar.filter((b) => ![2, 5].includes(b.k))])
      pin(s.current || s.point, s.name, s, s.k === 2)
  } else if (film && ch === 7 && t > scenes[7].lines[1][0] - 0.42) {
    pin(cat.byName.Sirius.pos.clone().add(V(1.81, 0.446, 0.4)), 'Sirius B', null, true, 'White dwarf')
  }
  ctx.restore()
  return hits
}
