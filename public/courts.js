import { record, roll } from './chronicle.js'

const names =
  'Ara Beren Cassia Della Eren Fenn Garo Hale Ira Joen Keth Lina Mara Naren Orsa Pere Quinn Roen Sela Tari Ulan Vala Wyn Yara Zale Elian Senna Serin Olan Raia Jori Thyra'.split(
    ' ',
  )
const houses =
  'Mist Thorn Bell Oak Reed Linden Heron Grey Moss Amber Stone Rook Vale Hart Lark Crane Flint Salt Fern White Aspen'.split(
    ' ',
  )
const traits = ['Steward', 'Merchant', 'Scholar', 'Conqueror']
const ambitions = [
  'Unite the marches',
  'Secure the succession',
  'Bind rival courts',
  'Defend the old rites',
]
const limit = (n) => Math.max(0, Math.min(100, n))
const pick = (w, id, key, items) => items[Math.floor(roll(w, id, key) * items.length)]

function person(w, r, age, parent = null) {
  const id = ++w.lastPerson
  const p = {
    id,
    realm: r.id,
    name: pick(
      w,
      id,
      111,
      names.filter((n) => n !== r.ruler),
    ),
    house:
      parent?.house ??
      pick(
        w,
        id,
        112,
        houses.filter((n) => n !== r.dynasty),
      ),
    born: w.year - age,
    died: null,
    parent: parent?.id ?? null,
    trait: pick(w, id, 113, traits),
    ambition: pick(w, id, 114, ambitions),
    reputation: 0,
    friend: null,
    rival: null,
    grudge: null,
    memory: [],
  }
  w.people[id] = p
  return p
}
function remember(p, ref, text, change) {
  p.reputation = Math.max(-100, Math.min(100, p.reputation + change))
  p.memory.push({ year: ref.year, id: ref.id, text })
  if (p.memory.length > 4) p.memory.shift()
}
function nominate(w, r) {
  const p = w.people[r.leader]
  const hereditary = r.government === 'Monarchy'
  const age = hereditary
    ? Math.max(0, w.year - p.born - 20 - Math.floor(roll(w, p.id, 118) * 5))
    : 24 + Math.floor(roll(w, p.id, 119) * 9)
  const child = person(w, r, age, hereditary ? p : null)
  r.heir = child.id
}

function takeOffice(w, r, p) {
  Object.assign(r, { leader: p.id, ruler: p.name, dynasty: p.house, trait: p.trait, accession: w.year })
  nominate(w, r)
}

export function initCourts(w) {
  w.people = {}
  w.lastPerson = 0
  for (const r of w.realms) {
    Object.assign(r, {
      leader: null,
      heir: null,
      government: 'Monarchy',
      allies: [],
      founded: 0,
      parent: null,
      legitimacy: 60,
      reformed: w.year,
    })
    if (r.capital === null) continue
    const p = person(w, r, w.year - r.accession + 23 + Math.floor(roll(w, r.id, 120) * 15))
    Object.assign(p, { name: r.ruler, house: r.dynasty, trait: r.trait })
    r.leader = p.id
    nominate(w, r)
  }
  for (const t of w.towns) t.identity = t.realm === t.origin ? 0 : Math.min(55, w.year - t.conquered)
}

