import { record, roll } from './chronicle.js'

const customs = {
  Hospitality: [
    'Break bread with strangers before you ask their names.',
    'Grain relief wins more converts.',
  ],
  Fallow: ['Leave the last furrow for the sleeping earth.', 'Farmers restore soil faster.'],
  Witness: [
    'Keep the oldest testimony and question the last.',
    'Priests more often recognize the god behind a sign.',
  ],
  Covenant: [
    'Call no oath sacred until the court has heard it too.',
    'Shared worship at court lends the ruler legitimacy.',
  ],
  Sanctuary: [
    'Hang a new bell for every household that has fled.',
    'Refugees find a more receptive audience for their faith.',
  ],
  Penance: ['A temple without dissent has grown deaf.', 'An unpopular keeper yields office sooner.'],
}

const canon = {
  'The Pale Stag': [
    'Fallow',
    'The White Wood',
    'They saw antlers in the hedgerow where the plough had stopped.',
  ],
  'Mother of Wells': ['Hospitality', 'Songs of the Deep Jar', 'The first cup belongs to the traveler.'],
  'The Salt Choir': [
    'Penance',
    'Hymns for Low Tide',
    'Each voice must answer another, as the tide answers the shore.',
  ],
  'The Ember Sun': [
    'Covenant',
    'The Oath of Dawn',
    'The ruler must kneel before the fire as the poorest do.',
  ],
  'The Seven Lamps': ['Witness', 'The Seventh Wick', 'Six saw the light. One went to find who lit it.'],
  'The Willow Veil': [
    'Sanctuary',
    'The Book of Boughs',
    'A willow grows wherever its broken branch finds water.',
  ],
  'The Copper Moon': [
    'Covenant',
    'The Copper Tablets',
    'Let the moon see both hands when an oath is sworn.',
  ],
  Eira: ['Hospitality', 'The Sowing Prayer', 'Leave a sheaf by the door in case a neighbor comes.'],
  Vael: ['Covenant', 'Verses of the Standard', 'No banner will outlive the promise beneath it.'],
  Ione: ['Witness', 'The Primer of Stones', 'Write what you saw before you ask what it meant.'],
}

export function tradition(name, doctrine, book, verse, patron) {
  const [tenet, effect] = customs[doctrine]
  return {
    name,
    doctrine,
    tenet,
    effect,
    book,
    verse,
    patron,
    parent: null,
    founder: null,
    founded: null,
    seat: null,
    origin: null,
  }
}

const names =
  'Hesa Idis Suri Agan Anet Tova Evin Timo Elin Ansel Tavi Omri Ilya Sion Abel Brin Mali Leto'.split(' ')
const surnames =
  'Vine Fallow Cobb Salt Vale Sedge Harth Snow Crow Flint Bracken Fern Barley Marr Gorse Rush Birch Holt'.split(
    ' ',
  )
function cleric(w, t, channel) {
  const pick = (pool, k) => pool[Math.floor(roll(w, t.id, k) * pool.length)]
  const name = pick(names, channel) + ' ' + pick(surnames, channel + 1)
  return name === t.priest?.name || name === t.prophecy?.name ? name + ' of ' + t.name : name
}

function appoint(w, t) {
  const name = cleric(w, t, 701)
  t.priest = { name, faith: t.faith, since: w.year, authority: 50, office: 'Keeper' }
}

export function initFaith(w) {
  w.faiths = {}
  for (const [name, [doctrine, book, verse]] of Object.entries(canon)) {
    const patron = w.gods.find((g) => g.name === name)?.id ?? null
    w.faiths[name] = tradition(name, doctrine, book, verse, patron)
  }
  for (const t of w.towns) {
    t.beliefs = { [t.faith]: 1 }
    appoint(w, t)
    t.claim =
      t.omen && t.shrine
        ? {
            id: t.omen.id,
            year: t.omen.year,
            god: t.omen.god,
            credit: t.shrine,
            rival: null,
            priest: 'Earlier keepers',
            challenger: null,
            disputed: false,
          }
        : null
    t.prophecy = null
    t.orders = {}
    t.arrivals = []
  }
}

