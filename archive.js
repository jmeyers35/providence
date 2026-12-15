import { cleanBirth } from './public/oracle.js'
import { create, choices, step, validDecision, awaken } from './public/engine.js'

const snapshotSpacing = 32
const callsPerDay = 48
const seed = 714

// Both adapters provide synchronous SQLite rows and atomic transactions.
export class Archive {
  constructor({ sql, atomic, genesis }, interval, decide, now = Date.now()) {
    this.sql = sql
    this.atomic = atomic
    this.decide = decide
    if (!Number.isSafeInteger(interval) || interval < 100) throw new Error('Invalid YEAR_MS')
    this.interval = interval
    atomic(() => {
      sql(
        'CREATE TABLE IF NOT EXISTS head (id INTEGER PRIMARY KEY, year INTEGER, due INTEGER, state TEXT)',
      )
      sql('CREATE TABLE IF NOT EXISTS history (year INTEGER PRIMARY KEY, events TEXT, decisions TEXT)')
      sql('CREATE TABLE IF NOT EXISTS snapshots (year INTEGER PRIMARY KEY, state TEXT)')
      sql(
        'CREATE TABLE IF NOT EXISTS budget (id INTEGER PRIMARY KEY, year INTEGER, day INTEGER, used INTEGER)',
      )
      const current = sql('SELECT state FROM head')[0]
      if (!current && genesis) {
        sql(
          `INSERT INTO history SELECT value->>'year', value->>'events', value->>'decisions'
             FROM json_each(?)`,
          genesis.history,
        )
        sql(
          `INSERT INTO snapshots SELECT value->>'year', value->>'state'
             FROM json_each(?)`,
          genesis.snapshots,
        )
        sql(
          'INSERT INTO head SELECT 1,year,?,state FROM snapshots ORDER BY year DESC LIMIT 1',
          now + interval,
        )
      } else if (!current) {
        const world = create(seed)
        this.record(world, [])
        while (world.year < 128) {
          step(world, [])
          this.record(world, [])
        }
        sql('INSERT INTO head VALUES(1,?,?,?)', world.year, now + interval, JSON.stringify(world))
      }
      if (!current) sql('INSERT INTO budget VALUES(1,-1,-1,0)')
      const initial = JSON.parse((current ?? sql('SELECT state FROM head')[0]).state)
      if (!initial.oracle) {
        const state = JSON.stringify(awaken(initial))
        sql('INSERT OR REPLACE INTO snapshots(year,state) VALUES(?,?)', initial.year, state)
        sql('UPDATE head SET state=? WHERE id=1', state)
      }
      this.epoch = initial.epoch
      this.markets = initial.economy.since
      this.divine = initial.oracle.since
    })
  }

  record(world, decisions) {
    const { year, events } = world
    this.sql(
      'INSERT INTO history VALUES(?,?,?)',
      year,
      JSON.stringify(events.filter((e) => e.year === year)),
      JSON.stringify(decisions),
    )
    if (year % snapshotSpacing === 0) {
      this.sql('INSERT INTO snapshots VALUES(?,?)', year, JSON.stringify(world))
    }
  }

  replay(year) {
    const snapshot = this.sql(
      'SELECT year,state FROM snapshots WHERE year<=? ORDER BY year DESC LIMIT 1',
      year,
    )[0]
    const start = snapshot.year
    const world = JSON.parse(snapshot.state)
    for (const row of this.sql(
      'SELECT decisions FROM history WHERE year>? AND year<=? ORDER BY year',
      start,
      year,
    )) {
      step(world, JSON.parse(row.decisions))
    }
    if (world.year !== year) throw new Error('Incomplete archive')
    return JSON.stringify(world)
  }

  due() {
    return this.sql('SELECT due FROM head')[0].due
  }

