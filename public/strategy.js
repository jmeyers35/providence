import { roll, record } from './chronicle.js'
import { claimFaith } from './religion.js'

export const sayings = {
  offer: ['Share the cost of the granary and swear to spare this valley.'],
  counter: ['I can promise grain, but another town needs it first.'],
  accept: ['I will seal my share of grain beside yours.'],
  refuse: ['Your price is too high. I keep my freedom.'],
  claim: ['Read the sign again. It was my hand that answered.'],
}

const bounded = (n) => Math.max(-3, Math.min(3, n))
const holdings = (w, id) => w.towns.filter((t) => t.realm === id).length
const cycle = (w) => w.gods.filter((g) => !g.died).length * w.rules.interval

function remember(g, ref, site, text) {
  g.vows.push({ ...ref, site, text })
  if (g.vows.length > 5) g.vows.shift()
}

function relation(g, other, delta) {
  g.relations[other.id] = other.relations[g.id] = bounded(g.relations[other.id] + delta)
}

function sentiment(g, faith, delta) {
  g.attitudes[faith] = bounded((g.attitudes[faith] ?? 0) + delta)
}

function scoreTown(w, g, t) {
  const base = roll(w, t.id, 370 + g.id) + (t.realm === g.favorite ? 0.6 : 0)
  if (['Harvest', 'Tides', 'Hearth'].includes(g.domain))
    return base + Number(!!t.shortage) * 3 + t.stress - t.food / t.pop
  if (g.domain === 'Dominion')
    return (
      base + Number(t.realm === g.favorite) * 4 + Number(t.near.some((i) => w.towns[i].realm !== t.realm))
    )
  return base + (5 - t.tech) * 2 + (t.claim?.god === g.id ? 0.5 : 0)
}

export function plan(w, g) {
  const town = w.towns.reduce((a, b) => (scoreTown(w, g, a) > scoreTown(w, g, b) ? a : b))
  const realm = w.realms[town.realm]
  const since = w.year,
    until = since + cycle(w) * 3 - (w.year === w.epoch ? g.id * w.rules.interval : 0)
  const objective = { site: town.id, since, until, progress: 0 }
  if (['Harvest', 'Tides', 'Hearth'].includes(g.domain)) {
    const target = Math.ceil((until - since) * 0.85)
    return {
      ...objective,
      kind: 'harvest',
      aim: 'Keep ' + town.name + ' fed for ' + target + ' years.',
      target,
      unit: 'years fed',
    }
  }
  if (g.domain === 'Dominion') {
    const progress = holdings(w, realm.id),
      target = Math.min(progress + 1, w.towns.length)
    return {
      ...objective,
      kind: 'rule',
      realm: realm.id,
      aim: 'See ' + realm.name + ' hold ' + target + ' towns in year ' + until + '.',
      target,
      progress,
      unit: 'towns',
    }
  }
  if (g.domain !== 'Night' && town.tech < 5) {
    const target = Math.min(5, town.tech + 2)
    return {
      ...objective,
      kind: 'school',
      aim:
        'Bring ' +
        town.name +
        ' to its ' +
        ['first', 'second', 'third', 'fourth', 'fifth'][target - 1] +
        ' farming discovery.',
      target,
      progress: town.tech,
      unit: 'discoveries',
    }
  }
  return {
    ...objective,
    kind: 'witness',
    aim: 'Win a quarter of ' + town.name + ' for the worship of ' + g.name + '.',
    target: 25,
    progress: Math.floor((town.beliefs[g.name] ?? 0) * 100),
    unit: 'percent of town',
  }
}

export function initStrategy(w) {
  w.pacts = []
  for (const g of w.gods) {
    g.vows = []
    g.attitudes = {}
    for (const t of w.towns) {
      const claim = t.claim
      if (claim?.god === g.id) sentiment(g, claim.credit, claim.credit === g.name ? 1 : -1)
    }
    g.plan = w.rules.interval ? plan(w, g) : null
    g.nextOffer = w.year
  }
}

function partner(w, g, t) {
  let best
  for (const peer of w.gods) {
    if (peer === g || peer.died) continue
    const score = g.relations[peer.id] + Number(peer.favorite === t.realm) + roll(w, peer.id, 384)
    if (!best || score > best.score) best = { peer, score }
  }
  return best.peer
}