// A fraction of households adopts the incoming mix. Fold tiny minorities into
// the plurality so centuries of trade do not leave thousands of fractional sects.
export function blend(w, t, mix, share, reason, cause) {
  if (share <= 0) return
  const weights = {}
  for (const [name, value] of Object.entries(t.beliefs)) weights[name] = value * (1 - share)
  for (const [name, value] of Object.entries(mix)) weights[name] = (weights[name] ?? 0) + value * share
  const ranked = Object.entries(weights).sort((a, b) => b[1] - a[1])
  const winner = ranked[0][0]
  let left = 100000
  const beliefs = { [winner]: 0 }
  for (const [faith, part] of ranked.slice(1, 6)) {
    const count = Math.floor(part * 100000)
    if (count < 250) break
    beliefs[faith] = count / 100000
    left -= count
  }
  beliefs[winner] = left / 100000
  t.beliefs = beliefs
  if (t.faith === winner) return
  const old = t.faith
  t.faith = winner
  t.priest.authority = Math.max(0, t.priest.authority - 12)
  record(
    w,
    t,
    'faith',
    t.name + ' turns to ' + winner,
    reason +
      ' ' +
      winner +
      ' overtook ' +
      old +
      ' with ' +
      Math.round(beliefs[winner] * 100) +
      '% of households.',
    cause,
    { faith: winner, previous: old },
  )
}

export function spread(w, donor, t, sent) {
  if (sent < 0.035 * t.pop) return
  const customary = w.faiths[donor.faith].doctrine === 'Hospitality'
  const influence = Math.min(0.16, (sent / t.pop) * (customary ? 0.46 : 0.29))
  blend(
    w,
    t,
    donor.beliefs,
    influence,
    'The grain bearers of ' + donor.name + ' shared their prayers with hungry families.',
    t.relief ?? t.disaster ?? t.shortage,
  )
}

export function migrateFaith(w, t, refuge, leaving) {
  refuge.arrivals.push({
    from: t.id,
    mix: t.beliefs,
    count: leaving,
    cause: t.shortage ?? t.infection ?? t.disaster,
  })
}

// Mix the incoming households after every town has finished losing people.
// Otherwise a migrant could bring a new rite to a second town in the same year.
function receive(w, t) {
  const groups = t.arrivals
  if (!groups.length) return
  const mix = {}
  let total = 0
  const largest = groups.reduce((a, b) => (a.count > b.count ? a : b))
  for (const group of groups) {
    total += group.count
    for (const [faith, fraction] of Object.entries(group.mix)) {
      mix[faith] = (mix[faith] ?? 0) + fraction * group.count
    }
  }
  for (const faith of Object.keys(mix)) mix[faith] /= total
  const support = w.faiths[t.faith].doctrine === 'Sanctuary' ? 1.35 : 1
  blend(
    w,
    t,
    mix,
    Math.min(1, (total * support) / t.pop),
    'Families fleeing ' + w.towns[largest.from].name + ' brought their household rites.',
    largest.cause,
  )
  t.arrivals = []
}

function predict(w, t, rival, ref) {
  const claim = t.claim
  if (t.prophecy || rival === claim.credit) return
  const name = cleric(w, t, 704)
  const due = w.year + 3
  const full = t.food * 6 < t.pop
  const court = w.realms[t.realm]
  const watch = t.omen?.kind === 'banner' ? { realm: t.realm, leader: court.leader } : null
  const prediction = watch
    ? 'In year ' + due + ', ' + court.ruler + ' will still rule ' + t.name + '.'
    : 'In year ' +
      due +
      ', ' +
      t.name +
      ' will have ' +
      (full ? 'at least' : 'less than') +
      ' two months of grain.'
  const event = record(
    w,
    t,
    'prophecy',
    name + ' challenges the shrine of ' + t.name,
    '“' +
      prediction +
      '” ' +
      name +
      ' attributes the sign to ' +
      rival +
      '. The shrine names ' +
      claim.credit +
      '.',
    ref,
    { faith: rival },
  )
  t.prophecy = {
    ...event,
    name,
    due,
    prediction,
    faith: rival,
    watch,
    full,
    parent: claim.credit,
    priest: claim.priest,
  }
  claim.rival = rival
  claim.challenger = name
  blend(w, t, { [rival]: 1 }, 0.15, name + ' gathered dissenters at the granary.', event)
}

