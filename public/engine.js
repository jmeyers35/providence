import { kernel, seasonSize } from './kernel.js'
import {
  initOracle,
  consult,
  validateBirth,
  birth,
  divineYear,
  signatureBid,
  gift,
  recovery,
  nextGod,
} from './oracle.js'
import { initSoul, voiceAct, voiceBids, voicePrompt, voicesYear, hear, voiceLine } from './voices.js'
import { initTemples, templeAct, templeBids, templePrompt, templeYear, answer } from './temples.js'
import { initMarkets, produce, clearMarkets } from './economy.js'
import { roll, record } from './chronicle.js'
import { initFaith, interpret, spread, migrateFaith, faithYear } from './religion.js'
import { initCourts, politics as courtPolitics, courtTrade } from './courts.js'
import {
  initStrategy,
  strategize,
  strategyPrompt,
  special,
  sayings as pronouncements,
  council,
  strategyYear,
} from './strategy.js'
import { generate } from './terrain.js'

const countries = ['Avelon', 'Veyra', 'Kelmar', 'Thalos', 'Orinth', 'Selka', 'Doran']
const colors = ['#a44937', '#45715a', '#426196', '#af702a', '#715189', '#258186', '#9a4266']
const places =
  'Arden Nera Voss Ilia Durn Belis Mirea Fen Aras Solun Rill Aster Orva Kyra Dorin Tern Yorren Esra Vale Edra Cael Mares Lorn Mero'.split(
    ' ',
  )
const faiths = [
  'The Pale Stag',
  'Mother of Wells',
  'The Salt Choir',
  'The Ember Sun',
  'The Seven Lamps',
  'The Willow Veil',
  'The Copper Moon',
]
const names =
  'Ara Beren Cassia Della Eren Fenn Garo Hale Ira Joen Keth Lina Mara Naren Orsa Pere Quinn Roen Sela Tari Ulan Vala Wyn Yara Zale'.split(
    ' ',
  )
const houses =
  'Mist Thorn Bell Oak Reed Linden Heron Grey Moss Amber Stone Rook Vale Hart Lark Crane'.split(' ')
const crafts = ['raised granaries', 'crop rotation', 'stone sluices', 'seed libraries', 'terrace farms']
const pantheon = [
  ['Eira', 'Harvest', 'Feed those who would be forgotten. End hunger before the next winter.'],
  ['Vael', 'Dominion', 'Help a favored house rule its neighbors. Answer humiliation with conquest.'],
  ['Ione', 'Wisdom', 'Keep fragile knowledge alive. Teach the towns that other gods neglect.'],
]

// Unmarked states use the original rules forever, including the recorded Inkling trial.
// A single snapshot marks the first year with people, congregations and divine plans.
export function upgrade(w) {
  if (w.version === 2) return w
  if (w.version !== undefined) throw Error('Unknown world version')
  w.version = 2
  w.epoch = w.year
  initFaith(w)
  initCourts(w)
  initStrategy(w)
  return w
}

export function industrialize(w) {
  upgrade(w)
  if (!w.economy) initMarkets(w)
  return w
}

export function awaken(w) {
  industrialize(w)
  if (!w.oracle) {
    initOracle(w)
    for (const g of w.gods) initSoul(w, g)
    initTemples(w)
  }
  return w
}
function crown(w, id) {
  const pick = (pool, n) => pool[Math.floor(roll(w, id, n) * pool.length)]
  return {
    ruler: pick(names, 31),
    dynasty: pick(houses, 32),
    accession: w.year,
    trait: pick(['Scholar', 'Merchant', 'Conqueror', 'Steward'], 33),
  }
}

function distance(a, b) {
  return ((a.x - b.x) * 1.32) ** 2 + (a.y - b.y) ** 2
}

