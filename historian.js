import { digest } from './newsroom.js'
import { chapters, headlines, period } from './public/chronicle.js'

export const snapshotSpacing = 32

function readRows(sql, condition, ...args) {
  const rows = sql(
    `SELECT c.story,c.tags,c.speaker,h.events -> c.pos AS event
    FROM chapters c JOIN history h ON h.year=c.year WHERE ${condition}`,
    ...args,
  )
  return rows.map((r) => ({
    ...JSON.parse(r.event),
    story: r.story,
    tags: JSON.parse(r.tags),
    speaker: r.speaker,
  }))
}

export function coverage(sql, since, until) {
  return readRows(sql, 'c.year>? AND c.year<=? ORDER BY c.year,c.id', since, until)
}

function thread(sql, event, until, before) {
  return readRows(
    sql,
    `c.story=(SELECT story FROM chapters WHERE id=? AND year<=?)
    AND c.year<=? AND c.id<? ORDER BY c.id DESC LIMIT 80`,
    event,
    until,
    until,
    before,
  ).reverse()
}

export class Historian {
  constructor(sql) {
    this.sql = sql
    sql(
      'CREATE TABLE IF NOT EXISTS chapters(id INTEGER PRIMARY KEY,year INTEGER,pos INTEGER,story INTEGER,tags TEXT,speaker TEXT)',
    )
    sql('CREATE INDEX IF NOT EXISTS byStory ON chapters(story,id)')
    sql('CREATE INDEX IF NOT EXISTS byYear ON chapters(year,id)')
    sql('CREATE TABLE IF NOT EXISTS editions(year INTEGER PRIMARY KEY, plan TEXT)')
    sql('CREATE TABLE IF NOT EXISTS press(id INTEGER PRIMARY KEY,through INTEGER)')
    sql('INSERT OR IGNORE INTO press VALUES(1,-1)')
  }

  read(searchParams, latest) {
    const number = (key, fallback) => {
      const raw = searchParams.get(key)
      return raw == null ? fallback : /^\d+$/.test(raw) ? Number(raw) : NaN
    }
    const bad = () => Response.json({ error: 'Invalid date or event' }, { status: 400 })
    if (searchParams.has('edition')) {
      const requested = searchParams.get('edition') === 'latest' ? latest : number('edition', 0)
      if (!(requested > 0 && requested <= latest)) return bad()
      const [issue] = this.sql(
        'SELECT year,plan FROM editions WHERE year<=? ORDER BY year DESC LIMIT 1',
        requested,
      )
      if (!issue) return bad()
      const until = issue.year
      const plan = JSON.parse(issue.plan)
      const since = plan.since ?? until - 32
      const years = this.sql(
        'SELECT year FROM editions WHERE year<=? ORDER BY year DESC LIMIT 24',
        until,
      ).map((row) => row.year)
      const [next] = this.sql('SELECT year FROM editions WHERE year>? ORDER BY year LIMIT 1', until)
      return Response.json({
        since,
        until,
        editions: [{ year: until, ...plan }],
        years,
        next: next?.year,
        records: coverage(this.sql, since, until),
      })
    }
    const until = number('until', latest)
    const since = number('since', Math.max(0, until - 96))
    if (!(since >= 0 && since <= until && until <= latest && until - since <= 500)) return bad()
    if (searchParams.has('event')) {
      const id = number('event', 0),
        before = number('before', Number.MAX_SAFE_INTEGER)
      if (!(id > 0 && before > 0 && Number.isSafeInteger(id) && Number.isSafeInteger(before)))
        return bad()
      return Response.json(thread(this.sql, id, until, before))
    }
    const editions = this.sql(
      'SELECT year,plan FROM editions WHERE year>? AND year<=? ORDER BY year DESC',
      since,
      until,
    ).map((r) => ({ year: r.year, ...JSON.parse(r.plan) }))
    return Response.json({ since, until, editions, records: coverage(this.sql, since, until) })
  }

  candidates(year) {
    return headlines(coverage(this.sql, year - period, year)).slice(0, 4)
  }

  publish(year, candidates, plan = digest(candidates)) {
    this.sql(
      'INSERT OR IGNORE INTO editions VALUES(?,?)',
      year,
      JSON.stringify({ since: year - period, ...plan }),
    )
  }

  index(head, previous, edit) {
    const sql = this.sql
    let since = sql('SELECT through FROM press')[0].through
    if (since === head.year) return
    const snapshot = (year) => JSON.parse(sql('SELECT state FROM snapshots WHERE year=?', year)[0].state)
    while (since < head.year) {
      const block = Math.floor(Math.max(since, 0) / snapshotSpacing) * snapshotSpacing
      const until = Math.min(block + snapshotSpacing, head.year)
      const first = previous?.year === since ? previous : snapshot(block)
      const last = until === head.year ? head : snapshot(until)
      const rows = sql('SELECT events FROM history WHERE year>? AND year<=? ORDER BY year', since, until)
      const events = rows.flatMap((r) => JSON.parse(r.events))
      const indexed = chapters(
        events,
        first,
        last,
        (id) => sql('SELECT story FROM chapters WHERE id=?', id)[0]?.story,
      )
      let pos = 0,
        year
      for (const e of indexed) {
        if (year !== e.year) {
          year = e.year
          pos = 0
        }
        sql(
          'INSERT INTO chapters VALUES(?,?,?,?,?,?)',
          e.id,
          e.year,
          pos++,
          e.story,
          JSON.stringify(e.tags),
          e.speaker ?? null,
        )
      }
      for (
        let end = Math.max(period, (Math.floor(since / period) + 1) * period);
        end <= until;
        end += period
      ) {
        const candidates = this.candidates(end)
        if (edit && end === head.year && candidates.length) {
          sql('UPDATE press SET through=?', end)
          return candidates
        }
        this.publish(end, candidates)
      }
      since = until
    }
    sql('UPDATE press SET through=?', since)
  }

  recover(head) {
    const indexed = this.sql('SELECT through FROM press')[0].through
    if (indexed >= period && !this.sql('SELECT year FROM editions WHERE year=?', period).length)
      for (let y = period; y <= indexed; y += period) this.publish(y, this.candidates(y))
    this.index(head)
    const year = head.year - (head.year % period)
    if (year && !this.sql('SELECT year FROM editions WHERE year=?', year).length)
      this.publish(year, this.candidates(year))
  }
}
