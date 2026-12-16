export class Diagnostics {
  constructor(sql, log) {
    this.sql = sql
    this.log = log
    sql(`CREATE TABLE IF NOT EXISTS metrics (
      job TEXT, outcome TEXT, count INTEGER, elapsedMs INTEGER, input INTEGER, output INTEGER,
      reported INTEGER, firstYear INTEGER, lastYear INTEGER, PRIMARY KEY(job,outcome)
    )`)
    sql('CREATE TABLE IF NOT EXISTS activity (id INTEGER PRIMARY KEY, event TEXT NOT NULL)')
  }

  record(year, job, outcome, details = {}) {
    const { elapsedMs = 0, input, output } = details
    const event = { at: Date.now(), year, job, outcome, ...details }
    try {
      this.log?.(event)
      this.sql(
        `INSERT INTO metrics VALUES (?,?,1,?,?,?,?,?,?)
         ON CONFLICT(job,outcome) DO UPDATE SET count=count+1,
           elapsedMs=elapsedMs+excluded.elapsedMs, input=input+excluded.input,
           output=output+excluded.output, reported=reported+excluded.reported,
           lastYear=excluded.lastYear`,
        job,
        outcome,
        elapsedMs,
        input ?? 0,
        output ?? 0,
        input == null ? 0 : 1,
        year,
        year,
      )
      this.sql('INSERT INTO activity(event) VALUES (?)', JSON.stringify(event))
      this.sql('DELETE FROM activity WHERE id <= (SELECT max(id) FROM activity) - 64')
    } catch {
      console.warn('Providence diagnostics unavailable')
    }
  }

  model(fn, year) {
    const call = async (packet) => {
      const { lore, edition, review, oracle } = packet
      const job = lore ? 'lore' : edition ? 'gazette' : oracle ? 'birth' : 'council'
      const stage = lore || edition ? (review ? '.review' : '.draft') : ''
      const stats = {}
      const start = Date.now()
      if (lore) this.record(year, job + stage, 'started', { until: lore.until })
      let outcome = 'error'
      try {
        const result = await fn(packet, stats)
        outcome = result == null ? 'empty' : 'returned'
        return result
      } catch (error) {
        if (error?.name === 'TimeoutError' || error?.name === 'AbortError') outcome = 'timeout'
        else if (error instanceof SyntaxError) outcome = 'invalid_json'
        throw error
      } finally {
        this.record(year, job + stage, stats.failure ?? outcome, {
          elapsedMs: Date.now() - start,
          until: lore?.until,
          model: stats.model,
          status: stats.status,
          input: stats.input,
          output: stats.output,
        })
      }
    }
    return Object.assign(call, { articleAuthor: fn.articleAuthor, chapterAuthor: fn.chapterAuthor })
  }

  read() {
    return {
      totals: this.sql('SELECT * FROM metrics ORDER BY job,outcome'),
      recent: this.sql('SELECT event FROM activity ORDER BY id DESC LIMIT 64').map((r) =>
        JSON.parse(r.event),
      ),
    }
  }
}