export function create(seed, options = {}) {
  const w = {
    seed,
    year: 0,
    serial: 0,
    events: [],
    routes: [],
    rules: { count: 24, trade: true, interval: 6, resistance: 0.45, ...options },
  }
  const sites = generate(seed).sites.slice(0, w.rules.count)
  const capitals = sites.slice(0, countries.length)
  w.realms = countries.map((name, id) => ({
    id,
    name,
    color: colors[id],
    capital: id,
    ...crown(w, id),
    lineage: [],
    ties: countries.map((_, j) => (j === id ? 1 : 0)),
  }))
  const offset = Math.floor(roll(w, 0, 8) * places.length)
  w.towns = sites.map((site, id) => {
    const byDistance = (a, b) => distance(a, site) - distance(b, site)
    const realm = capitals.indexOf([...capitals].sort(byDistance)[0])
    const near = [...sites]
      .sort(byDistance)
      .slice(1, 5)
      .map((s) => sites.indexOf(s))
    const base = Math.round((site.quality * 4200 * 24) / sites.length)
    const pop = Math.round(base * (0.35 + 0.48 * roll(w, id, 1)))
    return {
      id,
      name: places[(id + offset) % places.length],
      realm,
      origin: realm,
      capital: id === realm,
      quality: site.quality,
      base,
      near,
      pop,
      food: Math.round(pop * 0.26),
      soil: 1,
      tech: 0,
      faith: faiths[realm],
      shrine: '',
      plague: 0,
      stress: 0,
      ward: 0,
      might: 0,
      study: 0,
      conquered: 0,
      scar: 0,
      shortage: null,
      occupation: null,
      omen: null,
      disaster: null,
    }
  })
  w.gods = pantheon.map(([name, domain, intent], id) => ({
    id,
    name,
    domain,
    intent,
    power: 5,
    favorite: Math.floor(roll(w, id, 9) * countries.length),
    memory: [],
    relations: pantheon.map(() => 0),
  }))
  return w
}

const powers = {
  rain: [3, 'rain for three seasons', 'I will fill the wells while the earth still drinks.'],
  banner: [4, 'six years of military advantage', 'Carry my colors to the next valley.'],
  teach: [3, 'an advance in farming', 'Let each child learn the reckoning of seeds.'],
  curse: [4, 'three years of drought', 'Let the fields remember what the court forgot.'],
  wait: [0, 'save power', 'I shall keep my silence this year.'],
}

