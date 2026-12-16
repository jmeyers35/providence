import { run, simulate } from './kernel.js'

export function sync(target, source) {
  if (
    source === null ||
    typeof source !== 'object' ||
    target === null ||
    typeof target !== 'object' ||
    Array.isArray(target) !== Array.isArray(source)
  )
    return source
  if (Array.isArray(source)) {
    target.length = source.length
    for (let i = 0; i < source.length; i++) target[i] = sync(target[i], source[i])
  } else {
    if (target.id !== source.id || target.uid !== source.uid) return source
    const keys = Object.keys(source)
    if (Object.keys(target).some((key, i) => key !== keys[i])) return source
    for (const key of keys) {
      if (Object.hasOwn(target, key)) target[key] = sync(target[key], source[key])
      else
        Object.defineProperty(target, key, {
          value: source[key],
          writable: true,
          enumerable: true,
          configurable: true,
        })
    }
  }
  return target
}

export const generate = (seed) => run({ op: 'generate', seed })
export const create = (seed, options) => run({ op: 'create', seed, options })
export const upgrade = (w) => sync(w, simulate({ op: 'upgrade', w }))
export const industrialize = (w) => sync(w, simulate({ op: 'industrialize', w }))
export const awaken = (w) => sync(w, simulate({ op: 'awaken', w }))
export const enableDiplomacy = (w) => sync(w, simulate({ op: 'diplomacy', w }))
export const enablePantheon = (w) => sync(w, simulate({ op: 'pantheon', w }))
export const enableCultures = (w) => sync(w, simulate({ op: 'cultures', w }))
export const recovery = (w, g) => simulate({ op: 'recovery', w, god: g.id })
export const validDecision = (choice, decision) => run({ op: 'valid', choice, decision })
export const cleanDecision = (choice, decision) => run({ op: 'cleanDecision', choice, decision })
export const cleanBirth = (decision) => run({ op: 'cleanBirth', decision })
export function choices(w) {
  const choice = simulate({ op: 'choice', w })
  return choice ? [choice] : []
}
export const step = (w, decisions = []) => sync(w, simulate({ op: 'step', w, decisions }))
export function advance(w, count) {
  return Object.assign(w, simulate({ op: 'advance', w, count }))
}
export function replay(w, tape, { epoch, markets, divine, diplomacy, pantheon, cultures } = {}) {
  return Object.assign(
    w,
    simulate({ op: 'replay', w, tape, epoch, markets, divine, diplomacy, pantheon, cultures }),
  )
}
export function batch(w, count, decisions = [], spacing = 32) {
  const { world, rows } = simulate({ op: 'batch', w, count, decisions, spacing })
  Object.assign(w, world)
  return rows
}
export function survey(w, count) {
  const { world, rows } = simulate({ op: 'survey', w, count })
  Object.assign(w, world)
  return rows
}
export function readLedger(packet, withoutCreditYear = null) {
  return simulate({ ...packet, op: 'ledger', withoutCreditYear })
}
