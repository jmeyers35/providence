import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { recordedOpening } from './historian.js'
import { database } from '../database.js'
import { Archive } from '../archive.js'
import { inkling } from '../inference.js'
import { period } from '../public/chronicle.js'
import { writeEdition, writingPrompt, reviewPrompt } from '../newsroom.js'

const years = process.argv
  .slice(2)
  .filter((v) => /^\d+$/.test(v))
  .map(Number)
if (!years.length || years.length > 6 || years.some((y) => y < period || y > 228 || y % period))
  throw Error('Choose 1 to 6 publication years from 10 through 220')
const includeBriefs = process.argv.includes('--full')
const paid = process.argv.includes('--paid')
const db = database(':memory:')
const archive = new Archive({ ...db, genesis: recordedOpening() }, 300000, null)
mkdirSync('artifacts', { recursive: true })
for (const year of years) {
  const candidates = archive.historian.candidates(year)
  if (!candidates.length) {
    console.log(year, 'No eligible stories')
    continue
  }
  const usage = [],
    responses = []
  const run =
    paid &&
    inkling(
      {
        PROV_LLM: 'inkling',
        PROV_TINKER_KEY:
          process.env.PROV_TINKER_KEY ||
          readFileSync(process.env.PROV_TINKER_FILE || 'data/tinker.key', 'utf8').trim(),
      },
      async (url, options) => {
        const response = await fetch(url, options)
        console.log(year, 'HTTP', response.status)
        return response
      },
      (input, output) => usage.push({ input, output }),
    )
  const plan = await writeEdition(
    year,
    candidates,
    async (packet) => {
      if (!paid) {
        console.log(writingPrompt, JSON.stringify(packet))
        return null
      }
      let reply
      try {
        reply = await run(packet)
      } catch {
        console.warn('Inkling unavailable or invalid JSON')
        reply = null
      }
      responses.push({ packet, reply })
      return reply
    },
    { includeBriefs },
  )
  if (paid) {
    writeFileSync(
      'artifacts/gazette-' + year + '.json',
      JSON.stringify({ writingPrompt, reviewPrompt, usage, responses, plan }, null, 2),
    )
    console.log(year, usage, JSON.stringify(plan))
  }
}
db.close()
