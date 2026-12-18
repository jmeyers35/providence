import { Historian, snapshotSpacing } from './historian.js'
import { Lorebook, nextLoreYear } from './lorebook.js'
import { Diagnostics } from './diagnostics.js'
import { writeEdition } from './newsroom.js'
import { create, batch, cleanDecision, enableCultures } from './public/engine.js'
import { memoryBytes, proposal, tick, replayState } from './public/kernel.js'

const seed = 714
const currentRules = { banks: 1, production: 1, classes: 1, representation: 'property' }

// A new public timeline starts with all current systems active and no simulated years.
export function freshGenesis() {
  const world = enableCultures(create(seed, currentRules))
  return {
    history: JSON.stringify([{ year: 0, events: JSON.stringify(world.events), decisions: '[]' }]),
    snapshots: JSON.stringify([{ year: 0, state: JSON.stringify(world) }]),
  }
}

// Both adapters provide synchronous SQLite rows and atomic transactions.
export class Archive {
  constructor(
    { sql, atomic, genesis, rules = currentRules, editor, log, phaseClock = () => performance.now() },
    interval,
    decide,
    now = Date.now(),
  ) {
    this.sql = sql
    this.atomic = atomic
    this.decide = decide
    this.editor = editor
    this.phaseClock = phaseClock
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
        const world = create(seed, rules)
        this.record(world, [])
        this.append(world, 128, [])
        sql('INSERT INTO head VALUES(1,?,?,?)', world.year, now + interval, JSON.stringify(world))
      }
      if (!current) sql('INSERT INTO budget VALUES(1,-1,-1,0)')
      const initial = JSON.parse((current ?? sql('SELECT state FROM head')[0]).state)
      if (initial.cultures == null) {
        const state = JSON.stringify(enableCultures(initial))
        sql('INSERT OR REPLACE INTO snapshots(year,state) VALUES(?,?)', initial.year, state)
        sql('UPDATE head SET state=? WHERE id=1', state)
      }
      this.epoch = initial.epoch
      this.markets = initial.economy.since
      this.divine = initial.oracle.since
      this.diplomacy = initial.diplomacy
      this.pantheon = initial.pantheon
      this.cultures = initial.cultures
      this.historian = new Historian(sql)
      this.historian.recover(initial)
      this.lorebook = new Lorebook(sql)
      if (this.divine !== 0) this.lorebook.open(initial.year)
      this.diagnostics = new Diagnostics(log)
    })
  }

  record(world, decisions) {
    const { year, events } = world
    this.write(
      year,
      events.filter((e) => e.year === year),
      decisions,
      year % snapshotSpacing === 0 ? world : null,
    )
  }

  append(world, count, decisions) {
    for (const { year, events, snapshot } of batch(world, count, decisions, snapshotSpacing))
      this.write(year, events, decisions, snapshot)
  }

  write(year, events, decisions, snapshot) {
    this.sql('INSERT INTO history VALUES(?,?,?)', year, JSON.stringify(events), JSON.stringify(decisions))
    if (snapshot) this.sql('INSERT INTO snapshots VALUES(?,?)', year, JSON.stringify(snapshot))
  }

  tape(start, until) {
    return this.sql(
      'SELECT decisions FROM history WHERE year>? AND year<=? ORDER BY year',
      start,
      until,
    ).map((row) => JSON.parse(row.decisions))
  }

  replay(year) {
    const snapshot = this.sql(
      "SELECT year,state,state->>'year' AS savedYear FROM snapshots WHERE year<=? ORDER BY year DESC LIMIT 1",
      year,
    )[0]
    if (!snapshot || snapshot.savedYear !== snapshot.year) throw new Error('Incomplete archive')
    if (snapshot.year === year) return snapshot.state
    const tape = this.tape(snapshot.year, year)
    if (snapshot.year + tape.length !== year) throw new Error('Incomplete archive')
    return replayState(snapshot.state, tape)
  }

  due() {
    return this.sql('SELECT due FROM head')[0].due
  }

  claimDecision(year, now) {
    const day = Math.floor(now / 86400000)
    return (
      this.sql(
        `UPDATE budget SET year=?, used=CASE WHEN day<? THEN 1 ELSE used+1 END, day=max(day,?)
       WHERE id=1 AND year<? RETURNING year`,
        year,
        day,
        day,
        year,
      ).length > 0
    )
  }

  async advance(now = Date.now(), limit = 128) {
    const [row] = this.sql('SELECT * FROM head')
    if (row.due > now) return row.due
    const count = Math.min(limit, 1 + Math.floor((now - row.due) / this.interval))
    const year = row.year + count
    const diagnostics = this.diagnostics
    let awaitedDecision = false
    const decisions = []
    // Only the current year may call the model. Never send a backlog after downtime.
    if (this.decide && count === 1) {
      const choice = proposal(row.state)
      if (choice && this.claimDecision(row.year + 1, now)) {
        try {
          awaitedDecision = true
          const decide = diagnostics.model(this.decide, year)
          const decision = cleanDecision(choice, await decide(choice))
          if (decision) decisions.push(decision)
        } catch {
          console.warn('Oracle unavailable. Using local policy.')
        }
      }
    }
    let candidates, sample
    const clock = this.phaseClock
    const due = this.atomic(() => {
      const [latest] = this.sql(
        awaitedDecision ? 'SELECT year, due, state FROM head' : 'SELECT year, due FROM head',
      )
      if (
        latest.year !== row.year ||
        latest.due !== row.due ||
        (awaitedDecision && latest.state !== row.state)
      )
        return latest.due
      const started = clock?.()
      const { rows, state } = tick(row.state, count, decisions, snapshotSpacing)
      const simulated = clock?.()
      if (rows.at(-1)?.year !== row.year + count) throw new Error('Inconsistent archived head')
      for (const { year, events, snapshot } of rows) this.write(year, events, decisions, snapshot)
      const written = clock?.()
      candidates = this.historian.index(
        JSON.parse(state),
        JSON.parse(row.state),
        this.editor && count === 1,
      )
      const indexed = clock?.()
      const due = row.due + count * this.interval
      this.sql('UPDATE head SET year=?,due=?,state=?', row.year + count, due, state)
      sample = {
        at: now,
        years: count,
        lagMs: now - row.due,
        engineMs: clock ? simulated - started : null,
        writeMs: clock ? written - simulated + (clock() - indexed) : null,
        indexMs: clock ? indexed - written : null,
        events: rows.reduce((sum, r) => sum + r.events.length, 0),
        snapshots: rows.filter((r) => r.snapshot).length,
        stateBytes: new TextEncoder().encode(state).length,
        wasmBytes: memoryBytes(),
      }
      return due
    })
    if (!sample) {
      diagnostics.record(year, 'clock', 'superseded')
      return due
    }
    diagnostics.record(year, 'clock', count > 1 ? 'catchup' : 'advanced', {
      ...sample,
      oracleEnabled: !!this.decide,
      historianEnabled: !!this.editor,
    })
    if (awaitedDecision) diagnostics.record(year, 'decision', decisions.length ? 'accepted' : 'fallback')
    if (!this.editor) return due
    const editor = diagnostics.model(this.editor, year)
    if (candidates) {
      let plan
      try {
        plan = await writeEdition(year, candidates, editor)
      } catch {
        console.warn('Historian unavailable. Publishing digest.')
      }
      this.historian.publish(year, candidates, plan)
      diagnostics.record(year, 'gazette', plan?.editor ?? 'digest')
    }
    if (nextLoreYear(row.year) <= year) {
      try {
        if (count === 1 && !awaitedDecision && !candidates) {
          const result = await this.lorebook.extend(year, editor)
          if (result) diagnostics.record(year, 'lore', result.outcome, { until: result.until })
        } else {
          const lastSlot = nextLoreYear(year) - 6
          const skipped = this.lorebook.assignment(lastSlot)
          if (skipped)
            diagnostics.record(lastSlot, 'lore', count > 1 ? 'catchup' : 'busy', { until: skipped.until })
        }
      } catch {
        diagnostics.record(year, 'lore', 'error')
      }
    }
    return due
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
      const version = [
        this.epoch,
        this.markets,
        this.divine,
        this.diplomacy,
        this.pantheon,
        this.cultures,
      ].findLastIndex((since) => year >= since)
      const etag = `"${seed}-${year}${version < 0 ? '' : '-v' + (version + 2)}"`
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
      return Response.json({
        initial: JSON.parse(this.replay(start)),
        epoch: this.epoch,
        markets: this.markets,
        divine: this.divine,
        diplomacy: this.diplomacy,
        pantheon: this.pantheon,
        cultures: this.cultures,
        tape: this.tape(start, until),
      })
    }
    if (pathname === '/api/lorebook') return this.lorebook.read(searchParams, this.editor && head.year)
    if (pathname === '/api/gazette') return this.historian.read(searchParams, head.year)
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
