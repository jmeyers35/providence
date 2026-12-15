import { record, roll } from './chronicle.js'
import { blend, tradition, interpret } from './religion.js'
import { plan } from './strategy.js'

const domains = {
  Harvest: ['First fruits', 'Restore the fields and add a quarter of a year of grain.', 'Hospitality'],
  Dominion: [
    'Oath of stone',
    'Bind the frontier to its ruler and fortify it for four years.',
    'Covenant',
  ],
  Wisdom: [
    'The open school',
    'Send a farming discovery to this town and its least learned neighbor.',
    'Witness',
  ],
  Tides: [
    'The silver shoal',
    'Feed the town and its two closest neighbors from a great shoal.',
    'Fallow',
  ],
  Hearth: ['The unbroken flame', 'End fever and provide food through a lean winter.', 'Sanctuary'],
  Night: [
    'The long forgetting',
    'Lift occupation penalties and calm resistance to the court.',
    'Penance',
  ],
}
const tempers = ['Merciful', 'Proud', 'Curious', 'Patient', 'Cunning', 'Jealous']
const drives = [
  'Answer the forgotten before the powerful',
  'Punish those who take credit for your signs',
  'Favor the smallest realm that keeps faith',
  'Gather worship through mercy',
  'Protect your chosen mortal above any throne',
  'Break promises when your favorite is threatened',
]
const starts =
  'Vel Oth Aur Serr Nal Cer Mir Va Is Esh Dae Nor Oru Cas Aer Hal Aster Tal Rha Il An Lys Xel Nes Zur Mar Sai Ryn'.split(
    ' ',
  )
const endings =
  'enne on ael iel ia ys es os ira eth ren ara in el is ith une ion an eis ora ava esh ias oen as'.split(
    ' ',
  )
