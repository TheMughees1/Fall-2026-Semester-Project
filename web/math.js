import katex from 'katex'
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
  must,
  errorBox,
  busy,
  textFile,
  state,
} from './ui.js'
const examples = {
  solve: [
    '2x + 5 = 11',
    'x^2 - 5x + 6 = 0',
    'x^3 - 6x^2 + 11x - 6 = 0',
    '(x+2)/(x-1) = 3',
    'sqrt(x+4) = x-2',
  ],
  system: ['2x + y = 5\nx - y = 1', '3x - 2y = 4\nx + y = 8'],
  derivative: ['x^2 * sin(x)', 'sin(x^2)', 'exp(x) * cos(x)'],
  integral: ['3x^2 + 2x', 'x * exp(x)', '2x * cos(x^2)'],
  limit: ['sin(x)/x', '(exp(x)-1)/x'],
  simplify: ['(x^2-1)/(x-1)', '(x+3)^2 - 6x'],
  factor: ['x^3 - 6x^2 + 11x - 6', 'x^2 - 25'],
  numeric: ['cos(x) = x', 'x^3 - x - 2 = 0'],
  ode: ["y' + 2y = 6", "y'' - 3y' + 2y = 0"],
}
const modes = {
  solve: 'Solve an equation',
  system: 'Simultaneous equations',
  factor: 'Factor an expression',
  simplify: 'Simplify',
  derivative: 'Derivative',
  integral: 'Integral',
  limit: 'Limit',
  numeric: 'Numerical root · Newton',
  ...(python ? { ode: 'Differential equation' } : {}),
}
const typeset = (math) =>
  `<div class="math">${katex.renderToString(math, { throwOnError: false, displayMode: true, trust: false, strict: 'ignore', maxExpand: 500 })}</div>`
