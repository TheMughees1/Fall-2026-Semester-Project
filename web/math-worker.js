// Portable symbolic calculator. Runs inside a short-lived, time-limited worker.
import n from 'nerdamer/all.min.js'
function lesson({ expr, variable, mode, domain, order, lower, upper, point }) {
  const steps = [],
    add = (label, math = '') => steps.push({ label, math }),
    finish = (answer, note = '') => ({ steps, answer, note })
  const need = (v, msg) => {
    if (!v) throw Error(msg)
  }
  expr = expr
    .replaceAll('π', 'pi')
    .replaceAll('×', '*')
    .replaceAll('÷', '/')
    .replaceAll('−', '-')
    .replaceAll('²', '^2')
    .replaceAll('³', '^3')
    .replaceAll('**', '^')
    .replace(/\bln\(/g, 'log(')
  let lines = expr
    .split(/[;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean)
  need(
    lines.length > 0 && lines.length <= 5 && expr.length <= 400,
    'Use a short expression or up to five equations.',
  )
  const allowed = [
    'cos',
    'sin',
    'tan',
    'log',
    'exp',
    'sqrt',
    'abs',
    'acos',
    'asin',
    'atan',
    'sec',
    'csc',
    'cot',
    'sinh',
    'cosh',
    'tanh',
    'pi',
  ]
  for (let t of [...lines, point, lower, upper].filter(Boolean)) {
    need(
      /^[a-zA-Z0-9\s=()+*/^.,-]+$/.test(t) &&
        !/\d{13}|\^\s*\d{3}|\^\s*[^()]*\^/.test(t) &&
        !t.includes('=='),
      'Check the notation and use smaller powers.',
    )
    need(
      (t.match(/[a-zA-Z]+/g) || []).every((k) => k.length === 1 || allowed.includes(k)),
      'Use single-letter variables and standard functions.',
    )
  }
  need(/^[a-zA-Z](,[a-zA-Z]){0,4}$/.test(variable), 'Choose a variable such as x or x,y.')
  const x = variable.split(',')[0],
    latex = (t) => n(String(t)).toTeX(),
    plain = (t) => t.text('fractions')
  const eq = lines.map((line) => {
    let [a, b = '0', ...rest] = line.split('=')
    need(!rest.length && a.trim() && b.trim(), 'Enter both sides of each equation.')
    return [a, b]
  })
  const [a, b] = eq[0],
    f = n(a)
  const display = ([left, right]) => latex(left) + '=' + latex(right)
  const approx = (e, sub) => Number(n(e, sub).evaluate().text('decimals'))
  if (mode === 'system' || lines.length > 1) {
    add(
      'Write the system in the same variable order.',
      String.raw`\begin{cases}${eq.map(display).join('\\\\')}\end{cases}`,
    )
    for (const [left, right] of eq)
      add('Move all terms to the left.', latex('(' + left + ')-(' + right + ')') + '=0')
    const pairs = n.solveEquations(lines)
    need(
      pairs.length && pairs.every(([k, v]) => Number.isFinite(+v)),
      'Use the Python edition for nonlinear or underdetermined systems.',
    )
    const vals = Object.fromEntries(pairs)
    const ans = pairs.map(([k, v]) => k + '=' + latex(v)).join('\\quad ')
    add('Eliminate the other variables and back-substitute.', ans)
    for (const [left, right] of eq) {
      let residual = approx('(' + left + ')-(' + right + ')', vals)
      need(
        Number.isFinite(residual) && Math.abs(residual) < 1e-7,
        'Verification failed. Try the Python edition.',
      )
      add(
        'Check the equation by substitution.',
        display([left, right]) + String.raw`\quad\Rightarrow\quad 0=0`,
      )
    }
    return finish(ans, 'Verified by substitution.')
  }
  if (mode === 'numeric') {
    const source = '(' + a + ')-(' + b + ')',
      g = n(source),
      slope = n.diff(g, x)
    let value = approx(point || '1', {}),
      check = (v) => approx(source, { [x]: v })
    add(
      'Write the residual and start from the supplied guess.',
      'f(' + x + ')=' + g.toTeX() + ',\\quad ' + x + '_0=' + value,
    )
    add('Find its derivative.', "f'(" + x + ')=' + slope.toTeX())
    add(
      'Apply the Newton update.',
      x + '_{n+1}=' + x + '_n-\\frac{f(' + x + '_n)}{f^\\prime(' + x + '_n)}',
    )
    for (let k = 1; k <= 24; k++) {
      const y = check(value)
      if (Math.abs(y) < 1e-11) break
      const derivative = approx(plain(slope), { [x]: value })
      need(
        Number.isFinite(y) && Number.isFinite(derivative) && Math.abs(derivative) > 1e-13,
        'Try a different starting point.',
      )
      value -= y / derivative
      if (k <= 8) add('Iteration ' + k, x + '_{' + k + '}\\approx ' + Number(value.toPrecision(12)))
    }
    let residual = check(value)
    need(
      Number.isFinite(residual) && Math.abs(residual) < 1e-8,
      'No convergence. Choose a different starting point.',
    )
    add('Check the residual.', 'f(' + Number(value.toPrecision(10)) + ')\\approx 0')
    return finish(
      x + '\\approx ' + Number(value.toPrecision(12)),
      'One approximate real root near your starting point.',
    )
  }

  if (mode === 'solve') {
    const source = '(' + a + ')-(' + b + ')',
      g = n(source)
    add('Start with the given equation.', display([a, b]))
    add('Move terms to one side and collect like terms.', g.expand().toTeX() + '=0')
    let coeff = []
    try {
      coeff = n('coeffs(' + source + ',' + x + ')')
        .text('fractions')
        .slice(1, -1)
        .split(',')
    } catch {}
    if (coeff.length === 2) {
      add(
        'Move the constant to the right.',
        latex('(' + coeff[1] + ')*' + x) + '=' + latex('-(' + coeff[0] + ')'),
      )
      add(
        'Divide both sides by the coefficient of ' + x + '.',
        x + '=\\frac{' + latex('-(' + coeff[0] + ')') + '}{' + latex(coeff[1]) + '}',
      )
    }
    if (coeff.length === 3) {
      const [c, d, k] = coeff
      add(
        'Calculate the discriminant.',
        String.raw`\Delta=b^2-4ac=${latex('(' + d + ')^2-4*(' + k + ')*(' + c + ')')}`,
      )
      add('Use the quadratic formula.', x + String.raw`=\frac{-b\pm\sqrt{\Delta}}{2a}`)
    }
    if (coeff.length > 1)
      add('Factor the polynomial where possible.', n('factor(' + source + ')').toTeX() + '=0')
    const roots = n.solveEquations(source, x)
    let ans = []
    for (const r of roots.slice(0, 16)) {
      const v = plain(r)
      if (domain !== 'complex' && /\bi\b/.test(v)) continue
      try {
        const residual = n(source, { [x]: v })
          .evaluate()
          .text('decimals')
        if (!Number.isFinite(Number(residual)) || Math.abs(Number(residual)) > 1e-7) continue
        const notation =
          x +
          (v.length > 16 ? '\\approx ' + n(v).evaluate().text('decimals').slice(0, 12) : '=' + latex(v))
        add(
          'Substitute into the original equation and check the residual.',
          notation + '\\quad\\Rightarrow\\quad L-R\\approx 0',
        )
        ans.push(notation)
      } catch {}
    }
    need(
      ans.length,
      'No verified root found. Check the domain or try the Python edition for complete solution sets.',
    )
    return finish(
      ans.join(',\\quad '),
      'Verified candidates. For periodic, symbolic or difficult equations use the Python edition.',
    )
  }
  add('Start with this expression.', f.toTeX())
  if (mode === 'derivative') {
    let g = f
    for (let i = 1; i <= Number(order); i++) {
      add(
        'Differentiate with respect to ' + x + '. Apply the product and chain rules where needed.',
        '\\frac{d}{d' + x + '}\\left(' + g.toTeX() + '\\right)',
      )
      g = n.diff(g, x)
      add('Combine terms for derivative ' + i + '.', g.toTeX())
    }
    return finish(g.toTeX())
  }
  if (mode === 'integral') {
    let g = n.integrate(f, x)
    need(!plain(g).includes('integrate'), 'Try the Python edition for this integral.')
    add('Find an antiderivative.', g.toTeX() + '+C')
    add('Differentiate to check the integrand.', n.diff(g, x).toTeX())
    if (lower || upper) {
      need(lower && upper, 'Provide both bounds.')
      add(
        'Evaluate the upper bound minus the lower bound.',
        'F(' + latex(upper) + ')-F(' + latex(lower) + ')',
      )
      return finish(
        latex('defint(' + a + ',' + lower + ',' + upper + ',' + x + ')'),
        'For improper integrals use the Python solver.',
      )
    }
    return finish(g.toTeX() + '+C', 'C is an arbitrary constant.')
  }
  if (mode === 'limit') {
    add('Approach the target value.', x + '\\to ' + latex(point || '0'))
    const r = n('limit(' + a + ',' + x + ',' + (point || '0') + ')')
    need(!plain(r).includes('limit'), 'Try the Python edition for this limit.')
    add('Evaluate the limiting expression.', r.toTeX())
    return finish(r.toTeX())
  }
  add('Expand the expression.', n('expand(' + a + ')').toTeX())
  const result = n((mode === 'factor' ? 'factor' : 'simplify') + '(' + a + ')')
  add('Combine common factors.', result.toTeX())
  return finish(result.toTeX(), 'Keep the domain restrictions of the original expression.')
}
self.onmessage = ({ data }) => {
  try {
    postMessage(lesson(data))
  } catch (e) {
    postMessage({ error: e.message || 'Try a simpler input or the Python edition.' })
  }
}