export function choices(w) {
  if (
    w.oracle &&
    w.year + 1 >= w.oracle.next &&
    w.gods.filter((g) => !g.died).length < 6 &&
    w.rules.interval
  )
    return [consult(w)]
  const turn = (w.year + 1) / w.rules.interval
  if (!Number.isInteger(turn)) return []
  const g = w.oracle ? nextGod(w) : w.gods[(turn - 1) % w.gods.length]
  if (!g) return []
  const bids = []
  for (const t of w.towns) {
    const kin = t.realm === g.favorite ? 1 : 0
    const ally = t.omen ? g.relations[t.omen.god] : 0
    const hunger = t.stress + (t.shortage ? 1 : 0) + 1 - t.food / t.pop
    const frontier = t.near.some((i) => w.towns[i].realm !== t.realm)
    const ambition = frontier && !t.might
    const merit = roll(w, t.id, 44) * 0.5
    const candidates = [
      ['rain', !t.ward && hunger * (g.domain === 'Harvest' ? 2 : 0.6) + kin + ally * 0.1],
      ['banner', ambition && (g.domain === 'Dominion' ? 4 : 0) + kin * 1.8 + ally * 0.2],
      ['teach', t.tech < crafts.length && (g.domain === 'Wisdom' ? 3 : 0) + (5 - t.tech) * 0.3 + kin],
      ['curse', !t.stress && !kin && (g.domain === 'Dominion' ? 2 : 0) - ally * 0.5 + Number(frontier)],
    ]
    for (const [kind, score] of candidates) {
      const [cost, effect] = powers[kind]
      if (score !== false && g.power >= cost)
        bids.push({ kind, target: t.id, cost, effect, score: score + merit })
    }
  }
  if (w.version === 2) strategize(w, g, bids)
  if (w.oracle) {
    signatureBid(w, g, bids)
    templeBids(w, g, bids)
    voiceBids(w, g, bids)
    for (const b of bids) {
      const t = w.towns[b.target]
      if (g.temper === 'Patient' && ['offer', 'accept', 'counter'].includes(b.kind)) b.score += 2
      if (g.temper === 'Curious' && ['teach', 'whisper'].includes(b.kind)) b.score += 1
      if (g.temper === 'Proud' && ['banner', 'command', 'claim'].includes(b.kind)) b.score += 1
      if (g.intent.startsWith('Answer') && t.shortage && b.kind === 'rain') b.score += 3
      if (g.intent.startsWith('Punish') && b.kind === 'claim') b.score += 4
      if (
        g.intent.startsWith('Favor') &&
        (t.beliefs[g.name] ?? 0) > 0.12 &&
        w.towns.filter((x) => x.realm === t.realm).length < 3 &&
        ['gift', 'teach', 'rain'].includes(b.kind)
      )
        b.score += 2
      if (g.intent.startsWith('Gather') && ['gift', 'rain'].includes(b.kind)) b.score += 1
      if (g.intent.startsWith('Protect') && (b.kind === 'anoint' || g.chosen?.site === t.id)) b.score += 2
      if (
        g.intent.startsWith('Break') &&
        b.kind === 'banner' &&
        t.realm === g.favorite &&
        b.effect.includes('Break oath')
      )
        b.score += 4
    }
  }
  bids.sort((a, b) => b.score - a.score)
  const allowed = bids.filter((b) => b.cost <= g.power)
  const best = [...new Set(allowed.map((b) => b.kind))].map((k) => allowed.find((b) => b.kind === k))
  const actions = [...new Set([...best, ...allowed])]
    .slice(0, w.version === 2 ? Math.max(6, best.length) : 6)
    .map(({ score, ...a }) => a)
  actions.push({ kind: 'wait', target: actions[0]?.target ?? 0, cost: 0, effect: 'save power' })
  if (w.version !== 2 && g.id === 1 && g.power < 4) actions.unshift(actions.pop())
  const lines = actions
    .filter((a) => a.kind !== 'wait')
    .map((a) => {
      const t = w.towns[a.target]
      return (
        t.id +
        ' ' +
        t.name +
        ' of ' +
        w.realms[t.realm].name +
        ', ' +
        t.pop +
        ' people, ' +
        t.food +
        ' stores, ' +
        t.stress +
        ' dry years left, skill ' +
        t.tech +
        (w.economy && w.year > w.economy.since
          ? ', grain ' + t.market.price.toFixed(2) + ' silver, debt ' + t.market.debt
          : '')
      )
    })
  const memory = w.gods
    .filter((d) => !d.died)
    .map(
      (d) =>
        d.name +
        ' ' +
        (d.memory.at(-1)?.kind ?? 'silent') +
        ' at ' +
        (w.towns[d.memory.at(-1)?.site]?.name ?? 'none') +
        ' affinity ' +
        g.relations[d.id],
    )
  const prompt = [
    'Year ' +
      (w.year + 1) +
      '. You are ' +
      g.name +
      '. ' +
      g.intent +
      ' Favorite realm ' +
      w.realms[g.favorite].name +
      '.',
    'Power ' +
      g.power +
      '/7. Gain ' +
      (w.oracle ? recovery(w, g) : 3) +
      ' after acting. Speak one short sentence. For whisper address the named god.',
    ...(w.oracle
      ? [
          g.temper +
            ' deity of ' +
            g.domain +
            '. Worshippers ' +
            g.followers +
            '. Vitality ' +
            g.vitality +
            '/100.',
          voicePrompt(w, g),
          templePrompt(w, g),
        ]
      : []),
    ...(w.version === 2 ? [strategyPrompt(w, g)] : []),
    ...memory,
    ...new Set(lines),
    ...w.events.slice(-3).map((e) => e.title),
  ]
    .join('\n')
    .slice(0, w.version === 2 ? 1550 : 1100)
  return [{ god: g.id, prompt, actions }]
}

