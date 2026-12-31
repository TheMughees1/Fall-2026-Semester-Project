// Run from the web folder with 'node labs/test-engine.cjs'. No browser or build needed.
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict')
const moduleText = fs.readFileSync(path.join(__dirname, 'engine.js'))
const close = (got, want, tol = 1e-8) => assert.ok(Math.abs(got - want) <= tol, [got, want].join(' ≠ '))
async function run() {
  const {
    area,
    compileExpression: fn,
    flight,
    pendulum,
    magnet,
    coulomb,
    circuit,
    dot,
    cross,
  } = await import('data:text/javascript;base64,' + moduleText.toString('base64'))
  close(flight(9.81, 22, 30).range, 42.727451114339274)
  close(flight(9.81, 22, 60).range, flight(9.81, 22, 30).range)
  close(flight(9.81, 0, 0, 10).time, Math.sqrt(20 / 9.81))
  close(pendulum(9.81, 4, 60).T / pendulum(9.81, 1, 60).T, 2)
  close(pendulum(9.81, 1, 70).at(1)[0], (70 * Math.PI) / 180)
  close(coulomb(2, -3, 2) / coulomb(2, -3, 1), 0.25)
  close(magnet(-3, 10), -6)
  close(fn('x^2')(2)[1], 4)
  close(fn('sin(2x)')(0)[1], 2)
  close(fn('-x^2 + cos(y)')(3, 0)[0], -8)
  close(area(fn('x^2'), 0, 3), 9)
  close(area(fn('sin(x)'), Math.PI, 0), -2)
  assert.throws(() => fn('alert(x)'))
  assert.throws(() => fn('sqrt(x'))
  assert.ok(Number.isNaN(area(fn('1/x'), -1, 1)))
  assert.deepEqual(cross([1, 0, 0], [0, 1, 0]), [0, 0, 1])
  assert.equal(dot([1, 2, 3], [2, -1, 0]), 0)
  const R = { type: 'R', value: 1000 },
    L = { type: 'L', value: 'Red' },
    C = { type: 'C', value: 1000 }
  const [a, b, c, d, e] = circuit(
    [[R, L], [R, C], [{ type: 'W' }], [R, { ...L, reverse: true }], [R, { type: 'gap' }]],
    5,
    true,
    1,
  )
  close(a.current, 0.0031)
  close(b.voltage, 5 * (1 - Math.exp(-1)))
  assert.ok(c.unsafe)
  close(d.current + e.current, 0)
  close(circuit([[R, L]], 5, false, 3)[0].current, 0)
  console.log('All physics, calculus, vector and circuit reference checks passed.')
}
run().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