function endAlliance(r, other) {
  r.allies = r.allies.filter((i) => i !== other.id)
  other.allies = other.allies.filter((i) => i !== r.id)
}
export function courtTrade(w, donor, t, sent) {
  const a = w.realms[donor.realm],
    b = w.realms[t.realm]
  if (a === b || sent < t.pop * 0.05) return
  const p = w.people[a.leader],
    q = w.people[b.leader]
  if (t.relief) {
    remember(p, t.relief, 'Fed the families of ' + t.name, 5)
    remember(q, t.relief, 'Received grain from ' + p.name, 1)
  }
  if (a.allies.includes(b.id) || a.allies.length >= 2 || b.allies.length >= 2) return
  const eager = [p, q].some((x) => x.ambition === 'Bind rival courts' || x.trait === 'Merchant')
  if (a.ties[b.id] < (eager ? 1 : 2) || p.grudge?.realm === b.id || q.grudge?.realm === a.id) return
  a.allies.push(b.id)
  b.allies.push(a.id)
  p.friend = q.id
  q.friend = p.id
  const pact = record(
    w,
    t,
    'alliance',
    a.name + ' and ' + b.name + ' swear an oath',
    p.name +
      ' sent ' +
      sent +
      ' rations to ' +
      t.name +
      '. ' +
      q.name +
      ' promised mutual defense in return.',
    t.relief ?? t.shortage ?? t.disaster,
    { partner: a.id, person: q.id, other: donor.id },
  )
  remember(p, pact, 'Swore friendship with ' + q.name, 7)
  remember(q, pact, 'Swore friendship with ' + p.name, 7)
}

function leaveOffice(w, r, death) {
  const p = w.people[r.leader]
  if (death) p.died = w.year
  r.lineage.push({
    ruler: p.name,
    dynasty: p.house,
    trait: p.trait,
    accession: r.accession,
    person: p.id,
  })
  if (r.lineage.length > 5) r.lineage.shift()
  r.leader = null
}
function succeed(w, r, death) {
  const old = w.people[r.leader]
  const seat = w.towns[r.capital]
  const candidate = w.people[r.heir]
  const young = w.year - candidate.born < 16
  const weak = r.legitimacy < 32 && old.ambition !== 'Secure the succession'
  const displaced = young || weak || w.year - candidate.born > 65
  const next = displaced ? person(w, r, 32) : candidate
  if (displaced && next.name === candidate.name)
    next.name = pick(
      w,
      next.id,
      143,
      names.filter((name) => name !== candidate.name && name !== old.name),
    )
  const hereditary = next.parent === old.id && r.government === 'Monarchy'
  const preface = death
    ? old.name + ' died at ' + (w.year - old.born) + '. '
    : old.name + ' completed a term in office. '
  const manner = young
    ? 'The heir ' + candidate.name + ' was only ' + (w.year - candidate.born) + '. '
    : weak
      ? 'The court rejected ' + candidate.name + ' after a loss of public trust. '
      : ''
  const appointment = hereditary
    ? 'The family kept the throne. '
    : r.government === 'Theocracy'
      ? seat.priest.name + ' gave the blessing of ' + seat.priest.faith + '. '
      : r.government === 'Assembly'
        ? 'The delegates voted for a new house. '
        : 'The nobles chose a new house. '
  const title = hereditary
    ? next.name + ' inherits ' + r.name
    : 'House ' + next.house + ' leads ' + r.name
  const inheritsGrudge = hereditary && old.grudge && w.year - old.grudge.year <= 32
  if (inheritsGrudge) {
    next.grudge = old.grudge
    next.rival = w.realms[old.grudge.realm].leader
  }
  const cause = inheritsGrudge ? old.grudge : weak ? (old.grudge ?? seat.shortage) : null
  const debt = inheritsGrudge
    ? next.name + ' vowed to settle the family debt with ' + w.realms[old.grudge.realm].name + '.'
    : ''
  const ref = record(
    w,
    seat,
    hereditary ? 'crown' : 'dynasty',
    title,
    (preface + manner + appointment + debt).trim(),
    cause,
    { person: next.id },
  )
  remember(old, ref, death ? 'Died in office' : 'Retired from office', 0)
  remember(
    next,
    ref,
    hereditary ? 'Succeeded ' + old.name : 'Chosen to lead ' + r.name,
    hereditary ? Math.round(old.reputation / 4) : 0,
  )
  leaveOffice(w, r, death)
  r.legitimacy = limit(Math.round(0.6 * r.legitimacy + 20 + (hereditary ? 5 : 0)))
  r.decree = ref
  takeOffice(w, r, next)
  for (const i of [...r.allies]) {
    const ally = w.realms[i]
    if (r.ties[i] > 0 && next.grudge?.realm !== i) continue
    endAlliance(r, ally)
    const lapse = record(
      w,
      seat,
      'alliance',
      r.name + ' releases ' + ally.name + ' from its oath',
      next.name + ' declined to renew the defense pact of ' + old.name + '.',
      ref,
      { person: next.id, partner: i },
    )
    remember(next, lapse, 'Ended the pact with ' + ally.name, -2)
  }
}