export function validDecision(choice, d) {
  if (choice?.oracle) return validateBirth(choice, d)
  return (
    !!d &&
    !!choice &&
    choice.god === d.god &&
    typeof d.speech === 'string' &&
    d.speech.trim().length > 0 &&
    d.speech.length <= 180 &&
    !/[<>\p{Cc}\p{Cf}]/u.test(d.speech) &&
    choice.actions.some((a) => a.kind === d.kind && a.target === d.target)
  )
}

function intervene(w, choice, decision) {
  if (choice.oracle) {
    const newborn = birth(w, choice, decision)
    initSoul(w, newborn)
    return
  }
  const g = w.gods[choice.god]
  if (w.oracle) w.oracle.last = g.id
  const external = validDecision(choice, decision)
  const selected = external
    ? choice.actions.find((a) => a.kind === decision.kind && a.target === decision.target)
    : choice.actions[0]
  const { kind, target, cost, effect } = selected
  const t = w.towns[target]
  const words = {
    rain: [
      'Drink your fill, people of ' + t.name + '. Save the seed grain.',
      'Raise a cistern in ' + t.name + '. I promise three seasons, and no more.',
    ],
    banner: [
      'Raise my standard, ' + w.realms[t.realm].ruler + '. The pass is yours to claim.',
      'Show the next valley the colors of ' + w.realms[t.realm].name + '.',
    ],
    teach: [
      'Teach every household in ' + t.name + ' the art of ' + crafts[t.tech] + '.',
      'The next harvest belongs to those who study ' + crafts[t.tech] + '.',
    ],
    curse: [
      'Let ' + t.name + ' pay its debt in dust.',
      'Three summers without rain for the fields of ' + t.name + '.',
    ],
    wait: ['I will hear the other petitions first.', 'There will be no sign from me this year.'],
  }
  const voice = ['whisper', 'anoint', 'usurp', 'mask'].includes(kind)
  const sayings = voice
    ? [voiceLine(w, g, t, selected)]
    : kind === 'command'
      ? ['I give you this law. Let your children remember it.']
      : kind === 'gift'
        ? ['Witness the work of ' + g.name + '.']
        : (pronouncements[kind] ?? [powers[kind][2], ...words[kind]])
  const speech = external ? decision.speech : sayings[Math.floor(roll(w, t.id, 45) * sayings.length)]
  const source = external ? 'model' : 'instinct'
  g.power = Math.min(7, g.power - cost + (w.oracle ? recovery(w, g) : 3))
  g.memory.push({ year: w.year, site: target, speech, kind, source })
  if (g.memory.length > 5) g.memory.shift()
  function settle(ref) {
    council(w, g, t, selected, ref)
    if (w.oracle) {
      answer(w, g, t, selected, ref)
      hear(w, g, t, selected, ref)
    }
  }
  if (w.oracle && (voice || kind === 'command' || kind === 'gift')) {
    const act = voice ? voiceAct : kind === 'command' ? templeAct : gift
    const ref = act(w, g, t, selected, speech, source)
    settle(ref)
    return
  }
  if (w.version === 2 && (kind === 'wait' || pronouncements[kind])) {
    const ref = kind === 'wait' ? null : special(w, g, t, selected, speech, source)
    settle(ref)
    return
  }
  if (kind === 'wait') return
  const cause = kind === 'rain' ? (t.shortage ?? t.disaster) : null
  const did = { rain: 'sends rain to', banner: 'raises a banner in', teach: 'teaches', curse: 'withers' }
  const omen = record(
    w,
    t,
    'divine',
    g.name + ' ' + did[kind] + ' ' + t.name,
    '“' + speech + '” ' + t.name + ' receives ' + effect + '.',
    cause,
    { god: g.id, kind, speech, source },
  )
  if (t.omen && w.year - t.omen.year <= 36 && t.omen.god !== g.id && !w.gods[t.omen.god].died) {
    const other = w.gods[t.omen.god]
    const delta = (kind === 'curse') === (t.omen.kind === 'curse') ? 1 : -1
    g.relations[other.id] = other.relations[g.id] = Math.max(
      -3,
      Math.min(3, g.relations[other.id] + delta),
    )
  }
  t.omen = { ...omen, god: g.id, kind }
  if (kind === 'rain') {
    t.ward = 3
    t.stress = 0
    t.disaster = null
  }
  if (kind === 'banner') {
    t.might = 6
    t.standard = t.omen
  }
  if (kind === 'teach') t.study = 1
  if (kind === 'curse') {
    t.stress = 3
    t.disaster = omen
    t.ward = 0
  }
  if (kind !== 'curse' && roll(w, t.id, 38) < 0.45) g.favorite = t.realm
  if (w.version === 2) {
    interpret(w, t, g, omen)
    settle(omen)
    return
  }
  const mistaken = roll(w, t.id, 39) < 0.6
  t.shrine = mistaken ? faiths[t.origin] : g.name
  if (mistaken) w.events.at(-1).text += ' Its priests credit ' + t.shrine + '.'
  if (t.shrine !== t.faith) {
    record(
      w,
      t,
      'faith',
      t.name + ' turns to ' + t.shrine,
      'Priests abandoned ' +
        t.faith +
        '. They credited ' +
        t.shrine +
        ' with the sign sent by ' +
        g.name +
        '.',
      omen,
    )
    t.faith = t.shrine
  }
}