function pactFor(w, g) {
  return w.pacts.find((p) => p.to === g.id || p.from === g.id)
}

function creditToDispute(w, g, t) {
  const c = t.claim
  return (
    c &&
    c.god === g.id &&
    c.credit !== g.name &&
    !c.disputed &&
    w.year + 1 - c.year <= 120 &&
    w.faiths[c.credit]
  )
}

export function strategize(w, g, bids) {
  const p = g.plan
  const pact = pactFor(w, g)
  for (const bid of bids) {
    const t = w.towns[bid.target]
    const feeling = g.attitudes[t.faith] ?? 0
    bid.score += feeling * (bid.kind === 'curse' ? -0.6 : 0.35)
    if (
      t.id === p.site &&
      ((p.kind === 'harvest' && bid.kind === 'rain') ||
        (p.kind === 'school' && bid.kind === 'teach' && t.tech < p.target) ||
        (p.kind === 'witness' && bid.kind === 'rain'))
    )
      bid.score += 2.5
    if (p.kind === 'rule' && t.realm === p.realm && bid.kind === 'banner') bid.score += 2
    if (pact?.status === 'sworn' && t.id === pact.site && ['curse', 'banner'].includes(bid.kind)) {
      // The oath follows the town. Its new conqueror may be a sworn god's enemy.
      const lost = t.realm !== pact.realm
      const retaliation =
        lost && bid.kind === 'curse' && (g.domain === 'Dominion' || g.favorite === pact.realm)
      const backing = lost && bid.kind === 'banner' && g.favorite === t.realm
      bid.score += retaliation || backing ? 6 : -5
      bid.effect += '. Break oath, lose one power and forfeit the granary'
    }
  }
  const bid = (kind, target, score, effect, peer, cost = 2) => {
    if (g.power >= cost)
      bids.push({ kind, target, score, effect, cost, ...(peer == null ? {} : { peer }) })
  }
  for (const t of w.towns)
    if (creditToDispute(w, g, t)) {
      const anger = -(g.attitudes[t.claim.credit] ?? 0)
      bid(
        'claim',
        t.id,
        2 + anger * 0.75 + roll(w, t.id, 389) * 3 + (p.kind === 'witness' && p.site === t.id ? 3 : 0),
        'Challenge ' + t.claim.credit + ' over your sign of year ' + t.claim.year,
      )
    }
  if (pact?.status === 'offered' && pact.to === g.id) {
    const other = w.gods[pact.from],
      t = w.towns[pact.site]
    const trust = g.relations[other.id] + Number(t.realm === g.favorite) + Number(!!t.shortage)
    const rivals = g.domain === 'Dominion' && t.realm === p.realm
    const willing = trust + roll(w, t.id, 388) * 2 > (rivals ? 1.75 : 0.4)
    bid('accept', t.id, willing ? 15 : 12, 'Swear to ' + other.name + '. ' + pact.terms)
    bid('refuse', t.id, willing ? 12 : 15, 'Reject ' + other.name + ' and lose trust', other.id, 1)
    if (!pact.revised && p.site !== t.id) {
      bid(
        'counter',
        p.site,
        !willing && trust >= 0 ? 16 : 12,
        'Promise the same terms to ' + other.name + ' only at ' + w.towns[p.site].name,
        other.id,
      )
    }
  }
  if (w.gods.some((x) => x !== g && !x.died) && !w.pacts.length && g.nextOffer <= w.year + 1) {
    const t = w.towns[p.site],
      peer = partner(w, g, t)
    const urgency = Number(t.stress > 0 || !!t.shortage)
    bid(
      'offer',
      t.id,
      2 + roll(w, t.id, 390) * 4.5 + urgency + g.relations[peer.id] * 0.25,
      'Ask ' + peer.name + ' to share a granary and ban banners and curses here',
      peer.id,
    )
  }
}

