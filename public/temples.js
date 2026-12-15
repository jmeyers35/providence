import { record, roll } from './chronicle.js'
import { blend } from './religion.js'

const bounds = (n) => Math.max(0, Math.min(100, n))
const domainGift = { Harvest: 'rain', Hearth: 'rain', Tides: 'rain', Wisdom: 'teach', Dominion: 'banner' }
const directives = {
  share: 'Give a quarter of the shrine silver to the poorest neighbor.',
  restore: 'Leave seed in the ground to renew the soil.',
  testify: 'Give the priesthood a voice at court.',
}

export function initTemples(w) {
  for (const t of w.towns)
    t.temple = {
      faith: t.priest.faith,
      treasury: 0,
      influence: t.priest.authority,
      agenda: agenda(w, t),
      prayer: null,
      law: null,
      last: null,
      next: w.year,
    }
}

function agenda(w, t) {
  const doctrine = w.faiths[t.priest.faith].doctrine
  if (doctrine === 'Hospitality' || doctrine === 'Sanctuary') return 'relief'
  if (doctrine === 'Covenant' || t.capital) return 'court'
  return 'missions'
}

const living = (w, p) => w.gods[p.god]?.uid === p.uid && w.gods[p.god].died == null
function mark(w, t, type, title, text, cause, extra) {
  const ref = record(w, t, type, title, text, cause, extra)
  t.temple.last = { ...ref, text }
  return ref
}

// Every second council season a single delegation can reach the mountain.
function petition(w) {
  if (!w.rules.interval || w.year % (2 * w.rules.interval) !== 0) return
  const rivals = w.gods.filter((g) => g.died == null)
  if (!rivals.length) return
  const candidates = []
  for (const t of w.towns) {
    const shrine = t.temple,
      r = w.realms[t.realm]
    if (shrine.prayer || shrine.next > w.year) continue
    const need = t.shortage || t.stress || t.food < t.pop * 0.075
    const frontier = t.near.some((i) => w.towns[i].realm !== t.realm)
    const threat = t.capital && frontier && !t.might && (r.legitimacy < 54 || w.people[r.leader]?.grudge)
    const priest = t.tech < 5 && t.priest.authority >= 50
    const kind = need && !t.ward ? 'rain' : threat ? 'banner' : priest ? 'teach' : null
    if (!kind) continue
    const score =
      roll(w, t.id, 750) * 3 + (kind === 'rain' ? (t.shortage ? 2 : 0.3) : kind === 'banner' ? 1.6 : 0)
    candidates.push({ t, kind, score })
  }
  if (!candidates.length) return
  const { t, kind } = candidates.sort((a, b) => b.score - a.score)[0]
  const court = w.realms[t.realm]
  const support = (g) =>
    roll(w, g.uid, 751) +
    Number(domainGift[g.domain] === kind) * 0.55 +
    Number(w.faiths[t.priest.faith].patron === g.id) * 0.35 +
    (t.beliefs[g.name] ?? 0)
  const g = rivals.sort((a, b) => support(b) - support(a))[0]
  const speaker =
    kind === 'rain'
      ? 'The families of ' + t.name
      : kind === 'banner'
        ? court.ruler + ' of House ' + court.dynasty
        : t.priest.name
  const text = {
    rain: t.stress
      ? 'Send rain to ' + t.name + '. The wells still run dry.'
      : 'Feed us before another winter empties the granaries of ' + t.name + '.',
    banner: 'Raise your banner over ' + t.name + ' and guard the frontier of ' + court.name + '.',
    teach: 'Show the farmers of ' + t.name + ' how to raise another harvest on these fields.',
  }[kind]
  const cause =
    kind === 'rain'
      ? (t.shortage ?? t.disaster ?? t.infection)
      : kind === 'banner'
        ? w.people[court.leader]?.grudge
        : null
  const ref = record(
    w,
    t,
    'prayer',
    speaker + ' petition' + (kind === 'rain' ? '' : 's') + ' ' + g.name,
    '“' + text + '”',
    cause,
    {
      god: g.id,
      kind: 'petition',
      request: kind,
      faith: t.priest.faith,
      ...(kind === 'banner' ? { person: court.leader } : {}),
    },
  )
  const until = w.year + (rivals.length + 1) * w.rules.interval
  t.temple.prayer = { ...ref, god: g.id, uid: g.uid, name: g.name, speaker, kind, text, until }
  t.temple.next = until + 12
}

