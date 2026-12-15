import { DatabaseSync } from 'node:sqlite'

export function database(filename) {
  const db = new DatabaseSync(filename)
  db.exec('PRAGMA busy_timeout=5000')
  db.exec('PRAGMA journal_mode=WAL')
  return {
    sql: (statement, ...params) => db.prepare(statement).all(...params),
    atomic(fn) {
      db.exec('BEGIN IMMEDIATE')
      try {
        const result = fn()
        db.exec('COMMIT')
        return result
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    },
    close: () => db.close(),
  }
}