export function strategyPrompt(w, g) {
  const p = g.plan
  const pact = pactFor(w, g)
  const ties = Object.entries(g.attitudes)
    .filter(([, v]) => v)
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
    .slice(0, 3)
  return [
    'Goal by ' +
      p.until +
      '. ' +
      p.aim +
      ' Site ' +
      p.site +
      ', ' +
      p.progress +
      '/' +
      p.target +
      ' ' +
      p.unit +
      '.',
    pact
      ? 'Pact ' +
        pact.status +
        ', ' +
        w.gods[pact.from].name +
        ' to ' +
        w.gods[pact.to].name +
        ' at ' +
        pact.site +
        ' through ' +
        pact.until +
        '. ' +
        pact.terms
      : '',
    ties.length ? 'Faith affinity ' + ties.map(([name, v]) => name + ' ' + v).join(', ') + '.' : '',
    g.vows.at(-1)?.text ?? '',
  ]
    .filter(Boolean)
    .join('\n')
    .slice(0, 450)
}

function closePact(w, pact) {
  w.pacts.splice(w.pacts.indexOf(pact), 1)
  for (const id of [pact.from, pact.to]) w.gods[id].nextOffer = w.year + cycle(w)
}

export function special(w, g, t, action, speech, source) {
  const { kind } = action
  const statement = '“' + speech + '” '
  if (kind === 'claim') {
    const { credit } = t.claim
    const text = g.name + ' challenges the priests of ' + credit + ' in ' + t.name + '.'
    const ref = record(
      w,
      t,
      'dispute',
      g.name + ' claims the sign at ' + t.name,
      statement + text,
      t.claim,
      { god: g.id, kind, speech, source, faith: credit },
    )
    remember(g, ref, t.id, text)
    claimFaith(w, t, g, ref)
    sentiment(g, credit, -1)
    return ref
  }
  if (kind === 'offer') {
    const peer = w.gods[action.peer]
    const terms =
      'Store grain for ' + cycle(w) * 2 + ' years. Neither god may send a banner or curse here.'
    const text = g.name + ' asks ' + peer.name + ' to protect ' + t.name + '.'
    const ref = record(w, t, 'pact', text, statement + terms, t.shortage ?? t.disaster, {
      god: g.id,
      peer: peer.id,
      kind,
      speech,
      source,
    })
    w.pacts.push({
      ...ref,
      from: g.id,
      to: peer.id,
      site: t.id,
      status: 'offered',
      until: w.year + cycle(w),
      terms,
    })
    for (const d of [g, peer]) remember(d, ref, t.id, text)
    return ref
  }
  const pact = pactFor(w, g),
    peer = w.gods[pact.from],
    accepted = kind === 'accept'
  if (kind === 'counter') {
    const text =
      g.name +
      ' asks ' +
      peer.name +
      ' to spare ' +
      t.name +
      ' instead of ' +
      w.towns[pact.site].name +
      '.'
    const ref = record(w, t, 'pact', text, statement + pact.terms, pact, {
      god: g.id,
      peer: peer.id,
      kind,
      speech,
      source,
    })
    Object.assign(pact, ref, {
      from: g.id,
      to: peer.id,
      site: t.id,
      revised: true,
      until: w.year + cycle(w),
    })
    for (const d of [g, peer]) remember(d, ref, t.id, text)
    return ref
  }
  const text =
    g.name +
    (accepted ? ' swears to protect ' : ' refuses to protect ') +
    t.name +
    ' with ' +
    peer.name +
    '.'
  const ref = record(
    w,
    t,
    'pact',
    text,
    statement + (accepted ? pact.terms : 'The granary will stand empty.'),
    pact,
    { god: g.id, peer: peer.id, kind, speech, source },
  )
  for (const d of [g, peer]) remember(d, ref, t.id, text)
  relation(g, peer, accepted ? 1 : -1)
  if (accepted) {
    Object.assign(pact, ref, {
      status: 'sworn',
      realm: t.realm,
      until: w.year + cycle(w) * 2,
      grain: Math.round(t.pop * 0.45),
    })
  } else closePact(w, pact)
  return ref
}