export function interpret(w, t, g, omen) {
  const p = t.priest
  const court = w.realms[t.realm]
  const temple = p.faith
  const official = court.government === 'Theocracy' && temple === w.towns[court.capital].faith
  const recognition =
    0.53 +
    (w.faiths[temple].doctrine === 'Witness' ? 0.2 : 0) +
    (t.beliefs[g.name] ?? 0) * 0.28 -
    p.authority / 400 -
    (official ? 0.14 : 0)
  const credit = roll(w, t.id, 705) < recognition ? g.name : temple
  const rival =
    credit !== g.name
      ? g.name
      : temple !== credit
        ? temple
        : Object.keys(t.beliefs).find((f) => f !== credit)
  t.shrine = credit
  t.claim = { ...omen, god: g.id, credit, priest: p.name, rival: null, challenger: null, disputed: false }
  const act = w.events.at(-1)
  if (act?.id === omen.id) {
    act.text += ' ' + p.name + ' credits ' + credit + '.'
    act.credit = credit
  }
  if (credit !== temple) p.authority = Math.max(0, p.authority - 15)
  const cursed = t.omen?.kind === 'curse'
  const faith = cursed && rival ? rival : credit
  const reason = cursed
    ? 'The dry fields shook the confidence of the faithful.'
    : p.name + ' named the source of the sign.'
  blend(w, t, { [faith]: 1 }, cursed ? 0.22 : 0.32, reason, omen)
  if (rival && roll(w, t.id, 706) < 0.43 + (t.beliefs[rival] ?? 0) * 0.5) predict(w, t, rival, omen)
}

export function claimFaith(w, t, g, ref) {
  const c = t.claim
  const prior = c.credit
  c.disputed = true
  c.original = prior
  c.credit = t.shrine = g.name
  c.rival = prior
  c.challenger = g.name
  t.priest.authority = Math.max(0, t.priest.authority - 18)
  blend(w, t, { [g.name]: 1 }, 0.37, g.name + ' contested the priests’ account.', ref)
  if (!t.prophecy && prior !== g.name) predict(w, t, prior, ref)
}

const styles = ['Witnesses', 'Sisters', 'Bellkeepers', 'Readers', 'Pilgrims', 'Scribes']
function judgeProphecy(w, t) {
  const q = t.prophecy
  t.prophecy = null
  const months = (12 * t.food) / t.pop
  const court = w.realms[t.realm]
  const correct = q.watch
    ? q.watch.realm === t.realm && q.watch.leader === court.leader
    : months >= 2 === q.full
  const verdict = q.watch
    ? court.ruler + ' ruled ' + t.name + '.'
    : months < 0.1
      ? t.name + ' had no grain to spare.'
      : t.name + ' had ' + Math.floor(months * 10) / 10 + ' months of grain.'
  if (!correct) {
    t.priest.authority = Math.min(100, t.priest.authority + 14)
    const ref = record(
      w,
      t,
      'prophecy',
      q.name + ' recants in ' + t.name,
      verdict + ' The failed prediction brought families back to ' + q.parent + '.',
      q,
      { faith: q.parent },
    )
    blend(w, t, { [q.parent]: 1 }, 0.13, 'The old priesthood regained its audience.', ref)
    return
  }
  // An accurate prediction still needs two congregations to produce a schism.
  const split = (t.beliefs[q.parent] ?? 0) >= 0.2 && (t.beliefs[q.faith] ?? 0) >= 0.11
  if (!split) {
    const ref = record(
      w,
      t,
      'prophecy',
      t.name + ' receives a prophet',
      verdict + ' The people named ' + q.name + ' a prophet of ' + q.faith + '.',
      q,
      { faith: q.faith },
    )
    blend(w, t, { [q.faith]: 1 }, 0.34, 'The prediction came true.', ref)
    t.priest = { name: q.name, faith: q.faith, office: 'Prophet', authority: 72, since: w.year }
    return
  }
  const choices = Object.keys(customs).filter((d) => d !== w.faiths[q.parent].doctrine)
  const need = q.watch
    ? 'Covenant'
    : t.shortage
      ? 'Hospitality'
      : t.soil < 0.9
        ? 'Fallow'
        : t.priest.authority < 40
          ? 'Penance'
          : t.occupation
            ? 'Sanctuary'
            : 'Witness'
  const doctrine = choices.includes(need)
    ? need
    : choices[Math.floor(roll(w, t.id, 710) * choices.length)]
  const title = styles[Math.floor(roll(w, t.id, 711) * styles.length)] + ' of ' + t.name
  const serial = (t.orders[title] = (t.orders[title] ?? 0) + 1)
  const name = serial === 1 ? title : title + ' (' + w.year + ')'
  const book = 'The Testimony of ' + q.name
  const verse =
    (q.watch ? 'When the banner held at ' : 'When the grain was weighed at ') +
    t.name +
    ', we knew the voice of ' +
    q.faith +
    '.'
  const branch = tradition(name, doctrine, book, verse, w.faiths[q.faith].patron)
  const origin = record(
    w,
    t,
    'schism',
    t.name + ' divides over the sign',
    verdict +
      ' ' +
      q.name +
      ' founded ' +
      name +
      ' after the priests of ' +
      q.parent +
      ' condemned the teaching as heresy. ' +
      branch.tenet,
    q,
    { faith: name, previous: q.parent },
  )
  w.faiths[name] = { ...branch, parent: q.parent, founder: q.name, founded: w.year, seat: t.id, origin }
  const support = 0.31 + 0.24 * t.beliefs[q.faith] + (100 - t.priest.authority) / 500
  blend(w, t, { [name]: 1 }, support, 'The new scripture won a hearing.', origin)
  t.priest = { name: q.name, faith: name, office: 'Prophet', authority: 70, since: w.year }
  court.legitimacy = Math.max(0, court.legitimacy - (court.government === 'Theocracy' ? 12 : 5))
}