function amend(w, r, p, seat, scarcity) {
  if (w.year - r.reformed < 16) return
  const devout = seat.priest.authority >= 70 && seat.priest.faith === seat.faith
  const sacral = devout && (p.ambition === 'Defend the old rites' || r.legitimacy < 44)
  const unsteady = r.legitimacy < 43 || (scarcity && p.reputation < 0)
  const royal = p.ambition === 'Secure the succession' && p.reputation >= 10 && r.legitimacy > 61
  const to = sacral ? 'Theocracy' : unsteady ? 'Assembly' : royal ? 'Monarchy' : null
  if (!to || r.government === to) return
  const reason =
    to === 'Theocracy'
      ? seat.priest.name + ' won the right to ratify successors in the name of ' + seat.faith + '.'
      : to === 'Assembly'
        ? 'As trust in ' +
          p.name +
          ' waned, town delegates claimed the right to elect a leader every twelve years.'
        : p.name +
          ' persuaded the court to make the office hereditary. House ' +
          p.house +
          ' will nominate the next ruler.'
  const heading = {
    Theocracy: ' entrusts succession to its priests',
    Assembly: ' seats a council of delegates',
    Monarchy: ' restores the crown',
  }
  const ref = record(
    w,
    seat,
    'reform',
    r.name + heading[to],
    reason,
    to === 'Theocracy' ? seat.claim : (scarcity?.shortage ?? p.grudge ?? p.memory.at(-1)),
    { person: p.id },
  )
  remember(p, ref, 'Established a new form of government', to === 'Assembly' ? -4 : 4)
  r.government = to
  r.legitimacy = limit(r.legitimacy + 8)
  r.reformed = w.year
  nominate(w, r)
}

function govern(w, r) {
  const seat = w.towns[r.capital]
  const p = w.people[r.leader]
  const subjects = w.towns.filter((t) => t.realm === r.id)
  const scarcity = subjects.find((t) => t.shortage)
  const occupied = subjects.filter((t) => t.origin !== r.id).length
  const division = subjects.filter((t) => t.faith !== seat.faith).length
  const target = Math.round(
    73 - occupied * 4 - division * (r.government === 'Theocracy' ? 8 : 3) + p.reputation / 3,
  )
  r.legitimacy = limit(Math.round(r.legitimacy + Math.sign(target - r.legitimacy) - (scarcity ? 6 : 0)))
  if (scarcity?.shortage.year === w.year)
    remember(p, scarcity.shortage, 'Could not feed ' + scarcity.name, -8)
  amend(w, r, p, seat, scarcity)
  const age = w.year - p.born
  const death =
    age >= 84 || roll(w, r.id, 35) < Math.max(0, (age - 44) * 0.005) + (seat.plague ? 0.12 : 0)
  const tenure = w.year - Math.max(r.accession, r.reformed)
  const election = r.government === 'Assembly' && tenure > 0 && tenure % 12 === 0
  const support = r.legitimacy + p.reputation / 3
  if (death || (election && support < 38 + roll(w, r.id, 145) * 40)) succeed(w, r, death)
}

function lose(w, t, old, next, ref) {
  const p = w.people[old.leader]
  remember(p, ref, 'Lost ' + t.name + ' to ' + next.name, -13)
  p.grudge = { id: ref.id, year: ref.year, realm: next.id }
  p.rival = next.leader
  old.legitimacy = limit(old.legitimacy - 11)
  if (!t.capital) return
  t.capital = false
  const seat = w.towns.filter((s) => s.realm === old.id).sort((a, b) => b.pop - a.pop)[0]
  old.capital = seat?.id ?? null
  if (seat) {
    seat.capital = true
    return
  }
  for (const id of old.allies) endAlliance(old, w.realms[id])
  leaveOffice(w, old, false)
  old.heir = null
}