function sow(w, t, core) {
  const court = w.realms[t.realm]
  if (!t.stress && !t.ward && roll(w, t.id, 3) < 0.009) {
    t.stress = 3
    t.disaster = record(
      w,
      t,
      'drought',
      'The wells of ' + t.name + ' run dry',
      'The spring rains failed. ' +
        t.name +
        ' had laid aside enough grain for ' +
        Math.floor((12 * t.food) / t.pop) +
        ' months.',
    )
  }
  if (!t.plague && roll(w, t.id, 4) < 0.004) {
    t.plague = 3
    t.infection = record(
      w,
      t,
      'plague',
      'Fever reaches ' + t.name,
      'Healers marked the sick houses. The illness reached the fields before the harvest.',
    )
  }
  const study = t.tech < crafts.length && t.food > t.pop * 0.2
  if (t.study >= 1 || (study && roll(w, t.id, 11) < (court.trait === 'Scholar' ? 0.011 : 0.003))) {
    const craft = crafts[t.tech++]
    record(
      w,
      t,
      'invention',
      t.name + ' adopts ' + craft,
      'Farmers can now feed another ' + Math.round(t.base * 0.08) + ' people in a season of good rain.',
      t.study >= 1 ? t.omen : court.trait === 'Scholar' ? court.decree : null,
    )
    t.study = 0
  }
  const factor = w.economy ? produce(w, t) : 1
  const keep = court.trait === 'Steward' ? 0.9 : 0.79
  if (core) return core.sow(t, factor, keep)
  const fields = t.base * (1 + t.tech * 0.08)
  const workers = t.pop * (t.plague ? 1.02 : 1.39)
  const weather = t.ward ? 1.29 : t.stress ? 0.51 : 0.82 + roll(w, t.id, 2) * 0.38
  const harvest = Math.round(Math.min(fields * t.soil, workers) * weather * factor)
  if (w.economy) t.market.harvest = harvest
  t.food = Math.floor(t.food * keep) + harvest
  t.soil = Math.min(1, Math.max(0.54, t.soil + 0.035 - 0.04 * (t.pop / fields) ** 2))
}

