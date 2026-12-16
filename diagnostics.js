export class Diagnostics {
  constructor(log) {
    this.log = log
  }

  record(year, job, outcome, details = {}) {
    try {
      this.log?.({ year, job, outcome, ...details })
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
}