export function answer(w, g, t, action, ref) {
  const shrine = t.temple,
    prayer = shrine.prayer
  if (!prayer || prayer.uid !== g.uid || !ref) return
  if ((action.kind === 'gift' ? domainGift[g.domain] : action.kind) !== prayer.kind) return
  const text =
    prayer.speaker +
    ' asked for help in year ' +
    prayer.year +
    '. The shrine honors ' +
    g.name +
    ' for hearing the plea.'
  const answer = mark(w, t, 'prayer', g.name + ' answers ' + t.name, text, prayer, {
    kind: 'answer',
    god: g.id,
    act: ref.id,
  })
  shrine.prayer = null
  shrine.influence = bounds(shrine.influence + 9)
  blend(w, t, { [g.name]: 1 }, 0.11, 'The petition was heard.', answer)
}

function commandFor(g) {
  return ['Harvest', 'Tides'].includes(g.domain)
    ? 'restore'
    : ['Dominion', 'Night'].includes(g.domain)
      ? 'testify'
      : 'share'
}
export function templeBids(w, g, bids) {
  for (const bid of bids) {
    const p = w.towns[bid.target].temple.prayer
    if (p?.uid === g.uid && (bid.kind === 'gift' ? domainGift[g.domain] : bid.kind) === p.kind) {
      bid.score += g.temper === 'Merciful' ? 9 : 5.5
      bid.effect += ' (answers prayer)'
    }
  }
  if (g.power < 2) return
  let best
  for (const t of w.towns) {
    if (t.temple.law) continue
    const trust = t.beliefs[g.name] ?? 0
    const score =
      1.4 +
      roll(w, t.id, 752) * 3.9 +
      trust * 2.2 +
      Number(g.favorite === t.realm) * 0.8 +
      Number(g.temper === 'Proud')
    if (!best || score > best.score)
      best = { kind: 'command', target: t.id, cost: 2, effect: directives[commandFor(g)], score }
  }
  if (best) bids.push(best)
}
export function templePrompt(w, g) {
  return w.towns
    .filter((t) => t.temple.prayer?.uid === g.uid)
    .map((t) => {
      const p = t.temple.prayer
      return (
        'Prayer at ' +
        t.name +
        ' (' +
        t.id +
        '), ' +
        p.speaker +
        ' seeks ' +
        p.kind +
        ' by ' +
        p.until +
        '.'
      )
    })
    .join(' ')
    .slice(0, 330)
}
export function templeAct(w, g, t, action, speech, source) {
  const code = commandFor(g)
  const text = directives[code]
  const until = w.year + 6
  const ref = record(
    w,
    t,
    'command',
    g.name + ' lays a charge on ' + t.name,
    '“' + speech + '” ' + text + ' The court must decide by year ' + until + '.',
    null,
    { kind: 'command', god: g.id, source, speech },
  )
  t.temple.law = { ...ref, god: g.id, uid: g.uid, name: g.name, text, until, code }
  return ref
}

function aid(w, t, n) {
  if (!n || w.rules.alms === false || !w.rules.trade) return 0
  const amount = Math.floor(t.temple.treasury / 4)
  if (!amount) return 0
  t.temple.treasury -= amount
  t.market.cash -= amount
  n.market.cash += amount
  t.market.alms -= amount
  n.market.alms += amount
  w.economy.gifts.push({ from: t.id, to: n.id, value: amount, faith: t.temple.faith })
  return amount
}
function poorNeighbor(w, t) {
  const net = (n) => (n.market.cash - n.market.debt) / n.pop
  return t.near.map((i) => w.towns[i]).sort((a, b) => net(a) - net(b))[0]
}
function adjudicate(w, t) {
  const shrine = t.temple,
    law = shrine.law
  const court = w.realms[t.realm]
  const voice = living(w, law) ? w.gods[law.god] : null
  const support = t.beliefs[law.name] ?? 0
  const backing =
    0.12 + support * 0.57 + shrine.influence / 250 + (court.government === 'Theocracy' ? 0.19 : 0)
  const accept = roll(w, t.id, 755)
  let effect
  if (accept < backing) {
    if (law.code === 'restore') {
      const seed = Math.min(t.food, Math.ceil(t.pop * 0.05))
      if (seed) {
        t.food -= seed
        t.soil = Math.min(1, t.soil + 0.1)
        effect = `Farmers set aside ${seed} rations as seed and tended the soil.`
      }
    } else if (law.code === 'share') {
      const n = poorNeighbor(w, t)
      const amount = aid(w, t, n)
      if (amount) effect = `The priests sent ${amount} silver to ${n.name}.`
    } else {
      t.priest.authority = bounds(t.priest.authority + 18)
      effect = `${court.ruler} gave ${t.priest.name} a seat beside the throne.`
    }
  }
  const kind = effect ? 'obedience' : accept < backing + 0.19 ? 'interpretation' : 'defiance'
  if (kind === 'obedience') {
    court.legitimacy = bounds(court.legitimacy + 3)
  } else if (kind === 'interpretation') {
    effect = `${t.priest.name} declared that a public vigil would meet the charge. The shrine gained influence.`
    shrine.influence = bounds(shrine.influence + 12)
  } else {
    effect = `${court.ruler} refused to carry out the decree. The dispute weakened the court.`
    court.legitimacy = bounds(court.legitimacy - 5)
    t.priest.authority = bounds(t.priest.authority - 8)
  }
  if (voice) {
    const name = shrine.faith
    const delta = kind === 'obedience' ? 1 : kind === 'defiance' ? -1 : 0
    voice.attitudes[name] = Math.max(-3, Math.min(3, (voice.attitudes[name] ?? 0) + delta))
  }
  const verb = { obedience: 'obeys', interpretation: 'reinterprets', defiance: 'defies' }[kind]
  const ref = mark(w, t, 'command', `${t.name} ${verb} ${law.name}`, effect, law, {
    kind,
    ...(voice ? { god: voice.id } : {}),
    faith: shrine.faith,
  })
  if (kind === 'obedience' && w.faiths[law.name])
    blend(w, t, { [law.name]: 1 }, 0.07, 'The court honored the decree.', ref)
  shrine.law = null
}