function tie(w, a, b, change) {
  if (a !== b)
    w.realms[a].ties[b] = w.realms[b].ties[a] = Math.max(-8, Math.min(8, w.realms[a].ties[b] + change))
}

function exchange(w, t) {
  if (t.food >= t.pop) return
  let donor = null,
    surplus = 0
  for (const i of t.near) {
    const n = w.towns[i]
    const treaty = w.realms[t.realm].ties[n.realm]
    const merchant = w.realms[n.realm].trait === 'Merchant'
    const available = n.food - Math.floor(n.pop * (merchant ? 1.08 : treaty > 0 ? 1.15 : 1.31))
    if (treaty >= 0 && available > surplus) {
      surplus = available
      donor = n
    }
  }
  if (!donor) return
  deliver(w, donor, t, Math.min(surplus, t.pop - t.food))
}

function deliver(w, donor, t, sent) {
  const full = t.food < 0.89 * t.pop
  t.food += sent
  donor.food -= sent
  w.routes.push([donor.id, t.id])
  if (t.realm !== donor.realm && sent > 0.05 * t.pop) {
    const old = w.realms[t.realm].ties[donor.realm]
    tie(w, t.realm, donor.realm, 1)
    if (old === 0 && full) {
      t.relief = record(
        w,
        t,
        'trade',
        donor.name + ' opens its grain stores',
        'Caravans from ' +
          w.realms[donor.realm].name +
          ' carried ' +
          sent +
          ' rations to ' +
          t.name +
          '. The two courts agreed to keep the road open.',
        t.disaster ?? t.infection ?? t.shortage,
        { other: donor.id },
      )
    }
  }
  if (donor.plague && !t.plague && roll(w, t.id, 19) < 0.16) {
    t.plague = 3
    t.infection = record(
      w,
      t,
      'plague',
      'The grain road carries fever',
      'Traders brought food from ' + donor.name + ' to ' + t.name + '. Fever arrived with them.',
      donor.infection,
      { other: donor.id },
    )
  }
  if (w.version === 2) {
    courtTrade(w, donor, t, sent)
    spread(w, donor, t, sent)
    return
  }
  if (t.faith !== donor.faith && sent > 0.12 * t.pop && roll(w, t.id, 18) < 0.09) {
    record(
      w,
      t,
      'faith',
      'Pilgrims bring ' + donor.faith + ' to ' + t.name,
      'The grain bearers of ' +
        donor.name +
        ' won converts in the hungry town. ' +
        t.faith +
        ' lost its shrine.',
      t.relief ?? t.disaster ?? t.shortage,
    )
    t.faith = donor.faith
  }
}

