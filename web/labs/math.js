import {
  $,
  bind,
  button,
  sliders,
  tabs,
  panel,
  select,
  stats,
  caption,
  lesson,
  info,
  sheet,
  setup,
  fmt,
  mint,
  blue,
  red,
  gold,
  purple,
  grid,
} from './kit'
import {
  dot,
  area,
  compileExpression,
  cross,
  vectorSum,
  tau,
  abs,
  min,
  max,
  hypot,
  clamp,
  cos,
  sin,
} from './engine'
import { T, V, stage, mesh, group, rod, empty, sphere } from './stage'
const examples = ['sin(x)', 'x^2 / 3 - 2', 'x^3 / 6 - x', 'cos(2x)', 'exp(-x^2)', 'sqrt(x)', 'ln(x)']
const surfaces = [
  'sin(x) * cos(y)',
  '(x^2 - y^2) / 5',
  'cos(sqrt(x^2 + y^2)*2)',
  'exp(-(x^2+y^2)/3)*3',
  'sin(x+y) + cos(x-y)',
]
export function mathematics(life) {
  let index = 0,
    local
  const s = { x: 1.1, a: -1, b: 2.2, N: 20, ax: 2, ay: 1, az: 2, bx: -1, by: 2, bz: 1, r: 4, y: 0.4 }
  const modes = ['Differentiate', 'Integrate', 'Vectors', '3D graphs']
  let exprs = ['sin(x)', 'x^2 / 3 - 2', '', surfaces[0]]
  life.exit(() => local?.clean())
  function init() {
    local?.clean()
    local = setup()
    $('s-tools').innerHTML = ''
    $('s-extra').innerHTML = ''
    $('s-overlay').innerHTML = ''
    $('s-canvas').replaceWith(document.createElement('canvas'))
    document.querySelector('#s-viewport > canvas').id = 's-canvas'
    tabs(
      modes,
      (k) => {
        index = k
        init()
      },
      index,
    )
    const big = index === 3
    const list = big ? surfaces : examples
    panel(
      (index === 2
        ? ''
        : select('s-sample', 'Preset', list, Math.max(0, list.indexOf(exprs[index]))) +
          `<label class="lab-select">f(${big ? 'x, y' : 'x'})<input id="s-fn" autocomplete="off" spellcheck="false" maxlength="120"></label>
   ${button('s-plot', 'Plot function', 'ChartSpline', 'primary')}<div role="alert" class="lab-error" id="s-invalid"></div>`) +
        '<div id="s-fields"></div>' +
        (index !== 2
          ? '<p class="lab-note">Use + − * / ^, pi, e, sin, cos, tan, abs, sqrt, ln, log or exp. Angles use radians. Log is base 10.</p>'
          : ''),
    )
    let f
    if (index !== 2) {
      $('s-fn').value = exprs[index]
      f = compileExpression(exprs[index])
      function apply() {
        try {
          const raw = $('s-fn').value
          if (!big && /y/i.test(raw)) throw Error('Use only x for this graph.')
          const next = compileExpression(raw)
          if (!Array.from({ length: 81 }, (_, i) => next((i - 40) / 10, s.y)[0]).some(Number.isFinite))
            throw Error('No real values in the sample window.')
          f = next
          exprs[index] = raw
          $('s-invalid').textContent = ''
          update()
        } catch (err) {
          $('s-invalid').textContent = err.message + ' Previous plot retained.'
        }
      }
      bind('s-plot', apply)
      bind(
        's-fn',
        (e) => {
          if (e.key === 'Enter') apply()
        },
        'keydown',
      )
      bind(
        's-sample',
        (e) => {
          $('s-fn').value = list[e.target.value]
          apply()
        },
        'change',
      )
    }
    let update
    if (index <= 1) {
      const { g, c, size, line, disc, text, glow } = sheet()
      const tangent = index === 0
      caption(
        tangent ? 'Tangent line' : 'Signed area',
        tangent
          ? 'Drag across the graph to move the tangent point'
          : 'Green above the axis · coral below the axis',
      )
      info(
        tangent ? 'How fast does f change?' : 'From rectangles to area',
        tangent
          ? 'The gold line has slope f′(x). Forward differentiation evaluates the expression and its slope together.'
          : 'Compare midpoint rectangles with a finer Simpson estimate. Use a continuous function on the whole interval. Reversing bounds reverses the sign.',
      )
      lesson(
        ...(tangent
          ? [
              'Where is the slope of sin(x) zero near x = 1?',
              'Around π/2, the graph reaches a peak. Its derivative, cos(x), is zero there.',
            ]
          : [
              'Try x² / 3 − 2, from −1 to 1. Why is the result negative?',
              'The curve stays below the x-axis. A definite integral adds signed values. The exact answer is −34/9.',
            ]),
      )
      const fields = tangent
        ? [['x', 'Point x', -5, 5, 0.05]]
        : [
            ['a', 'Start a', -5, 5, 0.1],
            ['b', 'End b', -5, 5, 0.1],
            ['N', 'Rectangles', 2, 100, 1],
          ]
      function set() {
        sliders(fields, s, draw)
      }
      let width = 500
      function draw() {
        let [w, h] = size()
        width = w
        const S = w / 12,
          values = Array.from({ length: 601 }, (_, k) => f(k * 0.02 - 6)[0])
        const valid = values
          .filter(Number.isFinite)
          .map(abs)
          .sort((a, b) => a - b)
        const M = min(60, max(1.55, valid[Math.floor(0.83 * valid.length)] * 1.28 || 1.55)),
          Y = (h / 2 - 25) / M
        let X = (x) => w / 2 + x * S,
          P = (y) => h / 2 - y * Y
        for (let i = -5; i <= 5; i++) {
          line(X(i), 16, X(i), h - 18, i === 0 ? blue + '8e' : grid)
          if (i) text(i, X(i), h / 2 + 15, '#b8cbe4', 10)
        }
        let inc = M > 20 ? 10 : M > 9 ? 5 : M > 4 ? 2 : M > 2 ? 1 : 0.5
        for (let y = -Math.floor(M / inc) * inc; y <= M; y += inc) {
          line(0, P(y), w, P(y), y === 0 ? blue + '8e' : grid)
          if (y) text(y, w / 2 - 8, P(y) - 8, '#c3d0e8', 10, 'right')
        }
        if (!tangent) {
          let mid = 0,
            step = (s.b - s.a) / s.N
          for (let j = 0; j < s.N; j++) {
            let x = s.a + j * step,
              h0 = f(x + step / 2)[0]
            if (!Number.isFinite(h0)) {
              mid = NaN
              continue
            }
            mid += h0 * step
            g.fillStyle = h0 >= 0 ? mint + '65' : red + '77'
            g.fillRect(X(min(x, x + step)), P(0), max(0.6, abs(step * S) - 0.8), -clamp(h0 * Y, -h, h))
          }
          for (let [x, n] of [
            [s.a, 'a'],
            [s.b, 'b'],
          ]) {
            line(X(x), 44, X(x), h - 22, gold, 1, [5, 4])
            text(n + ' = ' + x, X(x), 28, gold, 11)
          }
          let val = area(f, s.a, s.b)
          stats([
            ['Integral ≈', fmt(val, 5)],
            ['Midpoint sum', fmt(mid, 5)],
            ['Δx', fmt(step, 4)],
          ])
        }
        g.beginPath()
        let prev = null
        values.forEach((y, i) => {
          let p = P(y),
            x = (w * i) / 600
          if (!Number.isFinite(y) || abs(p) > 5 * h) {
            prev = null
            return
          }
          if (prev === null || abs(prev - p) > h) g.moveTo(x, p)
          else g.lineTo(x, p)
          prev = p
        })
        g.lineWidth = 3
        g.strokeStyle = mint
        g.shadowColor = mint
        g.shadowBlur = 7
        g.stroke()
        g.shadowBlur = 0
        if (tangent) {
          const [y, d] = f(s.x)
          if (Number.isFinite(d) && abs(d) < 1e7)
            line(0, P(y + d * (-6 - s.x)), w, P(y + d * (6 - s.x)), gold, 2.1)
          if (Number.isFinite(y)) {
            line(X(s.x), P(0), X(s.x), P(y), gold, 1, [4, 4])
            glow(X(s.x), P(y), 25, gold)
            disc(X(s.x), P(y), 6, gold, '#291a0d')
          }
          stats([
            ['x', fmt(s.x)],
            ['f(x)', fmt(y, 5)],
            ['Slope', fmt(d, 5)],
          ])
        }
        text('f(x) = ' + exprs[index].slice(0, 42), 18, h - 14, mint, w > 500 ? 13 : 11, 'left')
      }
      if (tangent) {
        c.style.touchAction = 'none'
        c.style.cursor = 'crosshair'
        c.onpointerdown = (e) => {
          c.setPointerCapture(e.pointerId)
          move(e)
        }
        function move(e) {
          s.x = clamp(
            Math.round(((e.clientX - c.getBoundingClientRect().left) / width - 0.5) * 240) / 20,
            -5,
            5,
          )
          set()
          draw()
        }
        c.onpointermove = (e) => {
          if (c.hasPointerCapture(e.pointerId)) move(e)
        }
      }
      update = draw
      set()
      draw()
      let sizeKey = ''
      local.loop(() => {
        let key = c.clientWidth + ',' + c.clientHeight
        if (key !== sizeKey) {
          sizeKey = key
          draw()
        }
      }, 10)
    } else {
      const st = stage(local, 12),
        world = group(st.model)
      st.reset(0.71, 0.55, 13)
      $('s-overlay').innerHTML = ['x', 'y', 'z']
        .map((k, i) => `<i style="color:${[red, blue, mint][i]}">${k}</i>`)
        .join('')
      function axis() {
        empty(world)
        for (let i = -4; i <= 4; i++) {
          rod(world, V(-4, 0, i), V(4, 0, i), 0.009, '#435477')
          rod(world, V(i, 0, -4), V(i, 0, 4), 0.009, '#435477')
        }
        for (let [d, c] of [
          [V(5, 0, 0), red],
          [V(0, 0, -5), blue],
          [V(0, 5, 0), mint],
        ])
          rod(world, d.clone().negate().multiplyScalar(0.83), d, 0.022, c)
        st.overlay = (project) =>
          [V(5.2, 0, 0), V(0, 0, -5.2), V(0, 5.2, 0)].forEach((v, i) => {
            const [x, y] = project(v),
              e = $('s-overlay').children[i]
            e.style.left = x + 'px'
            e.style.top = y + 'px'
          })
        st.redraw()
      }
      if (big) {
        caption('Surface · z = f(x, y)', 'Drag to rotate · gold point samples the surface')
        info(
          'Reading height',
          'The vertical axis is z. The mesh clips heights at ±4 for display. A dash indicates no finite sample. Keep x and y between −4 and 4.',
        )
        lesson(
          'Plot (x² − y²) / 5. Why does it look like a saddle?',
          'Along the x-axis the surface curves upward. Along the y-axis it curves downward. Both cross at the origin.',
        )
        let dotMarker
        function sample() {
          let z = f(s.x, s.y)[0]
          dotMarker.position.set(s.x, clamp(z, -4, 4), -s.y)
          dotMarker.visible = Number.isFinite(z)
          stats([
            ['x', s.x],
            ['y', s.y],
            ['z', fmt(z, 4)],
          ])
          st.redraw()
        }
        update = () => {
          axis()
          let positions = [],
            colors = [],
            indices = [],
            N = st.lite ? 36 : 75,
            ok = []
          for (let j = 0; j <= N; j++)
            for (let i = 0; i <= N; i++) {
              let x = -4 + (i * 8) / N,
                y = -4 + (j * 8) / N,
                k = positions.length / 3,
                z = f(x, y)[0]
              ok.push(Number.isFinite(z))
              z = ok[k] ? clamp(z, -4, 4) : 0
              positions.push(x, z, -y)
              let col = new T.Color().setHSL(0.54 - z * 0.065, 0.9, 0.56)
              colors.push(...col.toArray())
              if (i && j && ok[k] && ok[k - 1] && ok[k - N - 1] && ok[k - N - 2])
                indices.push(k - N - 2, k - N - 1, k, k - N - 2, k, k - 1)
            }
          const geo = new T.BufferGeometry()
          geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
          geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
          geo.setIndex(indices)
          geo.computeVertexNormals()
          mesh(
            world,
            geo,
            new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.72 }),
          )
          if (!st.lite)
            mesh(
              world,
              geo,
              new T.MeshBasicMaterial({
                color: '#003352',
                transparent: true,
                opacity: 0.32,
                wireframe: true,
              }),
            )
          dotMarker = sphere(world, V(), 0.147, gold)
          sample()
        }
        s.x = clamp(s.x, -4, 4)
        sliders(
          [
            ['x', 'Sample x', -4, 4, 0.1],
            ['y', 'Sample y', -4, 4, 0.1],
          ],
          s,
          sample,
        )
      } else {
        caption('3D vectors', 'A · gold    B · cyan    Result · violet')
        info(
          'Combine vectors',
          'The dot product measures alignment. The cross product is perpendicular to both inputs. A zero vector has no direction.',
        )
        lesson(
          'Swap A and B. What happens to A × B?',
          'The length stays the same and the direction reverses. The dot product is unchanged.',
        )
        $('s-panel').insertAdjacentHTML(
          'afterbegin',
          select('s-op', 'Result', ['Sum A + B', 'Cross A × B', 'Difference A − B']),
        )
        const to = (p) => V(p[0], p[2], -p[1])
        update = () => {
          axis()
          let a = [s.ax, s.ay, s.az],
            b = [s.bx, s.by, s.bz],
            op = +$('s-op').value
          let r = [
            vectorSum(a, b),
            cross(a, b),
            vectorSum(
              a,
              b.map((x) => -x),
            ),
          ][op]
          let length = max(5, hypot(...r), hypot(...a), hypot(...b)),
            k = 5 / length
          for (let [u, c] of [
            [r, purple],
            [a, gold],
            [b, blue],
          ]) {
            const p = to(u).multiplyScalar(k)
            if (!p.length()) continue
            const dir = p.clone().normalize()
            rod(world, V(), p, 0.066, c)
            let tip = mesh(world, new T.ConeGeometry(0.18, 0.46, 16), c, p)
            tip.quaternion.setFromUnitVectors(V(0, 1, 0), dir)
          }
          if (!op) {
            rod(world, to(a).multiplyScalar(k), to(r).multiplyScalar(k), 0.023, '#4881a4')
            rod(world, to(b).multiplyScalar(k), to(r).multiplyScalar(k), 0.023, '#b08f56')
          }
          let den = hypot(...a) * hypot(...b)
          stats([
            ['A · B', dot(a, b)],
            ['Angle', den ? fmt((Math.acos(clamp(dot(a, b) / den, -1, 1)) * 360) / tau, 1) + '°' : '—'],
            ['Result', '(' + r.join(', ') + ')'],
          ])
        }
        bind('s-op', update, 'change')
        sliders(
          ['ax', 'ay', 'az', 'bx', 'by', 'bz'].map((k) => [k, k[0].toUpperCase() + ' · ' + k[1], -4, 4, 1]),
          s,
          update,
        )
      }
      update()
    }
  }
  init()
}