function ministry(w, t) {
  const s = t.temple
  if (s.faith !== t.priest.faith) {
    s.faith = t.priest.faith
    s.influence = Math.round(s.influence / 2)
  }
  s.agenda = agenda(w, t)
  const adherents = t.beliefs[s.faith] ?? 0
  const cap = Math.floor(t.market.cash * 0.35)
  const gifts = Math.floor(Math.min(t.market.cash, t.pop) * adherents * 0.012)
  s.treasury = Math.min(cap, s.treasury + gifts)
  const weight = 0.5 * t.priest.authority + 35 * adherents + Math.min(15, (100 * s.treasury) / t.pop)
  s.influence = bounds(s.influence + Math.sign(Math.round(weight) - s.influence))
  const p = s.prayer
  if (p && (w.year >= p.until || !living(w, p))) {
    const text = `${p.speaker} waited for ${p.name}. ${living(w, p) ? 'No answer came.' : 'The god died before an answer came.'} The shrine lost influence.`
    mark(w, t, 'prayer', 'Silence at ' + t.name, text, p, {
      kind: 'silence',
      ...(living(w, p) ? { god: p.god } : {}),
    })
    s.prayer = null
    s.influence = bounds(s.influence - 10)
  }
  if (s.law && w.year >= s.law.until) adjudicate(w, t)
}

// A strong institution can act on its own doctrine, even after its god has died.
function politics(w) {
  const cost = (t) => Math.ceil(0.025 * t.pop)
  const eligible = w.towns.filter(
    (t) => t.temple.influence >= 50 && t.temple.treasury >= cost(t) && !t.temple.law,
  )
  const weight = (t) => t.temple.influence + roll(w, t.id, 758) * 42
  for (const t of eligible.sort((a, b) => weight(b) - weight(a))) {
    const s = t.temple,
      court = w.realms[t.realm]
    const n = poorNeighbor(w, t)
    let kind, text
    if (s.agenda === 'relief') {
      if (!n || (n.market.cash >= n.pop * 0.38 && !n.market.debt)) continue
      const gift = aid(w, t, n)
      if (!gift) continue
      kind = 'relief'
      text = `${t.priest.name} sent ${gift} silver from the shrine of ${s.faith} to the poor of ${n.name}.`
    } else if (s.agenda === 'court') {
      const same = w.towns[court.capital].faith === s.faith
      court.legitimacy = bounds(court.legitimacy + (same ? 6 : -8))
      t.priest.authority = bounds(t.priest.authority + 9)
      kind = 'court'
      text = `${t.priest.name} paid local scribes ${cost(t)} silver to ${same ? 'endorse' : 'condemn'} ${court.ruler}. The court ${same ? 'gained' : 'lost'} legitimacy.`
    } else {
      if ((t.beliefs[s.faith] ?? 0) > 0.9) continue
      kind = 'mission'
      text = `${t.priest.name} spent ${cost(t)} silver on local festivals to win converts to ${s.faith}.`
    }
    if (kind !== 'relief') s.treasury -= cost(t)
    s.influence -= 14
    const ref = mark(
      w,
      t,
      'church',
      `${s.faith} intervenes in ${t.name}`,
      text,
      kind === 'court' ? court.decree : kind === 'relief' ? n.market.note : null,
      { kind, faith: s.faith, ...(kind === 'relief' ? { other: n.id } : {}) },
    )
    if (kind === 'mission')
      blend(w, t, { [s.faith]: 1 }, 0.14, 'The festivals drew new worshippers.', ref)
    return
  }
}

export function templeYear(w) {
  for (const t of w.towns) ministry(w, t)
  if (w.year % 9 === 0) politics(w)
  petition(w)
}