function winter(w, t, seasons) {
  const row = t.id * seasonSize
  const hunger = seasons ? seasons[row + 11] : Math.max(0, 1 - t.food / t.pop)
  if (hunger > 0.29 && !t.shortage) {
    t.shortage = record(
      w,
      t,
      'famine',
      'Bread runs out in ' + t.name,
      'The grain stores fell ' +
        Math.round(hunger * 100) +
        '% short of a full ration for every household.',
      t.relief ?? t.disaster ?? t.infection ?? (t.scar ? t.occupation : null),
    )
  }
  if (hunger < 0.02) t.shortage = null
  if (seasons) {
    t.food = seasons[row + 4]
    t.pop = seasons[row]
  } else {
    const lost = Math.round(t.pop * (hunger * 0.36 + (t.plague ? 0.065 : 0)))
    t.food = Math.round(Math.max(0, Math.min(t.food - t.pop, t.pop * 0.64)))
    const pressure = t.pop / (t.base * (1 + t.tech * 0.08) * t.soil)
    const births = t.pop * 0.038 * Math.max(0.05, 1 - pressure ** 7)
    t.pop += Math.round(births) - lost
  }
  if (hunger > 0.14 || t.plague) {
    let refuge = t
    for (const i of t.near) {
      const n = w.towns[i]
      if (!n.stress && !n.plague && n.pop / n.base < refuge.pop / refuge.base) refuge = n
    }
    if (refuge !== t) {
      const leaving = Math.round(t.pop * (0.01 + hunger * 0.12))
      t.pop -= leaving
      refuge.incoming += leaving
      if (w.version === 2 && leaving) migrateFaith(w, t, refuge, leaving)
      if (leaving > t.base * (1 + t.tech * 0.08) * 0.035)
        record(
          w,
          t,
          'migration',
          leaving + ' flee ' + t.name,
          'Families left their fields for ' +
            refuge.name +
            ' where there were fewer mouths to feed per acre.',
          t.shortage ?? t.disaster ?? t.infection,
          { other: refuge.id },
        )
    }
  }
  for (const key of ['stress', 'plague', 'ward', 'scar']) if (t[key]) t[key]--
  if (!t.stress) t.disaster = null
  if (!t.plague) t.infection = null
  t.relief = null
}

function succession(w, realm, site, cause) {
  const { ruler, dynasty, accession, trait } = realm
  realm.lineage.push({ ruler, dynasty, accession, trait })
  if (realm.lineage.length > 5) realm.lineage.shift()
  const heir = crown(w, realm.id)
  if (heir.ruler === ruler) heir.ruler = names[(names.indexOf(ruler) + 1) % names.length]
  if (!cause && roll(w, realm.id, 34) < 0.75) heir.dynasty = dynasty
  Object.assign(realm, heir)
  const reign = w.year - accession
  const text = cause ? 'The old court fell. ' : ruler + ' died after ' + reign + ' years on the throne. '
  const title =
    heir.dynasty !== dynasty
      ? 'House ' + heir.dynasty + ' takes ' + realm.name
      : reign > 30
        ? 'The long reign of ' + ruler + ' ends'
        : heir.ruler + ' inherits ' + realm.name
  const policy = {
    Steward: 'store grain against lean years',
    Conqueror: 'press claims on the frontier',
    Merchant: 'send grain abroad',
    Scholar: 'fund new farming methods',
  }
  realm.decree = record(
    w,
    site,
    'crown',
    title,
    text + heir.ruler + ' of House ' + heir.dynasty + ' pledges to ' + policy[heir.trait] + '.',
    cause,
  )
}

function transfer(w, t, to, reason) {
  const old = w.realms[t.realm]
  const next = w.realms[to]
  t.realm = to
  t.conquered = w.year
  t.occupation = reason
  t.scar = 8
  t.food = Math.round(t.food * 0.35)
  if (t.capital) {
    t.capital = false
    const seat = w.towns.filter((s) => s.realm === old.id).sort((a, b) => b.pop - a.pop)[0]
    old.capital = seat?.id ?? null
    if (seat) {
      seat.capital = true
      succession(w, old, seat, reason)
    }
  }
  if (next.capital === null) {
    next.capital = t.id
    t.capital = true
    succession(w, next, t, reason)
  }
}

