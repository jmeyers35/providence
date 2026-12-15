import { Historian, snapshotSpacing } from './historian.js'
import { Lorebook } from './lorebook.js'
import { database } from './database.js'

export function mirror() {
  let previous
  const db = database(':memory:')
  db.sql('CREATE TABLE history(year INTEGER PRIMARY KEY,events TEXT)')
  db.sql('CREATE TABLE snapshots(year INTEGER PRIMARY KEY,state TEXT)')
  const historian = new Historian(db.sql)
  const lorebook = new Lorebook(db.sql)
  let pending = Promise.resolve()
  async function sync(origin, until) {
    const get = async (path) => {
      const r = await fetch(origin + '/api/' + path, { signal: AbortSignal.timeout(15000) })
      if (!r.ok) throw Error('Cannot mirror ' + path)
      return r.json()
    }
    let since = previous?.year ?? -1
    if (previous && until != null && Number(until) <= since) return
    const head = await get('world')
    if (head.year === since) return
    const snapshots = [],
      history = []
    while (since < head.year) {
      const end = Math.min(since + 500, head.year)
      const events = await get('events?since=' + since + '&until=' + end)
      for (let year = since + 1; year <= end; year++) {
        if (year % snapshotSpacing === 0) snapshots.push(await get('world?year=' + year))
        history.push([year, JSON.stringify(events.filter((e) => e.year === year))])
      }
      since = end
    }
    db.atomic(() => {
      for (const [year, events] of history) db.sql('INSERT INTO history VALUES(?,?)', year, events)
      for (const w of snapshots) db.sql('INSERT INTO snapshots VALUES(?,?)', w.year, JSON.stringify(w))
      historian.index(head, previous)
      lorebook.open(head.year)
    })
    previous = head
  }
  return async (request) => {
    const result = await fetch(request)
    const url = new URL(request.url)
    if (
      result.status !== 404 ||
      !['/api/gazette', '/api/lorebook'].includes(url.pathname) ||
      request.method !== 'GET'
    )
      return result
    pending = pending.catch(() => {}).then(() => sync(url.origin, url.searchParams.get('until')))
    await pending
    if (url.pathname === '/api/lorebook') return lorebook.read(url.searchParams)
    return historian.read(url.searchParams, previous.year)
  }
}
