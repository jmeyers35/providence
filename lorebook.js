import { coverage } from './historian.js'
import { opening } from './opening-lore.js'
import { attemptChapter } from './lore-writer.js'

export const chapterYears = 100
export const nextLoreYear = (year) => year + 6 - ((year + 5) % 6)

function citations(sql, chapter) {
  const ids = new Set(chapter.paragraphs.flatMap((p) => p.events))
  return sql(
    `SELECT c.id,c.year,h.events -> c.pos AS event
     FROM chapters c JOIN history h ON h.year=c.year
     WHERE c.id IN (SELECT value FROM json_each(?)) AND c.year<=? ORDER BY c.id`,
    JSON.stringify([...ids]),
    chapter.until,
  ).map(({ id, year, event }) => {
    const { title, text } = JSON.parse(event)
    return { id, year, title, text }
  })
}

function fingerprint(records) {
  let hash = 2166136261
  for (const byte of new TextEncoder().encode(JSON.stringify(records)))
    hash = Math.imul(hash ^ byte, 16777619)
  return (hash >>> 0).toString(16)
}

export class Lorebook {
  constructor(sql) {
    this.sql = sql
    sql('CREATE TABLE IF NOT EXISTS lore (until INTEGER PRIMARY KEY, chapter TEXT NOT NULL)')
    sql(`CREATE TABLE IF NOT EXISTS lore_attempt (
      id INTEGER PRIMARY KEY, since INTEGER, until INTEGER, year INTEGER, reason TEXT, revision TEXT
    )`)
    sql(
      "CREATE VIEW IF NOT EXISTS published_lore_v3 AS SELECT * FROM lore WHERE chapter->>'author' IN ('Inkling','GLM 5.3','Gemini 4 Neon')",
    )
  }

  publish(chapter) {
    this.sql(
      `INSERT INTO lore VALUES(?,?) ON CONFLICT(until) DO UPDATE SET chapter=excluded.chapter
       WHERE lore.chapter->>'author'='Codex'`,
      chapter.until,
      JSON.stringify(chapter),
    )
  }

  open(year) {
    for (const { checksum, ...chapter } of opening) {
      if (chapter.until > year) break
      if (
        this.sql(
          "SELECT 1 FROM published_lore_v3 WHERE until>=? AND chapter->>'since'<=? LIMIT 1",
          chapter.since,
          chapter.until,
        ).length
      )
        continue
      if (fingerprint(citations(this.sql, chapter)) !== checksum) break
      this.publish(chapter)
    }
  }

  assignment(year) {
    // Follow actual chapter boundaries. A hole before a published chapter may be shorter.
    const [{ start, next }] = this.sql(
      `WITH bounds AS (
         SELECT 0 AS until, 0 AS since
         UNION ALL SELECT until, chapter->>'since' FROM published_lore_v3
       ), gaps AS (
         SELECT until AS start, lead(since) OVER (ORDER BY until) AS next FROM bounds
       )
       SELECT start, next FROM gaps WHERE next IS NULL OR next > start + 1 ORDER BY start LIMIT 1`,
    )
    const until = Math.min(start + chapterYears, next == null ? Infinity : next - 1)
    if (until <= year) return { since: start + 1, until }
  }

  async extend(year, editor) {
    const assignment = this.assignment(year)
    if (!assignment) return
    const { since, until } = assignment
    const start = since - 1
    const [previous] = this.sql('SELECT chapter FROM published_lore_v3 WHERE until=?', start)
    const [last] = this.sql('SELECT revision FROM lore_attempt WHERE since=? AND until=?', since, until)
    const { chapter, reason, revision } = await attemptChapter(
      {
        ...assignment,
        revision: last?.revision && JSON.parse(last.revision),
        records: coverage(this.sql, start, until),
        previous: previous && JSON.parse(previous.chapter),
      },
      editor,
    ).catch(() => ({ reason: 'unavailable' }))
    if (chapter) {
      this.publish(chapter)
      this.sql('DELETE FROM lore_attempt')
      return { until, outcome: 'published' }
    }
    this.sql(
      'INSERT OR REPLACE INTO lore_attempt VALUES (1,?,?,?,?,?)',
      since,
      until,
      year,
      reason,
      revision ? JSON.stringify(revision) : (last?.revision ?? null),
    )
    return { until, outcome: reason }
  }

  pending(year) {
    const pending = this.assignment(year)
    if (!pending) return
    const [attempt] = this.sql(
      'SELECT year, reason FROM lore_attempt WHERE since=? AND until=?',
      pending.since,
      pending.until,
    )
    if (attempt) pending.lastAttempt = attempt
    return pending
  }

  read(params, year) {
    const value = params.get('chapter')
    if (value !== null && (!/^\d+$/.test(value) || !Number.isSafeInteger(+value) || +value < 1))
      return Response.json({ error: 'Invalid chapter' }, { status: 400 })
    const [row] =
      value === null
        ? this.sql('SELECT chapter FROM published_lore_v3 ORDER BY until LIMIT 1')
        : this.sql('SELECT chapter FROM published_lore_v3 WHERE until=?', Number(value))
    if (!row && value !== null) return Response.json({ error: 'Chapter unavailable' }, { status: 404 })
    const pending = year == null ? undefined : this.pending(year)
    if (!row) return Response.json({ contents: [], chapter: null, sources: [], pending })
    const chapter = JSON.parse(row.chapter)
    const contents = this.sql(
      "SELECT chapter->>'since' AS since,until,chapter->>'title' AS title FROM published_lore_v3 ORDER BY until",
    )
    const sources = citations(this.sql, chapter).map(({ id, year, title }) => ({ id, year, title }))
    return Response.json({ contents, chapter, sources, pending })
  }
}