const alive = (w) => w.gods.filter((g) => !g.died)
function worship(w) {
  const counts = w.gods.map(() => 0)
  for (const t of w.towns)
    for (const [name, share] of Object.entries(t.beliefs)) {
      const id = w.faiths[name]?.patron
      if (id != null) counts[id] += share * t.pop
    }
  for (const g of alive(w)) g.followers = Math.round(counts[g.id])
}
function define(g, uid, temper, born, source) {
  const [signature, gift] = domains[g.domain]
  Object.assign(g, {
    uid,
    temper,
    born,
    source,
    signature,
    gift,
    died: null,
    vitality: 100,
    followers: 0,
    origin: null,
  })
}
export function initOracle(w) {
  const interval = w.rules.interval || 6
  const next = w.year + interval - (w.year % interval) + 1
  w.oracle = {
    since: w.year,
    next,
    departed: [],
    births: 0,
    last: (Math.floor(w.year / interval) + 2) % 3,
  }
  for (const g of w.gods) define(g, g.id, tempers[g.id], 0, 'founder')
  worship(w)
}
export function nextGod(w) {
  for (let i = 1; i <= w.gods.length; i++) {
    const g = w.gods[(w.oracle.last + i) % w.gods.length]
    if (!g.died) return g
  }
}
export function recovery(w, g) {
  const share = g.followers / w.towns.reduce((n, t) => n + t.pop, 0)
  return share < 0.008 ? 2 : share < 0.08 ? 3 : 4
}
function options(w, values, channel) {
  const offset = Math.floor(roll(w, w.oracle.births, channel) * values.length)
  return [...values.slice(offset), ...values.slice(0, offset)]
}
export function consult(w) {
  const found = alive(w)
  const taken = new Set([
    ...Object.keys(w.faiths),
    ...w.gods.map((g) => g.name),
    ...w.oracle.departed.map((g) => g.name),
    ...w.towns.map((t) => t.name),
  ])
  const names = []
  for (const a of options(w, starts, 4490)) {
    const b = endings[Math.floor(roll(w, starts.indexOf(a), 4491) * endings.length)]
    if (!taken.has(a + b)) names.push(a + b)
  }
  const ranks = w.towns
    .map((t) => ({
      id: t.id,
      need:
        roll(w, t.id, 4520) +
        Number(!!t.shortage) +
        Number(!!t.plague) +
        Number(!!t.temple?.prayer) +
        Number(!!t.market.debt),
    }))
    .sort((a, b) => b.need - a.need)
    .slice(0, 4)
  const vacant = Object.keys(domains).filter((d) => !found.some((g) => g.domain === d))
  const spec = {
    name: names.slice(0, 9),
    temper: options(w, tempers, 4493),
    domain: options(w, vacant, 4494),
    drive: options(w, drives, 4495),
  }
  const actions = ranks.map(({ id }) => {
    const t = w.towns[id]
    return {
      kind: 'birth',
      target: id,
      effect:
        t.name +
        ' worships ' +
        t.faith +
        ', ' +
        (t.temple?.prayer?.text ?? (t.plague ? 'ill' : t.shortage ? 'hungry' : 'seeking a patron')),
    }
  })
  const prompt =
    'Year ' +
    (w.year + 1) +
    '. Living gods: ' +
    found.map((g) => g.name + ' of ' + g.domain + ', ' + g.temper).join(', ') +
    '. Last death: ' +
    (w.oracle.departed.at(-1)?.name ?? 'none') +
    '. Recent events: ' +
    w.events
      .slice(-4)
      .map((e) => e.title)
      .join('. ')
  return { god: -1, oracle: spec, prompt, actions }
}
export function validateBirth(c, d) {
  return (
    !!d &&
    d.god === -1 &&
    d.kind === 'birth' &&
    c.actions.some((a) => a.target === d.target) &&
    Object.entries(c.oracle).every(([k, values]) => values.includes(d[k]))
  )
}
export function cleanBirth(d) {
  const { name, temper, drive, domain, target } = d
  const portrait =
    typeof d.portrait === 'string' && /^[A-Za-z][A-Za-z ,.'’!?-]{10,139}$/.test(d.portrait)
      ? d.portrait
      : ''
  return { god: -1, kind: 'birth', name, temper, drive, domain, target, portrait }
}
export function birth(w, c, d) {
  const external = validateBirth(c, d)
  const { name, domain, temper, drive, target } = external
    ? d
    : {
        ...Object.fromEntries(Object.entries(c.oracle).map(([k, v]) => [k, v[0]])),
        target: c.actions[0].target,
      }
  const t = w.towns[target],
    o = w.oracle
  const prior =
    w.gods.length < 12 ? null : w.gods.filter((x) => x.died).sort((a, b) => a.died - b.died)[0]
  const id = prior?.id ?? w.gods.length
  if (prior) {
    for (const f of Object.values(w.faiths))
      if (f.patron === id) {
        f.patron = null
        f.lostPatron = prior.name
      }
    for (const town of w.towns) {
      if (town.claim?.god === id) {
        town.claim.godName = prior.name
        town.claim.god = null
      }
      if (town.omen?.god === id) town.omen = null
      if (town.standard?.god === id) town.standard = null
    }
  }
  for (const other of w.gods) other.relations[id] = 0
  const g = {
    id,
    name,
    domain,
    intent: drive + '.',
    power: 5,
    favorite: t.realm,
    memory: [],
    relations: Array(Math.max(id + 1, w.gods.length)).fill(0),
    vows: [],
    attitudes: {},
    nextOffer: w.year,
  }
  define(g, ++o.births + 2, temper, w.year, external ? 'model' : 'instinct')
  g.portrait = external ? cleanBirth(d).portrait : ''
  w.gods[id] = g
  const ref = record(
    w,
    t,
    'birth',
    name + ' awakens in ' + t.name,
    'The Oracle named a ' +
      temper.toLowerCase() +
      ' god of ' +
      domain +
      '. “' +
      drive +
      '.” ' +
      name +
      ' bears the gift of ' +
      g.signature +
      '.' +
      (g.portrait ? ' ' + g.portrait : ''),
    t.shortage ?? t.infection ?? t.disaster ?? null,
    { god: id, uid: g.uid, source: g.source, faith: g.name },
  )
  g.origin = ref
  w.faiths[name] = {
    ...tradition(name, domains[domain][2], 'The First Song of ' + name, drive + '.', id),
    founded: w.year,
    seat: t.id,
    origin: ref,
    founder: 'The Oracle',
  }
  blend(w, t, { [name]: 1 }, 0.18, 'The first witnesses spread the new name.', ref)
  g.plan = plan(w, g)
  o.next = w.year + 72
  return g
}

export function signatureBid(w, g, bids) {
  if (g.power < 4) return
  for (const t of w.towns) {
    const court = w.realms[t.realm]
    const need = {
      Harvest: t.stress + Number(!!t.shortage) + 1 - t.soil,
      Dominion: 1 - court.legitimacy / 100 + Number(t.origin !== t.realm),
      Wisdom: t.tech < 5 ? 1 : 0,
      Tides: Number(t.food < t.pop * 0.1) + Number(!!t.shortage),
      Hearth: 2 * Number(!!t.plague) + Number(!!t.shortage),
      Night: Number(t.scar > 0) + t.identity / 100,
    }[g.domain]
    if ((g.domain === 'Wisdom' && t.tech >= 5) || (g.domain === 'Night' && need < 0.1)) continue
    const score =
      roll(w, t.id, 4500) * 2.5 +
      need * 2 +
      (t.id === g.plan.site ? 1 : 0) +
      (g.favorite === t.realm ? 0.7 : 0)
    bids.push({ target: t.id, kind: 'gift', cost: 4, effect: g.signature + '. ' + g.gift, score })
  }
}
export function gift(w, g, t, a, speech, source) {
  const court = w.realms[t.realm]
  const ref = record(
    w,
    t,
    'miracle',
    g.name + ' bestows ' + g.signature + ' on ' + t.name,
    '“' + speech + '” ' + g.gift,
    t.shortage ?? t.disaster ?? t.infection ?? t.occupation,
    { god: g.id, kind: 'gift', speech, source },
  )
  const neighbors = t.near.map((i) => w.towns[i])
  switch (g.domain) {
    case 'Harvest':
      t.soil = Math.min(1, t.soil + 0.18)
      t.food += Math.round(t.pop * 0.25)
      break
    case 'Hearth':
      t.plague = 0
      t.infection = null
      t.food += Math.round(t.pop * 0.36)
      break
    case 'Dominion':
      t.identity = Math.max(0, t.identity - 20)
      t.might = Math.max(4, t.might)
      t.standard = { ...ref, god: g.id }
      court.legitimacy = Math.min(100, court.legitimacy + 9)
      break
    case 'Tides':
      for (const s of [t, ...neighbors.slice(0, 2)]) s.food += Math.round(s.pop * 0.16)
      break
    case 'Wisdom':
      for (const s of [t, neighbors.sort((a, b) => a.tech - b.tech)[0]])
        if (s && s.tech < 5) {
          s.study = 1
          s.omen = { ...ref, kind: 'gift', god: g.id }
        }
      break
    case 'Night':
      t.scar = 0
      t.identity = Math.max(0, t.identity - 48)
      if (t.origin !== t.realm) {
        const a = w.realms[t.origin]
        court.ties[a.id] = a.ties[court.id] = Math.min(8, court.ties[a.id] + 3)
      }
      break
  }
  t.omen = { ...ref, kind: 'gift', god: g.id }
  interpret(w, t, g, ref)
  return ref
}
function die(w, g, t) {
  const o = w.oracle
  g.died = w.year
  g.power = 0
  const pact = w.pacts.find((p) => p.from === g.id || p.to === g.id)
  if (pact) {
    if (pact.grain) w.towns[pact.site].food += pact.grain
    w.pacts.splice(w.pacts.indexOf(pact), 1)
  }
  const ref = record(
    w,
    t,
    'death',
    'The last breath of ' + g.name,
    'After ' +
      (w.year - g.born) +
      ' years, ' +
      g.name +
      ' fell silent. ' +
      g.followers +
      ' worshippers remained across the faiths. Their rites endure.' +
      (pact ? ' The granary oath ended and any stores passed to ' + w.towns[pact.site].name + '.' : ''),
    g.warning ?? g.origin,
    { god: g.id, uid: g.uid, faith: g.name },
  )
  o.departed.push({
    ...ref,
    name: g.name,
    domain: g.domain,
    born: g.born,
    died: g.died,
    followers: g.followers,
  })
  if (o.departed.length > 12) o.departed.shift()
  if (!alive(w).length) o.next = w.year + 1
}

export function divineYear(w) {
  worship(w)
  const total = w.towns.reduce((n, t) => n + t.pop, 0)
  for (const g of alive(w)) {
    const years = w.year - Math.max(g.born, w.oracle.since)
    if (years <= 36 || w.rules.immortal) continue
    const support = g.followers / total
    const age = Math.max(0, years - 165) / 400
    const risk = (w.rules.fading ?? 1) * (0.68 + age)
    const renewal = Math.min(1.7, Math.sqrt(support * 34))
    g.vitality = Math.round(Math.max(0, Math.min(100, g.vitality - risk + renewal)) * 100) / 100
    const t = w.towns[g.plan?.site ?? 0]
    if (g.vitality <= 25 && !g.warning) {
      g.warning = record(
        w,
        t,
        'fading',
        g.name + ' grows faint',
        'Only ' +
          g.followers +
          ' people sustain ' +
          g.name +
          ' after ' +
          years +
          ' years. More worship could slow the decline.',
        g.origin,
        { god: g.id },
      )
    }
    if (g.vitality === 0) die(w, g, t)
  }
  if (w.year >= w.oracle.next && alive(w).length >= 6) w.oracle.next = w.year + 12
}