function transfer(w, t, next, ref) {
  const old = w.realms[t.realm]
  t.realm = next.id
  t.conquered = w.year
  t.occupation = ref
  t.scar = 8
  t.food = Math.round(t.food * 0.35)
  t.identity = 0
  if (next.capital === null) {
    next.capital = t.id
    next.legitimacy = 58
    takeOffice(w, next, person(w, next, 29))
    next.decree = ref
  }
  lose(w, t, old, next, ref)
  if (next.capital === t.id) t.capital = true
  const victor = w.people[next.leader]
  remember(victor, ref, 'Gained ' + t.name, 9)
  next.legitimacy = limit(next.legitimacy + 5)
  if (victor.grudge?.realm === old.id) {
    victor.grudge = null
    victor.rival = null
  }
}

function establish(w, t, r) {
  const id = w.realms.length
  const name = t.name + pick(w, id, 128, ['eth', 'on', 'ar', 'en', 'is', 'ia'])
  const color =
    '#' + [0, 1, 2].map((i) => Math.floor(54 + roll(w, id, 131 + i) * 118).toString(16)).join('')
  for (const realm of w.realms) realm.ties.push(0)
  const ties = w.realms.map(() => 0)
  ties.push(1)
  const next = {
    id,
    name,
    color,
    ties,
    parent: r.id,
    founded: w.year,
    government: t.priest.authority > 75 ? 'Theocracy' : 'Assembly',
    legitimacy: 58,
    lineage: [],
    reformed: w.year,
    allies: [],
    capital: null,
  }
  w.realms.push(next)
  t.origin = id
  t.founding = id
  return next
}

function resist(w, t, r) {
  const seat = w.towns[r.capital]
  const foreign = t.realm !== t.origin
  const mismatch = t.faith !== seat.faith
  const discontent =
    (foreign ? 0.7 : 0) + (mismatch ? 0.9 : 0) + (r.legitimacy < 45 ? 1 : 0) + (t.shortage ? 6 : 0)
  const autonomy = r.government === 'Assembly' ? 0.45 : 0
  t.identity = limit(Math.round((t.identity + discontent - autonomy - 0.55) * 10) / 10)
  if (t.scar) return false
  const separatist = t.id >= 7 && !t.capital && t.founding == null && t.identity >= 58 && mismatch
  if (!foreign && !separatist) return false
  const threat = (t.shortage ? 0.11 : mismatch ? 0.016 : 0.008) * (1 + t.identity / 125)
  if (roll(w, t.id, 22) >= threat * w.rules.resistance) return false
  const founding =
    separatist &&
    (!foreign ||
      r.legitimacy < 50 ||
      w.towns[w.realms[t.origin].capital]?.faith !== t.faith ||
      roll(w, t.id, 129) < 0.45)
  const next = founding ? establish(w, t, r) : w.realms[t.origin]
  const title = founding
    ? t.name + ' founds ' + next.name
    : next.capital === null
      ? 'The return of ' + next.name
      : t.name + ' breaks with ' + r.name
  const lead = t.shortage
    ? 'The granaries failed. '
    : mismatch
      ? 'The people followed ' + t.faith + ', while the court favored ' + seat.faith + '. '
      : ''
  const ref = record(
    w,
    t,
    founding ? 'founding' : 'revolt',
    title,
    lead +
      (founding
        ? next.government === 'Theocracy'
          ? t.priest.name + ' placed the new state under the care of its priests.'
          : 'The town elected delegates to govern its own affairs.'
        : 'After ' +
          (w.year - t.conquered) +
          ' years of foreign rule, the elders raised the colors of ' +
          next.name +
          '.'),
    t.shortage ?? (mismatch ? t.claim : null) ?? t.occupation,
    { to: next.id, person: r.leader },
  )
  transfer(w, t, next, ref)
  return true
}

