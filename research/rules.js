import { run } from '../public/kernel.js'
import { sync } from '../public/engine.js'

function apply(rule, w, args = {}) {
  const [state, result] = run({ op: 'rules', rule, w, ...args })
  sync(w, state)
  return result
}

export const record = (w, t, kind, title, text, cause, extra) =>
  apply('record', w, { site: t.id, kind, title, text, cause, extra })
export const politics = (w) => apply('politics', w)
export const courtTrade = (w, donor, t, amount) =>
  apply('courtTrade', w, { donor: donor.id, site: t.id, amount })
export const clearMarkets = (w) => apply('clearMarkets', w)
export const produce = (town) => apply('produce', town)

export const initFaith = (w) => apply('initFaith', w)
export const faithYear = (w) => apply('faithYear', w)
export const spread = (w, donor, t, amount) => apply('spread', w, { donor: donor.id, site: t.id, amount })
export const migrateFaith = (w, t, refuge, amount) =>
  apply('migrateFaith', w, { site: t.id, refuge: refuge.id, amount })
export const interpret = (w, t, g, ref) => apply('interpret', w, { site: t.id, god: g.id, ref })
export const claimFaith = (w, t, g, ref) => apply('claimFaith', w, { site: t.id, god: g.id, ref })

export const divineYear = (w) => apply('divineYear', w)
export const templeYear = (w) => apply('templeYear', w)
export const voicesYear = (w) => apply('voicesYear', w)
export const consult = (w) => run({ op: 'rules', rule: 'consult', w })
export const birth = (w, choice, decision) => w.gods[apply('birth', w, { choice, decision })]

function bids(rule) {
  return (w, g, bids) => sync(bids, run({ op: 'rules', rule, w, god: g.id, bids }))
}
export const signatureBid = bids('signatureBid')
export const templeBids = bids('templeBids')
export const voiceBids = bids('voiceBids')

function act(rule) {
  return (w, g, t, action, speech, source) =>
    apply(rule, w, { god: g.id, site: t.id, action, speech, source })
}
export const gift = act('gift')
export const templeAct = act('templeAct')
export const voiceAct = act('voiceAct')
export const answer = (w, g, t, action, ref) => apply('answer', w, { god: g.id, site: t.id, action, ref })
export const hear = (w, g, t, action, ref) => apply('hear', w, { god: g.id, site: t.id, action, ref })

export const strategyPrompt = (w, g) => run({ op: 'rules', rule: 'strategyPrompt', w, god: g.id })
export const templePrompt = (w, g) => run({ op: 'rules', rule: 'templePrompt', w, god: g.id })
export const voicePrompt = (w, g) => run({ op: 'rules', rule: 'voicePrompt', w, god: g.id })
export const voiceLine = (w, g, t, action) =>
  run({ op: 'rules', rule: 'voiceLine', w, god: g.id, site: t.id, action })