export function council(w, g, t, action, ref) {
  if (!ref) return
  if (ref.id === t.claim?.id && t.claim.god === g.id) {
    const credit = t.claim.credit
    sentiment(g, credit, credit === g.name ? 1 : -1)
    const patron = w.faiths[credit]?.patron
    if (patron != null && patron !== g.id && !w.gods[patron].died) relation(g, w.gods[patron], -1)
  }
  const p = g.plan
  if (
    (p.kind === 'rule' && p.realm === t.realm && action.kind === 'banner') ||
    (p.site === t.id &&
      ((p.kind === 'harvest' && action.kind === 'rain') ||
        (p.kind === 'school' && action.kind === 'teach') ||
        (p.kind === 'witness' && action.kind === 'claim')))
  )
    p.cause = ref
  const pact = pactFor(w, g)
  if (pact?.status === 'sworn' && pact.site === t.id && ['curse', 'banner'].includes(action.kind)) {
    const peer = w.gods[pact.from === g.id ? pact.to : pact.from]
    const text =
      g.name +
      ' broke the oath to ' +
      peer.name +
      ' in ' +
      t.name +
      (t.realm === pact.realm ? '.' : ', now held by ' + w.realms[t.realm].name + '.') +
      ' The priests lost ' +
      pact.grain +
      ' stored rations.'
    const breach = record(w, t, 'pact', g.name + ' breaks the granary oath', text, ref, {
      god: g.id,
      peer: peer.id,
      kind: 'breach',
      oath: pact.id,
    })
    for (const d of [g, peer]) remember(d, breach, t.id, text)
    relation(g, peer, -3)
    g.power = Math.max(0, g.power - 1)
    closePact(w, pact)
  }
}

export function strategyYear(w) {
  if (!w.rules.interval) return
  for (const pact of [...w.pacts]) {
    const t = w.towns[pact.site],
      a = w.gods[pact.from],
      b = w.gods[pact.to]
    if (pact.status === 'sworn' && pact.grain > 0 && (t.shortage || t.stress)) {
      const sent = Math.min(pact.grain, Math.ceil(t.pop * 0.15))
      t.food += sent
      pact.grain -= sent
      record(
        w,
        t,
        'pact',
        'The oath feeds ' + t.name,
        a.name + ' and ' + b.name + ' released ' + sent + ' rations for next year.',
        pact,
        { god: a.id, peer: b.id, kind: 'relief' },
      )
    }
    if (w.year >= pact.until) {
      const sworn = pact.status === 'sworn'
      const text = sworn
        ? a.name + ' and ' + b.name + ' kept their oath at ' + t.name + '.'
        : b.name + ' gave no answer to ' + a.name + ' about ' + t.name + '.'
      const ref = record(
        w,
        t,
        'pact',
        text,
        sworn ? 'The unused stores passed to the town.' : 'The offer expired.',
        pact,
        { god: a.id, peer: b.id, kind: sworn ? 'fulfilled' : 'expired' },
      )
      if (sworn) t.food += pact.grain
      relation(a, b, sworn ? 1 : -1)
      for (const d of [a, b]) remember(d, ref, t.id, text)
      closePact(w, pact)
    }
  }
  for (const g of w.gods) {
    if (g.died) continue
    for (const name of Object.keys(g.attitudes)) if (!w.faiths[name]) delete g.attitudes[name]
    if (w.realms[g.favorite].capital === null) g.favorite = w.towns[g.plan.site].realm
    const p = g.plan,
      t = w.towns[p.site]
    if (p.kind === 'harvest' && !t.shortage) p.progress++
    if (p.kind === 'school') p.progress = t.tech
    if (p.kind === 'rule') p.progress = holdings(w, p.realm)
    if (p.kind === 'witness') p.progress = Math.floor((t.beliefs[g.name] ?? 0) * 100)
    if (w.year < p.until) continue
    const success = p.progress >= p.target
    const title = g.name + (success ? ' keeps a vow at ' : ' falls short at ') + t.name
    const ref = record(
      w,
      t,
      'divine',
      title,
      p.aim + ' The tally was ' + p.progress + ' ' + p.unit + '.',
      p.cause,
      { god: g.id, kind: 'vow', success },
    )
    remember(g, ref, t.id, title + '. ' + p.aim)
    if (success) g.power = Math.min(7, g.power + 1)
    else sentiment(g, t.faith, -1)
    g.plan = plan(w, g)
  }
}