export function browserSolve(payload) {
  return new Promise((resolve, reject) => {
    let url = blobURL(data('mathworker')),
      worker = new Worker(url)
    URL.revokeObjectURL(url)
    const timeout = setTimeout(() => {
      worker.terminate()
      reject(Error('This calculation took too long. Try the Python edition.'))
    }, 9000)
    worker.onmessage = ({ data: r }) => {
      clearTimeout(timeout)
      worker.terminate()
      if (r.error) reject(Error(r.error))
      else resolve(r)
    }
    worker.onerror = () => {
      clearTimeout(timeout)
      worker.terminate()
      reject(Error('This input could not be solved. Check the syntax.'))
    }
    worker.postMessage(payload)
  })
}
export function math() {
  const panel = $('#panel')
  panel.innerHTML = `<div class="cols"><section class="box flow">
 <div class="spread"><h2>Equation solver</h2><span class="tag">${python ? 'Python · SymPy' : 'Portable · Nerdamer'}</span></div>
 ${field('Operation', select('mode', modes))}
 <div id="mathInput"></div>
 <details><summary>Notation & supported problems</summary><p>Use ^ for powers, * for products, / for division, sqrt(x) for roots, log(x) for the natural logarithm, and pi for π. Trigonometric functions use radians. Use single letters as variables. The constants e and i are reserved. Put simultaneous equations on separate lines.</p><p class="note">${python ? "Use y, y' and y'' for linear differential equations in x. Second order requires constant coefficients. Numerical root finds one real estimate near a starting point." : 'Use the Python edition for differential equations, numerical iterations, nonlinear systems and detailed symbolic steps.'}</p></details>
 ${errorBox}
 <div class="row">${btn('solve', 'Solve step by step', 'Calculator', 'primary')}${btn('clearEq', 'Clear', 'RotateCcw', 'flat')}</div>
 <div id="mathHist"></div></section><section class="box" id="solution" aria-live="polite">${empty('Calculator', 'Worked solution', 'Choose an example or enter a problem. The steps and answer will appear here.')}</section></div>`
  const dst = $('#solution')
  function inputs(record) {
    let m = val('mode'),
      system = m === 'system'
    let carried = state.equation?.match(/^\s*([a-zA-Z])\s*=/)?.[1]
    let initial = record?.expr ?? state.equation ?? examples[m][0]
    delete state.equation
    $('#mathInput').innerHTML =
      `<div class="flow">${field(system ? 'One equation per line' : ['solve', 'numeric', 'ode'].includes(m) ? 'Equation' : 'Expression', `<textarea id="expr" rows="${system ? 4 : 2}" autocapitalize="off" spellcheck="false" maxlength="450">${esc(initial)}</textarea>`)}
  <div class="flex">${examples[m].map((s, i) => btn('sampleEq' + i, esc(s.replace('\n', ' · ')), '', 'soft mini', `data-example="${i}"`)).join('')}</div>
  <div class="row">${field(system ? 'Variables' : 'Variable', input('variable', record?.variable || carried || (system ? 'x,y' : 'x'), 'maxlength="14" autocapitalize="off"'))}
  ${['solve', 'system'].includes(m) ? field('Domain', select('domain', { real: 'Real numbers', complex: 'Complex numbers' })) : ''}
  ${m === 'derivative' ? field('Order', select('order', { 1: 'First', 2: 'Second', 3: 'Third', 4: 'Fourth', 5: 'Fifth' })) : ''}
  ${['limit', 'numeric'].includes(m) ? field(m === 'limit' ? 'Approach value' : 'Starting point', input('point', m === 'limit' ? '0' : '1', 'maxlength="30"')) : ''}
  ${m === 'limit' && python ? field('Direction', select('side', { '+-': 'Both sides', '-': 'From left', '+': 'From right' })) : ''}</div>
  ${m === 'integral' ? `<div class="row">${field('Lower bound', input('lower', '', 'placeholder="Optional" maxlength="30"'))}${field('Upper bound', input('upper', '', 'placeholder="Optional" maxlength="30"'))}</div>` : ''}</div>`
    if (carried && $('#domain')) $('#domain').value = 'complex'
    if (record) for (let [key, v] of Object.entries(record)) if ($('#' + key)) $('#' + key).value = v
    all('[data-example]').forEach(
      (b) =>
        (b.onclick = () => {
          $('#expr').value = examples[m][+b.dataset.example]
        }),
    )
  }
  function history() {
    $('#mathHist').innerHTML = state.history.length
      ? `<details><summary>Recent problems (${state.history.length})</summary><div class="stack">${state.history.map((r, i) => btn('history' + i, esc(r.expr), '', 'mini', `data-recall="${i}"`)).join('')}</div></details>`
      : ''
    all('[data-recall]').forEach(
      (b) =>
        (b.onclick = () => {
          let r = state.history[+b.dataset.recall]
          $('#mode').value = r.mode
          inputs(r)
        }),
    )
  }
  inputs()
  history()
  on('mode', () => inputs(), 'change')
  on('clearEq', () => {
    $('#expr').value = ''
    dst.innerHTML = empty('Calculator', 'Ready', 'Enter another problem.')
    $('#error').textContent = ''
  })
  on('solve', () =>
    busy('#solve', async () => {
      let p = Object.fromEntries(
        all('#mathInput input,#mathInput select,#mathInput textarea,#mode').map((el) => [
          el.id,
          el.value.trim(),
        ]),
      )
      must(p.expr && p.variable, 'Enter your problem and its variable.')
      p.variable = p.variable.replaceAll(' ', '')
      dst.innerHTML = '<p class="note">Solving the problem…</p>'
      let r
      try {
        r = await (python ? post('solve', p) : browserSolve(p))
      } catch (e) {
        dst.innerHTML = empty(
          'Calculator',
          'Review the input',
          'Try one of the examples or simplify the expression.',
        )
        throw e
      }
      if (!dst.isConnected) return
      state.history = [p, ...state.history.filter((a) => JSON.stringify(a) !== JSON.stringify(p))].slice(
        0,
        10,
      )
      history()
      dst.innerHTML = `<div class="spread"><h2>Worked solution</h2><span class="tag">${r.steps.length} steps</span></div><div class="problem">${esc(p.expr)}</div>
  ${r.steps.map(({ label, math }, i) => `<div class="step"><span class="tag">${i + 1}</span><div><strong>${esc(label)}</strong>${math ? typeset(math) : ''}</div></div>`).join('')}
  <div class="answer"><b>Final answer</b>${typeset(r.answer)}<p>${esc(r.note)}</p></div>
  <div class="actions">${btn('print', 'Print / Save PDF', 'Printer', 'primary')}${btn('saveMath', 'Download TXT', 'Download')}</div>`
      on('saveMath', () =>
        textFile(
          'Worked-solution.txt',
          [
            p.expr,
            ...r.steps.map(({ label, math }, i) => i + 1 + '. ' + label + '\n' + math),
            'Final answer\n' + r.answer,
            r.note,
          ].join('\n\n'),
        ),
      )
      on('print', () => window.print())
      if (innerWidth < 890) dst.scrollIntoView({ behavior: 'smooth' })
    }),
  )
}
