import { coverage } from './historian.js'
import { opening } from './opening-lore.js'
import { writeChapter } from './lore-writer.js'

export const chapterYears = 100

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

  async extend(year, editor) {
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
    if (until > year) return
    const [previous] = this.sql('SELECT chapter FROM published_lore_v3 WHERE until=?', start)
    const chapter = await writeChapter(
      {
        since: start + 1,
        until,
        records: coverage(this.sql, start, until),
        previous: previous && JSON.parse(previous.chapter),
      },
      editor,
    )
    if (chapter) this.publish(chapter)
    else console.warn('Lorebook chapter did not pass review', until)
  }

  read(params) {
    const value = params.get('chapter')
    if (value !== null && (!/^\d+$/.test(value) || !Number.isSafeInteger(+value) || +value < 1))
      return Response.json({ error: 'Invalid chapter' }, { status: 400 })
    const [row] =
      value === null
        ? this.sql('SELECT chapter FROM published_lore_v3 ORDER BY until LIMIT 1')
        : this.sql('SELECT chapter FROM published_lore_v3 WHERE until=?', Number(value))
    if (!row && value !== null) return Response.json({ error: 'Chapter unavailable' }, { status: 404 })
    if (!row) return Response.json({ contents: [], chapter: null, sources: [] })
    const chapter = JSON.parse(row.chapter)
    const contents = this.sql(
      "SELECT chapter->>'since' AS since,until,chapter->>'title' AS title FROM published_lore_v3 ORDER BY until",
    )
    const sources = citations(this.sql, chapter).map(({ id, year, title }) => ({ id, year, title }))
    return Response.json({ contents, chapter, sources })
  }
}
