// Local, source-grounded analysis for the portable edition.
import { must } from './ui.js'
const ignore = new Set(
  'that this between those there their than they then when where which what into during from after some both also were with because does these have before about only more other means first being each many most used page inside explain your using notes while will here give them more should describe which from through'.split(
    ' ',
  ),
)
const words = (s) =>
  (s.toLowerCase().match(/[\p{L}][\p{L}\p{N}-]{2,}/gu) || []).filter(
    (k) =>
      !ignore.has(k) &&
      ![
        'the',
        'and',
        'for',
        'are',
        'has',
        'can',
        'how',
        'you',
        'its',
        'but',
        'was',
        'one',
        'two',
        'our',
        'why',
        'not',
      ].includes(k),
  )
const lines = (s) =>
  s
    .split(/(?<=[.?!۔])\s+|\n+/u)
    .map((t) => t.trim())
    .filter(Boolean)
function ranked(terms) {
  let table = new Map()
  for (let t of terms) table.set(t, (table.get(t) || 0) + 1)
  return [...table.keys()].sort((a, b) => table.get(b) - table.get(a))
}
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    let j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}
export function searchPages(pages, question = '', length = 5) {
  const rows = pages.flatMap(({ page, text }) => lines(text).map((text) => ({ page, text })))
  const keywords = ranked(rows.flatMap((r) => words(r.text))).slice(0, 8)
  const q = words(question).filter(
    (k) => !['pdf', 'summarize', 'summary', 'tell', 'document', 'define'].includes(k),
  )
  const keys = q.length ? q : keywords
  const score = (t) =>
    (q.length && q.some((w) => t.toLowerCase().includes(w + ' is ')) ? 0.45 : 0) +
    (words(t).reduce((v, k) => v + (keys.includes(k) ? 1 : 0), 0) *
      (/\b(is|are|means|refers to)\b/i.test(t) ? 1.3 : 1)) /
      Math.sqrt(Math.max(65, t.length))
  const best = rows
    .filter((r) => r.text.split(/\s+/).length >= (q.length ? 1 : 3))
    .map((r, i) => ({ ...r, i, score: score(r.text) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, q.length ? 3 : length)
  if (!q.length) best.sort((a, b) => a.i - b.i)
  return {
    passages: best,
    keywords,
    message: best.length ? '' : 'No matching passages. Try a term printed in the document.',
  }
}
export function localStudy(action, { text, topic, count }) {
  const rows = lines(text),
    pool = ranked(words(text)),
    seen = new Set()
  must(pool.length || action === 'study', 'Add some descriptive text to your notes.')
  if (action === 'map') {
    let root = topic.trim() || pool[0]
    let branches = pool
      .filter((k) => k !== root.toLowerCase())
      .slice(0, Math.min(count, 8))
      .map((key) => {
        let src = rows.filter((s) => words(s).includes(key))
        return {
          key,
          near: ranked(src.flatMap(words))
            .filter((t) => t !== key)
            .slice(0, 2),
          source: src[0],
        }
      })
    return { topic: root, branches }
  }
  let items = [],
    cards = [],
    formulas = []
  if (action === 'study') {
    text.split('\n').forEach((s, i) => {
      for (let source of s.split(/;\s*|(?<=[.?!])\s+/)) {
        if (
          !/[=≃≈≡→∝⇌≤≥∑√∫]|\\frac|\\sum/.test(source) ||
          source.length > 220 ||
          seen.has(source.trim())
        )
          continue
        seen.add(source.trim())
        const cap = source.match(/^(.{1,62}?):\s*(.+)$/),
          formula = (cap ? cap[2] : source).trim(),
          name = cap ? cap[1].trim() : ''
        formulas.push({ name, formula, source, line: i + 1 })
        cards.push({
          front:
            'Write the formula for ' + (name || formula.split(/[=≈∝→]/)[0] || 'line ' + (i + 1)) + '.',
          back: formula,
          source,
        })
      }
    })
  }
  let ranking = new Map(pool.map((t, i) => [t, i]))
  for (let source of rows) {
    if (source.split(/\s+/).length < 4 || source.length > 350 || /[=→∝]/.test(source)) continue
    const tokens = words(source),
      answer = tokens
        .filter((t) => t.length > 3 && !seen.has(t))
        .sort((a, b) => ranking.get(a) - ranking.get(b))[0]
    if (!answer) continue
    const question = source.replace(
      new RegExp('(?<![\\p{L}\\p{N}])' + answer + '(?![\\p{L}\\p{N}])', 'giu'),
      '_______',
    )
    if (action === 'quiz') {
      let alt = pool.filter((k) => !tokens.includes(k))
      if (alt.length < 3) alt = pool.filter((k) => k !== answer)
      if (alt.length < 3 || question === source) continue
      const choices = shuffle([...shuffle(alt).slice(0, 3), answer])
      items.push({ question, choices, answer, source })
      seen.add(answer)
    } else {
      let d = source.match(/^(.{2,65}?)\s+(?:is|means|describes|refers to)\s+(.+)/i)
      cards.push({ front: d ? 'What is ' + d[1] + '?' : question, back: d ? d[2] : answer, source })
    }
    if (items.length >= count || cards.length >= count) break
  }
  if (action === 'quiz') {
    must(items.length, 'Add full sentences with at least four distinct words.')
    return { items }
  }
  must(cards.length, 'Add equations or definitions first.')
  return { cards: cards.slice(0, count), formulas: formulas.slice(0, 100) }
}