function campaign(w, t, r) {
  const p = w.people[r.leader]
  const vengeance = p.grudge?.realm
  const chance =
    (r.trait === 'Conqueror' ? 0.035 : 0.011) +
    (t.might ? 0.145 : 0) +
    (t.shortage ? 0.04 : 0) +
    (p.ambition === 'Unite the marches' ? 0.013 : 0) +
    (vengeance != null ? 0.012 : 0)
  if (roll(w, t.id, 23) >= chance) return
  let target = null,
    strength = 0,
    rank = 0
  for (const i of t.near) {
    const n = w.towns[i],
      enemy = w.realms[n.realm]
    if (
      n.realm === r.id ||
      n.scar ||
      r.allies.includes(n.realm) ||
      r.ties[n.realm] > 0 ||
      p.friend === enemy.leader
    )
      continue
    const defense =
      n.pop * (n.capital ? 1.35 : 1) * (n.might ? 1.6 : 1) * (1 + enemy.allies.length * 0.15)
    const odds = (t.pop * (t.might ? 1.8 : 1) * (0.55 + roll(w, t.id, 60 + i))) / defense
    const priority = odds * (n.realm === vengeance ? 1.5 : 1)
    if (priority > rank) {
      target = n
      strength = odds
      rank = priority
    }
  }
  if (!target) return
  const n = target,
    rival = w.realms[n.realm]
  r.ties[rival.id] = rival.ties[r.id] = Math.max(-8, r.ties[rival.id] - 4)
  t.food = Math.floor(t.food * 0.65)
  t.pop = Math.max(1, Math.round(t.pop * (strength > 1 ? 0.98 : 0.95)))
  if (strength <= 1) {
    p.reputation = Math.max(-100, p.reputation - 2)
    return
  }
  const score = n.realm === vengeance
  const motive = t.might
    ? t.standard
    : score
      ? p.grudge
      : (n.shortage ??
        t.shortage ??
        n.infection ??
        n.disaster ??
        (r.trait === 'Conqueror' ? r.decree : null))
  if (t.might && t.standard) {
    const patron = w.gods[t.standard.god]
    for (const g of w.gods)
      if (g !== patron && !g.died && !patron.died && g.favorite === n.realm)
        g.relations[patron.id] = patron.relations[g.id] = Math.max(-3, g.relations[patron.id] - 1)
  }
  const ref = record(
    w,
    n,
    'war',
    n.name + ' falls to ' + r.name,
    p.name +
      ' of House ' +
      p.house +
      ' took ' +
      n.name +
      ' from ' +
      rival.name +
      '. ' +
      (score
        ? 'The house had kept the loss of year ' + p.grudge.year + ' in memory.'
        : 'The campaign began in ' + t.name + '.'),
    motive,
    { other: t.id, to: t.realm, person: p.id },
  )
  transfer(w, n, r, ref)
}

export function politics(w) {
  for (const r of w.realms) {
    for (let i = 0; i < r.id; i++) {
      const relation = r.ties[i]
      if (relation && roll(w, r.id, 51 + i) < 0.11)
        r.ties[i] = w.realms[i].ties[r.id] = relation - Math.sign(relation)
    }
    if (r.capital !== null) govern(w, r)
  }
  for (const t of w.towns) {
    const r = w.realms[t.realm]
    if (!resist(w, t, r) && !t.scar) campaign(w, t, r)
  }
  for (const t of w.towns) if (t.might) t.might--
  const serving = new Set(w.realms.flatMap((r) => [r.leader, r.heir]))
  const kin = new Set()
  for (const id of serving) {
    let parent = w.people[id]?.parent
    for (let depth = 0; depth < 3 && parent != null; depth++) {
      kin.add(parent)
      parent = w.people[parent]?.parent
    }
  }
  for (const p of Object.values(w.people)) {
    if (serving.has(p.id)) continue
    if (p.died === null && w.year - p.born >= 68 + Math.floor(roll(w, p.id, 150) * 14)) p.died = w.year
    if (p.died !== null && w.year - p.died > 24 && !kin.has(p.id)) delete w.people[p.id]
  }
}