function politics(w) {
  for (const r of w.realms) {
    for (let i = 0; i < r.id; i++) {
      const relation = r.ties[i]
      if (relation && roll(w, r.id, 51 + i) < 0.11) tie(w, r.id, i, -Math.sign(relation))
    }
    if (r.capital === null) continue
    const age = w.year - r.accession
    if (age >= 8 && roll(w, r.id, 35) < (age - 7) * 0.004) succession(w, r, w.towns[r.capital], null)
  }
  for (const t of w.towns) {
    const r = w.realms[t.realm]
    if (t.scar) continue
    if (t.realm !== t.origin) {
      const home = w.realms[t.origin]
      const dissent = t.shortage ? 0.11 : t.faith !== w.towns[r.capital].faith ? 0.016 : 0.008
      if (roll(w, t.id, 22) < dissent * w.rules.resistance) {
        const headline =
          home.capital === null ? 'The return of ' + home.name : t.name + ' breaks with ' + r.name
        const reason = record(
          w,
          t,
          'revolt',
          headline,
          (t.shortage ? 'Hunger broke the oath. ' : '') +
            'After ' +
            (w.year - t.conquered) +
            ' years of foreign rule, the elders raised the colors of ' +
            home.name +
            '.',
          t.shortage ?? t.occupation,
          { to: t.origin },
        )
        transfer(w, t, t.origin, reason)
        continue
      }
    }
    const chance =
      (r.trait === 'Conqueror' ? 0.035 : 0.011) + (t.might ? 0.145 : 0) + (t.shortage ? 0.04 : 0)
    if (roll(w, t.id, 23) >= chance) continue
    let target = null,
      strength = 0
    for (const i of t.near) {
      const n = w.towns[i]
      if (n.realm === r.id || n.scar || r.ties[n.realm] > 0) continue
      const defense = n.pop * (n.capital ? 1.35 : 1) * (n.might ? 1.6 : 1)
      const odds = (t.pop * (t.might ? 1.8 : 1) * (0.55 + roll(w, t.id, 60 + i))) / defense
      if (odds > strength) {
        target = n
        strength = odds
      }
    }
    if (!target) continue
    const n = target
    const rival = w.realms[n.realm]
    tie(w, t.realm, n.realm, -4)
    t.food = Math.floor(t.food * 0.65)
    t.pop = Math.round(t.pop * (strength > 1 ? 0.98 : 0.95))
    if (strength <= 1) continue
    const words = rival.capital === n.id ? ' took the seat of ' : ' took the town of '
    const motive = t.might
      ? t.standard
      : (n.shortage ??
        t.shortage ??
        n.infection ??
        n.disaster ??
        (r.trait === 'Conqueror' ? r.decree : null))
    if (t.might) {
      const patron = w.gods[t.standard.god]
      for (const g of w.gods)
        if (g !== patron && g.favorite === n.realm) {
          g.relations[patron.id] = patron.relations[g.id] = Math.max(-3, g.relations[patron.id] - 1)
        }
    }
    const reason = record(
      w,
      n,
      'war',
      n.name + ' falls to ' + r.name,
      r.ruler +
        ' of House ' +
        r.dynasty +
        words +
        n.name +
        ' from ' +
        rival.name +
        '. The campaign began in ' +
        t.name +
        '.',
      motive,
      { other: t.id, to: t.realm },
    )
    transfer(w, n, t.realm, reason)
  }
  for (const t of w.towns) if (t.might) t.might--
}

export function step(w, decisions = []) {
  const [choice] = choices(w)
  w.year++
  if (choice) intervene(w, choice, Array.isArray(decisions) ? decisions[0] : null)
  w.routes = []
  const core = kernel && w.towns.length <= kernel.limit ? kernel : null
  for (const t of w.towns) sow(w, t, core)
  core?.harvest(w)
  if (w.economy) clearMarkets(w, deliver)
  else if (w.rules.trade) for (const t of w.towns) exchange(w, t)
  for (const t of w.towns) t.incoming = 0
  const seasons = core?.winter(w.towns)
  for (const t of w.towns) winter(w, t, seasons)
  for (const t of w.towns) {
    t.pop += t.incoming
    t.incoming = 0
  }
  if (w.version === 2) {
    faithYear(w)
    courtPolitics(w)
    strategyYear(w)
    if (w.oracle) {
      templeYear(w)
      voicesYear(w)
      divineYear(w)
    }
  } else politics(w)
  if (w.events.length > 120) w.events.splice(0, w.events.length - 120)
  return w
}