function ministry(w, t) {
  if (t.prophecy?.due === w.year) judgeProphecy(w, t)
  const p = t.priest
  const share = t.beliefs[p.faith] ?? 0
  const difficulty = t.shortage || t.stress || t.plague
  p.authority = Math.max(0, Math.min(100, p.authority + (difficulty ? -7 : share >= 0.45 ? 1 : -2)))
  const tenure = w.year - p.since
  const limit = w.faiths[p.faith].doctrine === 'Penance' ? 36 : 17
  if (tenure > 40 || p.authority <= limit || (tenure >= 14 && roll(w, t.id, 712) < 0.065)) appoint(w, t)
  const r = w.realms[t.realm]
  const rule = w.faiths[t.faith].doctrine
  if (rule === 'Fallow') t.soil = Math.min(1, t.soil + 0.004 * t.beliefs[t.faith])
  if (
    rule === 'Covenant' &&
    w.towns[r.capital].faith === t.faith &&
    t.priest.authority >= 60 &&
    roll(w, t.id, 713) < 0.28
  ) {
    r.legitimacy = Math.min(100, r.legitimacy + 1)
  }
  if (t.priest.authority >= 65 && Object.keys(t.beliefs).length > 1 && roll(w, t.id, 714) < 0.2) {
    blend(
      w,
      t,
      { [t.priest.faith]: 1 },
      0.04,
      'The shrine of ' + t.priest.name + ' drew new worshippers.',
      null,
    )
  }
}

export function faithYear(w) {
  for (const t of w.towns) {
    receive(w, t)
    ministry(w, t)
  }
  // Keep the canonical rites and every living congregation. The archive retains
  // the testimony of defunct branches through their founding events and snapshots.
  if (w.year % 24 !== 0) return
  const held = new Set(Object.keys(canon))
  if (w.oracle) for (const g of w.gods) if (!g.died) held.add(g.name)
  for (const t of w.towns) {
    for (const faith of Object.keys(t.beliefs)) held.add(faith)
    held.add(t.priest.faith)
    held.add(t.claim?.credit)
    held.add(t.claim?.original)
    held.add(t.claim?.rival)
    held.add(t.prophecy?.parent)
    held.add(t.prophecy?.faith)
  }
  for (const faith of Object.keys(w.faiths)) if (!held.has(faith)) delete w.faiths[faith]
}
