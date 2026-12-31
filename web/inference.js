import labels from './labels.json'
const sigmoid = (x) => 1 / (1 + Math.exp(-x)),
  dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1])
const make = (w, h) => new OffscreenCanvas(w, h)
const ctx = (c) => c.getContext('2d', { willReadFrequently: true })
const maxindex = (arr) => arr.reduce((best, v, i) => (v > arr[best] ? i : best), 0)
function normalise(pts) {
  let col = (n) => pts.map((p) => p[n])
  let span = (n) => Math.max(...col(n)) - Math.min(...col(n))
  let k = Math.max(0.00001, span(0), span(1))
  return pts.flatMap((p) => p.map((v, i) => (v - pts[0][i]) / k))
}
function imageInput(im, n, mode = 'zero', roi = null) {
  let tile = make(n, n),
    c = ctx(tile)
  if (roi) {
    const [x, y, side, angle] = roi
    c.translate(n * 0.5, n * 0.5)
    c.rotate(-angle)
    c.scale(n / side, n / side)
    c.translate(-x, -y)
    c.drawImage(im, 0, 0)
  } else c.drawImage(im, 0, 0, n, n)
  let data = c.getImageData(0, 0, n, n).data
  const out = new Float32Array(n * n * 3),
    scale = mode === 'zero' ? 255 : 127.5,
    offset = mode === 'zero' ? 0 : 1
  for (let i = 0, j = 0; i < data.length; i += 4) {
    out[j++] = data[i] / scale - offset
    out[j++] = data[i + 1] / scale - offset
    out[j++] = data[i + 2] / scale - offset
  }
  return out
}
function rotate(x, y, ang) {
  let co = Math.cos(ang),
    si = Math.sin(ang)
  return [x * co - y * si, x * si + y * co]
}
function project(roi, x, y, z = 0) {
  const [u, v, sz, a] = roi,
    [px, py] = rotate((x - 0.5) * sz, (y - 0.5) * sz, a)
  return [px + u, py + v, z * sz]
}
function rectCount(list) {
  const m = {}
  for (let k of list) m[k] = (m[k] || 0) + 1
  return m
}
function overlap(a, b) {
  let w = Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0]))
  let h = Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]))
  return (w * h) / (a[2] * a[3] + b[2] * b[3] - w * h + 0.0001)
}
export class Engine {
  constructor(tf, assets) {
    this.tf = tf
    this.assets = assets
    this.models = {}
    if (assets.anchors)
      this.anchors = new Float32Array(
        assets.anchors.buffer,
        assets.anchors.byteOffset,
        assets.anchors.byteLength / 4,
      )
  }
  infer(name, ...inputs) {
    const m = this.tf
    if (!this.models[name]) {
      const bytes = this.assets[name],
        ptr = m._malloc(bytes.length)
      m.HEAPU8.set(bytes, ptr)
      let status = m.TFLiteWebModelRunner.CreateFromBufferAndOptions(ptr, bytes.length, {
        numThreads: 1,
        enableProfiling: false,
        maxProfilingBufferEntries: 1024,
      })
      if (!status.ok()) throw new Error(status.errorMessage())
      let net = status.value(),
        a = net.GetInputs(),
        b = net.GetOutputs(),
        values = (v) => Array.from({ length: v.size() }, (_, i) => v.get(i))
      this.models[name] = { net, i: values(a), o: values(b) }
    }
    const inst = this.models[name]
    inst.i.forEach((v, i) => v.data().set(inputs[i]))
    if (!inst.net.Infer()) throw Error('Inference failed on ' + name)
    return inst.o.map((v) => v.data())
  }
  objects(a, threshold) {
    const [s, b] = this.infer('objects', imageInput(a, 320, 'signed')),
      W = a.width,
      H = a.height,
      A = this.anchors
    let hits = []
    for (let i = 0; i < 19206; i++) {
      let k = i * 90
      for (let j = k + 1; j < (i + 1) * 90; j++) if (s[j] > s[k]) k = j
      if (s[k] < threshold || !labels[k % 90] || labels[k % 90] === '???') continue
      let j = i * 4,
        x = (A[j] + A[j + 2] * b[j + 1]) * W,
        y = (A[j + 1] + A[j + 3] * b[j]) * H,
        w = Math.exp(b[j + 3]) * A[j + 2] * W,
        h = Math.exp(b[j + 2]) * A[j + 3] * H
      hits.push({ rect: [x - w / 2, y - h / 2, w, h], label: labels[k % 90], score: s[k] })
    }
    let selected = []
    for (let it of hits.sort((a, b) => b.score - a.score)) {
      if (!selected.some((r) => overlap(it.rect, r.rect) > 0.42)) {
        selected.push(it)
        if (selected.length >= 20) break
      }
    }
    const items = selected.map(({ rect: [x, y, w, h], label, score }) => ({
      box: [x / W, y / H, w / W, h / H],
      score,
      label,
    }))
    return { items, counts: rectCount(items.map((i) => i.label)) }
  }
  region(a) {
    const size = 192,
      span = Math.max(a.width, a.height)
    let [boxes, scores] = this.infer(
      'hand_detector',
      imageInput(a, size, 'zero', [a.width / 2, a.height / 2, span, 0]),
    )
    let best = maxindex(scores)
    if (sigmoid(scores[best]) < 0.47) return null
    let offset = 18 * best,
      cell = best,
      side = 0
    for (let [stride, per] of [
      [8, 2],
      [16, 6],
    ]) {
      let len = (size / stride) ** 2 * per
      if (cell < len) {
        cell = Math.floor(cell / per)
        side = stride
        break
      }
      cell -= len
    }
    let s = span / size,
      x = ((cell % (size / side)) + 0.5) * side,
      y = (Math.floor(cell / (size / side)) + 0.5) * side
    let get = (k) => [
      (x + boxes[offset + k]) * s + (a.width - span) / 2,
      (y + boxes[offset + k + 1]) * s + (a.height - span) / 2,
    ]
    let base = get(4),
      end = get(8),
      angle = Math.atan2(end[0] - base[0], base[1] - end[1])
    let center = get(0),
      width = Math.max(boxes[offset + 2], boxes[offset + 3]) * s
    let [dx, dy] = rotate(0, -width * 0.5, angle)
    return [center[0] + dx, center[1] + dy, width * 2.6, angle]
  }
  sign(a, threshold) {
    let W = a.width,
      H = a.height,
      roi = this.region(a),
      pts,
      cls = 0,
      score = 0
    if (roi) {
      let [joints, exists, handed, world] = this.infer(
        'hand_landmarks_detector',
        imageInput(a, 224, 'zero', roi),
      )
      if (exists[0] > 0.45) {
        pts = Array.from({ length: 21 }, (_, i) =>
          project(roi, joints[i * 3] / 224, joints[i * 3 + 1] / 224, joints[i * 3 + 2] / 224 / 0.4),
        )
        const worldRot = pts.map((_, i) => [
          ...rotate(world[i * 3], world[i * 3 + 1], roi[3]),
          world[i * 3 + 2],
        ])
        const embedding = this.infer(
          'gesture_embedder',
          normalise(pts),
          [handed[0]],
          normalise(worldRot),
        )[0].slice()
        const scores = this.infer('canned_gesture_classifier', embedding)[0]
        cls = maxindex(scores)
        score = scores[cls]
        if (score < threshold) cls = 0
      }
    }

    const points = pts ? pts.map(([x, y, z]) => [x / W, y / H, z / W]) : []
    const label = [
      '',
      'Closed_Fist',
      'Open_Palm',
      'Pointing_Up',
      'Thumb_Down',
      'Thumb_Up',
      'Victory',
      'ILoveYou',
    ][cls]
    let digit = ''
    if (points.length) {
      const d = (i, j) => dist(points[i], points[j])
      const fingers = [8, 12, 16, 20].map((i) => +(d(i, 0) > 1.18 * d(i - 2, 0))).join('')
      const thumb = d(4, 17) > 1.24 * d(5, 17) && d(4, 5) > 0.56 * d(5, 17)
      digit =
        fingers === '1000' && !thumb
          ? '1'
          : fingers === '1100'
            ? thumb
              ? '3'
              : '2'
            : fingers === '1111'
              ? thumb
                ? '5'
                : '4'
              : ''
    }
    return { points, label, score: cls ? score : null, digit }
  }
}
