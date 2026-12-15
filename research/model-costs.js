// Offline sensitivity analysis for docs/openrouter.md. No network, key, or save needed.
import { chapterYears } from '../lorebook.js'

const years = (30 * 24 * 60) / 5
const chapterCount = years / chapterYears
// USD per million uncached input and output tokens at the named routes in the note.
const rates = {
  mini: [0.15, 0.5],
  small: [0.3, 1],
  flash: [0.15, 0.5],
  haiku: [0.1, 0.5],
  luna: [0.1, 0.5],
  glm: [0.56, 1.76],
  gemini: [0.75, 3.75],
  hydrogen: [1.5, 7.5],
  sonnet: [2, 10],
  neon: [3, 15],
  opus: [4, 20],
}
const roles = [
  // Role, calls per 30 days, input tokens, billed output tokens, app output limit
  ['Council', 1440, 850, 850, 1536],
  ['Oracle', 76, 500, 1200, 1536],
  ['Gazette draft', 864, 300, 800, 3072],
  ['Gazette review', 864, 350, 400, 3072],
  ['Lorebook draft', chapterCount, 3000, 2500, 16384],
  ['Lorebook review', chapterCount, 3700, 1000, 16384],
]
const plans = {
  Inkling: ['mini', 'mini', 'mini', 'mini', 'small', 'small'],
  Local: ['flash', 'flash', 'flash', 'haiku', 'glm', 'haiku'],
  Neon: ['flash', 'flash', 'flash', 'haiku', 'neon', 'haiku'],
  Value: ['flash', 'neon', 'flash', 'haiku', 'glm', 'haiku'],
  Voice: ['gemini', 'neon', 'flash', 'haiku', 'glm', 'haiku'],
  Book: ['flash', 'neon', 'flash', 'haiku', 'opus', 'haiku'],
  Both: ['gemini', 'neon', 'flash', 'haiku', 'opus', 'haiku'],
}
function cost(model, [, calls, input, output, limit], full = false) {
  const [read, write] = rates[model]
  return (calls * (read * input + write * (full ? limit : output))) / 1e6
}
const dollars = (value) => value.toFixed(2)
const sum = (values) => values.reduce((a, b) => a + b, 0)

console.log('USD per 30 days, one attempt per publication, equal usage across models')
console.table(
  Object.fromEntries(
    Object.keys(rates).map((model) => {
      const cells = roles.map((role) => cost(model, role))
      const row = roles.map(([name], i) => [name, dollars(cells[i])])
      return [model, { ...Object.fromEntries(row), Total: dollars(sum(cells)) }]
    }),
  ),
)

console.log('Separate scenarios, with reviews on every attempt')
console.table(
  Object.fromEntries(
    Object.entries(plans).map(([name, plan]) => {
      const cells = roles.map((role, i) => cost(plan[i], role))
      const total = sum(cells)
      const chapters = sum(cells.slice(4))
      const full = roles.map((role, i) => cost(plan[i], role, true))
      return [
        name,
        {
          Monthly: dollars(total),
          'Two tries per chapter': dollars(total + chapters),
          'All outputs hit limits': dollars(sum(full)),
          'Per chapter, one try': (chapters / roles[4][1]).toFixed(5),
        },
      ]
    }),
  ),
)

// Separate from equal-token comparisons. Each sample includes a draft and a review.
const otherRoles = 0.46331154
const originalPair = 0.0839863035
console.log('Neon low at measured usage, including other roles and 5.5% credit fees')
for (const [label, count, pair] of [
  ['Original', years / 64, originalPair],
  ['Cadence change alone', chapterCount, originalPair],
  ['One century sample', chapterCount, 0.06897528 + 0.001650825],
]) {
  const price = (tries) => dollars((otherRoles + count * tries * pair) * 1.055)
  console.log(label, count, 'chapters, one try', price(1), 'two tries', price(2))
}

// Fixed packets, with separate reviewer calibration sets. No retries or deployment.
const trial = [
  [24, ['mini', 'flash', 'gemini', 'haiku']],
  [6, ['mini', 'neon', 'hydrogen']],
  [12, ['mini', 'flash', 'haiku']],
  [24, ['mini', 'haiku', 'luna']],
  [6, ['small', 'glm', 'opus', 'neon']],
  [12, ['small', 'haiku', 'luna']],
]
console.log('Trial requests', sum(trial.map(([calls, models]) => calls * models.length)))
for (const full of [false, true]) {
  const prices = trial.flatMap(([calls, models], i) => {
    const [role, , ...tokens] = roles[i]
    return models.map((model) => cost(model, [role, calls, ...tokens], full))
  })
  console.log(full ? 'Trial at output limits' : 'Trial at planning usage', dollars(sum(prices)))
}