  reserve(year, now) {
    const day = Math.floor(now / 86400000)
    return this.atomic(() => {
      const budget = this.sql('SELECT * FROM budget')[0]
      const used = day > budget.day ? 0 : budget.used
      if (year <= budget.year || used >= callsPerDay) return false
      this.sql('UPDATE budget SET year=?,day=?,used=?', year, Math.max(day, budget.day), used + 1)
      return true
    })
  }

  async advance(now = Date.now(), batch = 128) {
    const [row] = this.sql('SELECT * FROM head')
    if (row.due > now) return row.due
    const count = Math.min(batch, 1 + Math.floor((now - row.due) / this.interval))
    const world = JSON.parse(row.state)
    let decisions = []
    // Only the current year may call the model. Never send a backlog after downtime.
    if (this.decide && count === 1) {
      const [choice] = choices(world)
      if (choice && this.reserve(world.year + 1, now)) {
        try {
          const proposal = await this.decide(choice)
          if (choice.oracle && validDecision(choice, proposal)) decisions.push(cleanBirth(proposal))
          else if (validDecision(choice, proposal) && !/[\p{Cc}\p{Cf}]/u.test(proposal.speech)) {
            const { god, kind, target, speech } = proposal
            decisions.push({ god, kind, target, speech: speech.trim() })
          }
        } catch {
          console.warn('Oracle unavailable. Using local policy.')
        }
      }
    }
    return this.atomic(() => {
      const [latest] = this.sql('SELECT year, due FROM head')
      if (latest.year !== world.year) return latest.due
      for (let i = 0; i < count; i++) {
        step(world, decisions)
        this.record(world, decisions)
      }
      const due = row.due + count * this.interval
      this.sql('UPDATE head SET year=?,due=?,state=?', world.year, due, JSON.stringify(world))
      return due
    })
  }

  read(request) {
    const { pathname, searchParams } = new URL(request.url)
    if (request.method !== 'GET') return new Response(null, { status: 405, headers: { Allow: 'GET' } })
    const [head] = this.sql('SELECT year FROM head')
    const number = (key, fallback) => {
      const raw = searchParams.get(key)
      return raw == null ? fallback : /^-?\d+$/.test(raw) ? Number(raw) : NaN
    }
    const bad = () => Response.json({ error: 'Invalid year or range' }, { status: 400 })
    if (pathname === '/api/world') {
      const year = number('year', head.year)
      if (!(year >= 0 && year <= head.year)) return bad()
      const etag =
        '"' +
        seed +
        '-' +
        year +
        (year >= this.divine ? '-v4' : year >= this.markets ? '-v3' : year >= this.epoch ? '-v2' : '') +
        '"'
      const headers = { 'content-type': 'application/json', etag, 'cache-control': 'no-cache' }
      if (request.headers.get('if-none-match') === etag)
        return new Response(null, { status: 304, headers })
      const state = year === head.year ? this.sql('SELECT state FROM head')[0].state : this.replay(year)
      return new Response(state, { headers })
    }
    if (pathname === '/api/ledger') {
      const until = number('until', head.year)
      const start = number('start', Math.max(0, until - 160))
      if (!(start >= 0 && start <= until && until <= head.year && until - start <= 160)) return bad()
      const rows = this.sql(
        'SELECT decisions FROM history WHERE year>? AND year<=? ORDER BY year',
        start,
        until,
      )
      return Response.json({
        initial: JSON.parse(this.replay(start)),
        epoch: this.epoch,
        markets: this.markets,
        divine: this.divine,
        tape: rows.map((r) => JSON.parse(r.decisions)),
      })
    }
    if (pathname === '/api/events') {
      const until = number('until', head.year)
      const since = number('since', Math.max(-1, until - 500))
      if (!(until >= 0 && until <= head.year && since >= -1 && until >= since && until - since <= 500))
        return bad()
      const rows = this.sql(
        'SELECT events FROM history WHERE year>? AND year<=? ORDER BY year',
        since,
        until,
      )
      return Response.json(rows.flatMap((row) => JSON.parse(row.events)))
    }
    return new Response(null, { status: 404 })
  }
}
