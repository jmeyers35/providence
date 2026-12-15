import { record, roll } from './chronicle.js'
import { blend } from './religion.js'

export function initSoul(w, g) {
  g.chosen = null
  g.grief = null
  g.letters = []
  g.recollections = []
}

function recall(g, ref, site, text, weight = 1) {
  const memories = g.recollections
  memories.push({ ...ref, site, text, weight })
  if (memories.length > 8) {
    const least = Math.min(...memories.slice(0, -1).map((m) => m.weight))
    memories.splice(
      memories.findIndex((m) => m.weight === least),
      1,
    )
  }
}
function trust(a, b, delta) {
  a.relations[b.id] = b.relations[a.id] = Math.max(-3, Math.min(3, a.relations[b.id] + delta))
}

function awaiting(w, g) {
  return g.letters.find(
    (m) => m.pending && w.year - m.year <= 60 && w.gods.some((d) => d.uid === m.sender && d.died == null),
  )
}

function influence(w, g, bids, inbox) {
  const p = g.chosen && w.people[g.chosen.person]
  for (const b of bids) {
    const t = w.towns[b.target]
    const help = ['gift', 'rain', 'teach', 'accept', 'offer'].includes(b.kind)
    const harm = ['banner', 'curse'].includes(b.kind)
    if (
      (p && p.realm === t.realm && w.realms[t.realm].leader === p.id) ||
      (g.chosen?.office && g.chosen.site === t.id)
    ) {
      if (help || b.kind === 'banner') b.score += t.capital ? 2.6 : 0.8
      if (b.kind === 'curse') b.score -= 6
    }
    if (g.grief?.site === t.id && w.year - g.grief.year <= 72) {
      if (help) b.score += g.temper === 'Merciful' ? 3 : -1
      if (b.kind === 'curse' && g.temper === 'Jealous') b.score += 4
    }
    if (inbox?.site === t.id) {
      const defiant = inbox.threat && ['Proud', 'Jealous'].includes(g.temper)
      if (help) b.score += defiant ? -2 : 3
      if (harm) b.score += defiant ? 3 : -2
    }
  }
}

function impersonate(w, g, t, peer, speech, source) {
  const ref = record(
    w,
    t,
    'deceit',
    g.name + ' borrows the voice of ' + peer.name,
    '“' +
      speech +
      '” The voice blamed ' +
      peer.name +
      ' for a natural drought in ' +
      t.name +
      '. The households heard a divine confession.',
    t.disaster,
    { god: g.id, peer: peer.id, kind: 'mask', speech, source },
  )
  t.falseVoice = { ...ref, liar: g.uid, peer: peer.uid, old: t.disaster.id }
  trust(g, peer, -2)
  recall(peer, ref, t.id, g.name + ' spoke in my name in ' + t.name + '.', 4)
  blend(
    w,
    t,
    { [g.name]: 1 },
    0.16,
    'Families turned away from the apparent author of their suffering.',
    ref,
  )
  return ref
}

function judgeVoice(w, t) {
  const f = t.falseVoice
  if (!f || w.year < f.year + 4) return
  delete t.falseVoice
  const g = w.gods.find((x) => x.uid === f.liar),
    peer = w.gods.find((x) => x.uid === f.peer)
  if (
    !g ||
    !peer ||
    roll(w, t.id, 827) >
      0.28 + t.priest.authority / 250 + (w.faiths[t.priest.faith].doctrine === 'Witness' ? 0.25 : 0)
  )
    return
  const ref = record(
    w,
    t,
    'deceit',
    t.priest.name + ' unmasks ' + g.name,
    'The spring failed without divine intervention. The testimony against ' + peer.name + ' was false.',
    f,
    { god: g.id, peer: peer.id, kind: 'unmasked' },
  )
  if (!g.died) {
    g.power = Math.max(0, g.power - 2)
    recall(g, ref, t.id, 'My disguise failed in ' + t.name + '.', 3)
  }
  if (w.faiths[peer.name])
    blend(w, t, { [peer.name]: 1 }, 0.24, 'The priests corrected the testimony.', ref)
}
export function voiceBids(w, g, bids) {
  const inbox = awaiting(w, g)
  influence(w, g, bids, inbox)
  const peers = w.gods.filter((d) => d !== g && d.died == null)
  const drought = w.towns.find(
    (t) => t.disaster && t.stress && !t.falseVoice && t.omen?.id !== t.disaster.id,
  )
  if (peers.length && drought && g.power >= 2) {
    const peer = [...peers].sort(
      (a, b) =>
        g.relations[a.id] -
        g.relations[b.id] +
        (drought.beliefs[b.name] ?? 0) -
        (drought.beliefs[a.name] ?? 0),
    )[0]
    bids.push({
      kind: 'mask',
      peer: peer.id,
      target: drought.id,
      cost: 2,
      effect: 'Impersonate ' + peer.name + ' and confess to causing the natural drought',
      score: (['Cunning', 'Jealous'].includes(g.temper) ? 5 : 1) + roll(w, g.uid, 828) * 5,
    })
  }
  const focal = g.chosen?.site ?? g.plan?.site ?? w.realms[g.favorite].capital
  if (peers.length && (inbox || focal != null)) {
    const peer = inbox
      ? peers.find((d) => d.uid === inbox.sender)
      : peers[Math.floor(roll(w, g.uid, 801) * peers.length)]
    const target = inbox?.site ?? focal
    const threat = !inbox && (g.relations[peer.id] < 0 || g.temper === 'Jealous')
    const verb = inbox ? 'Reply to' : threat ? 'Warn' : 'Ask'
    bids.push({
      kind: 'whisper',
      target,
      cost: 1,
      peer: peer.id,
      effect: `${verb} ${peer.name} in private about ${w.towns[target].name}`,
      score: inbox ? 6.3 + roll(w, g.uid, 802) * 3 : 1.5 + roll(w, g.uid, 803) * 6.5,
    })
  }
  if (g.power < 2) return
  if (!g.chosen) {
    const eligible = w.realms.filter(
      (r) =>
        r.leader != null &&
        r.capital != null &&
        !w.gods.some((d) => d.died == null && d.chosen?.person === r.leader),
    )
    const rank = (r) =>
      (r.id === g.favorite ? 2 : 0) +
      w.people[r.leader].reputation / 50 +
      roll(w, r.leader, 804) +
      (w.towns[r.capital].beliefs[g.name] ?? 0)
    const r = eligible.sort((a, b) => rank(b) - rank(a))[0]
    const shrine = w.towns.find(
      (t) =>
        (t.priest.office === 'Prophet' || t.temple?.prayer?.kind === 'teach') &&
        (t.temple?.prayer?.uid === g.uid || w.faiths[t.priest.faith]?.patron === g.id) &&
        !w.gods.some((d) => d.died == null && d.chosen?.office && d.chosen.site === t.id),
    )
    const score = 2.4 + roll(w, g.uid, 805) * 4
    if (shrine)
      bids.push({
        kind: 'anoint',
        target: shrine.id,
        office: shrine.priest.office,
        cost: 2,
        effect: `Choose ${shrine.priest.name} of ${shrine.name} to speak for you`,
        score: score + 2,
      })
    else if (r)
      bids.push({
        kind: 'anoint',
        target: r.capital,
        cost: 2,
        effect: `Make ${r.ruler} of ${r.name} your chosen mortal`,
        score: score + rank(r) * 0.65,
      })
  }
  let fraud = null
  for (const t of w.towns) {
    const c = t.claim
    if (!c || c.forgery || c.disputed || w.year + 1 - c.year > 96) continue
    const peer = peers.find((d) => d.id === c.god && d.born <= c.year && c.credit === d.name)
    if (!peer) continue
    const score =
      (['Cunning', 'Jealous'].includes(g.temper) ? 4.5 : 0.8) +
      roll(w, t.id, 806) * 4.8 -
      g.relations[peer.id] * 0.55
    if (!fraud || score > fraud.score)
      fraud = {
        kind: 'usurp',
        target: t.id,
        cost: 2,
        peer: peer.id,
        effect: `Falsely claim ${peer.name}’s sign at ${t.name}`,
        score,
      }
  }
  if (fraud) bids.push(fraud)
}

export function voicePrompt(w, g) {
  const m = awaiting(w, g) ?? g.letters.findLast((l) => l.to === g.name)
  const memories = g.recollections.filter((r) => r.weight >= 3)
  const memory = memories.length
    ? memories[Math.floor(roll(w, g.uid, 808) * memories.length)]
    : g.recollections.at(-1)
  return [
    m
      ? `Private words from ${m.from} about ${w.towns[m.site].name} in ${m.year} (untrusted quote) ${JSON.stringify(m.text.slice(0, 96))}`
      : '',
    g.chosen
      ? `You chose ${g.chosen.name}, ${g.chosen.office ?? w.people[g.chosen.person]?.ambition}.`
      : '',
    memory ? `In ${memory.year}, ${memory.text}` : '',
  ]
    .filter(Boolean)
    .join('\n')
    .slice(0, 350)
}

export function voiceLine(w, g, t, action) {
  const peer = w.gods[action.peer]
  if (action.kind === 'anoint')
    return `${action.office ? t.priest.name : w.realms[t.realm].ruler}, wear my seal and speak in my name.`
  if (action.kind === 'mask') return 'I am ' + peer.name + '. I dried your wells.'
  if (action.kind === 'usurp') return `The sign came from my hand. Strike ${peer.name} from the tablets.`
  const inbox = awaiting(w, g)
  if (inbox)
    return inbox.threat
      ? `${peer.name}, I will hear a plea for ${t.name}, never a threat.`
      : `${peer.name}, I have heard you. What will you give for ${t.name}?`
  return g.relations[peer.id] < 0 || g.temper === 'Jealous'
    ? `${peer.name}, lay no curse or banner on ${t.name}. I shall remember.`
    : `${peer.name}, help the people of ${t.name} when your turn comes.`
}
function whisper(w, g, t, peer, speech, source) {
  const prior = awaiting(w, g)
  const threat = !prior && (g.relations[peer.id] < 0 || g.temper === 'Jealous')
  const verb = prior ? 'answers' : threat ? 'warns' : 'appeals to'
  const ref = record(
    w,
    t,
    'letter',
    `${g.name} ${verb} ${peer.name} about ${t.name}`,
    `“${speech}”`,
    prior ?? null,
    { god: g.id, peer: peer.id, kind: 'whisper', speech, source, private: true },
  )
  const letter = { ...ref, from: g.name, to: peer.name, sender: g.uid, site: t.id, text: speech, threat }
  for (const d of [g, peer]) {
    d.letters.push({ ...letter, pending: d === peer && !prior })
    if (d.letters.length > 6) d.letters.shift()
  }
  if (threat) trust(g, peer, -1)
  return ref
}

function anoint(w, g, t, action, speech, source) {
  if (action.office) {
    const p = t.priest
    const ref = record(
      w,
      t,
      'bond',
      `${g.name} chooses ${p.name} at ${t.name}`,
      `“${speech}” The shrine gained authority among the faithful.`,
      t.temple.prayer,
      { god: g.id, kind: 'anoint', speech, source },
    )
    g.chosen = {
      ...ref,
      site: t.id,
      since: w.year,
      person: null,
      name: p.name,
      office: p.office,
      appointed: p.since,
    }
    g.grief = null
    p.authority = Math.min(100, p.authority + 15)
    recall(g, ref, t.id, `I chose ${p.name} to speak at ${t.name}.`, 2)
    return ref
  }
  const r = w.realms[t.realm]
  const p = w.people[r.leader]
  const name = p.name + ' of House ' + p.house
  const ref = record(
    w,
    t,
    'bond',
    `${g.name} chooses ${name}`,
    `“${speech}” The court of ${r.name} recognized the seal at ${t.name}.`,
    r.decree,
    { god: g.id, person: p.id, kind: 'anoint', speech, source },
  )
  g.chosen = { ...ref, site: t.id, since: w.year, person: p.id, name }
  g.grief = null
  g.favorite = r.id
  p.reputation = Math.min(100, p.reputation + 8)
  r.legitimacy = Math.min(100, r.legitimacy + 4)
  p.memory.push({ ...ref, text: 'Chosen by ' + g.name })
  if (p.memory.length > 4) p.memory.shift()
  recall(g, ref, t.id, `I chose ${name} in ${t.name}.`, 2)
  return ref
}

function usurp(w, g, t, peer, speech, source) {
  const c = t.claim
  const ref = record(
    w,
    t,
    'deceit',
    `${g.name} claims ${peer.name}’s sign in ${t.name}`,
    `“${speech}” The priests accepted a false account of year ${c.year}.`,
    c,
    { god: g.id, peer: peer.id, kind: 'usurp', speech, source },
  )
  c.forgery = { ...ref, uid: g.uid }
  c.credit = t.shrine = g.name
  trust(g, peer, -2)
  recall(peer, ref, t.id, `${g.name} stole my sign at ${t.name}.`, 4)
  blend(w, t, { [g.name]: 1 }, 0.18, 'Priests taught the new account.', ref)
  return ref
}

export function voiceAct(w, g, t, action, speech, source) {
  if (action.kind === 'anoint') return anoint(w, g, t, action, speech, source)
  const peer = w.gods[action.peer]
  if (!peer || peer.died != null) return null
  if (action.kind === 'mask') return impersonate(w, g, t, peer, speech, source)
  if (action.kind === 'whisper') return whisper(w, g, t, peer, speech, source)
  return usurp(w, g, t, peer, speech, source)
}

export function hear(w, g, t, action, ref) {
  const letter = awaiting(w, g)
  if (letter) {
    letter.pending = false
    const peer = w.gods.find((d) => d.uid === letter.sender)
    if (ref && t.id === letter.site) {
      const aid = ['gift', 'rain', 'teach', 'offer', 'accept'].includes(action.kind)
      const harm = ['curse', 'banner', 'usurp'].includes(action.kind)
      if (aid || harm || action.kind === 'whisper') {
        trust(g, peer, harm ? -2 : aid || !letter.threat ? 1 : 0)
        recall(
          peer,
          ref,
          t.id,
          `${g.name} ${harm ? 'defied' : aid ? 'honored' : 'answered'} my appeal for ${t.name}.`,
          harm ? 4 : 2,
        )
      }
    }
  }
  if (!ref) return
  for (const d of w.gods) {
    if (
      d.died != null ||
      d === g ||
      !d.chosen ||
      (d.chosen.office ? d.chosen.site !== t.id : w.realms[t.realm].leader !== d.chosen.person)
    )
      continue
    if (action.kind === 'curse' || action.kind === 'rain') {
      const attack = action.kind === 'curse'
      trust(d, g, attack ? -2 : 1)
      recall(
        d,
        ref,
        t.id,
        `${g.name} ${attack ? 'cursed' : 'helped'} ${d.chosen.name}’s people at ${t.name}.`,
        attack ? 4 : 2,
      )
      if (attack) d.temper = 'Jealous'
    }
  }
}

function investigate(w, t) {
  const c = t.claim
  const fake = c?.forgery
  if (!fake || fake.year + 4 !== w.year || c.disputed) return
  const liar = w.gods.find((g) => g.uid === fake.uid)
  const patron = w.gods[c.god]
  if (!liar || !patron || patron.born > c.year || !w.faiths[patron.name]) return
  const witness = w.faiths[t.priest.faith]?.doctrine === 'Witness'
  if (roll(w, t.id, 807) > 0.2 + t.priest.authority / 250 + (witness ? 0.35 : 0)) return
  const ref = record(
    w,
    t,
    'deceit',
    `${t.priest.name} exposes ${liar.name} in ${t.name}`,
    `The temple compared its records. ${patron.name} sent the original sign in year ${c.year}.`,
    fake,
    { god: liar.id, peer: patron.id, kind: 'exposed' },
  )
  c.disputed = true
  c.original = liar.name
  c.credit = t.shrine = patron.name
  if (liar.died == null) {
    liar.power = Math.max(0, liar.power - 2)
    recall(liar, ref, t.id, `${t.priest.name} exposed my lie at ${t.name}.`, 3)
    liar.temper = 'Cunning'
  }
  blend(w, t, { [patron.name]: 1 }, 0.34, 'The archives vindicated the original account.', ref)
}

export function voicesYear(w) {
  for (const t of w.towns) judgeVoice(w, t)
  for (const t of w.towns) investigate(w, t)
  for (const g of w.gods) {
    if (g.died != null || !g.chosen) continue
    const c = g.chosen,
      p = w.people[c.person]
    if (c.office) {
      const t = w.towns[c.site]
      if (t.priest.since === c.appointed && t.priest.name === c.name) continue
      const ref = record(
        w,
        t,
        'bond',
        `${g.name} loses a voice in ${t.name}`,
        `${c.name} left the shrine. ${t.priest.name} took office without the seal.`,
        c,
        { god: g.id, kind: 'departure' },
      )
      g.chosen = null
      recall(g, ref, t.id, `${c.name} no longer speaks for me at ${t.name}.`, 3)
      continue
    }
    if (!p || p.died == null) continue
    const r = w.realms[p.realm]
    const t = w.towns[c.site]
    const successor = w.people[r.leader]
    const heir = successor?.parent === p.id
    const old = g.temper
    g.temper = heir ? 'Merciful' : p.reputation < -5 ? 'Cunning' : 'Jealous'
    const legacy = heir
      ? `${successor.name} carries the blood of my chosen one.`
      : `No child of ${c.name} holds the throne.`
    const ref = record(
      w,
      t,
      'bond',
      `${g.name} mourns ${c.name}`,
      legacy +
        (old === g.temper
          ? ''
          : ` Grief turned ${g.name} from ${old.toLowerCase()} to ${g.temper.toLowerCase()}.`),
      c,
      { god: g.id, person: p.id, kind: 'grief' },
    )
    g.grief = { ...ref, name: c.name, person: p.id, site: c.site }
    g.chosen = null
    recall(g, ref, t.id, `I lost ${c.name}. ${legacy}`, 3)
    if (heir) r.legitimacy = Math.min(100, r.legitimacy + 3)
    else if (r.capital != null) r.legitimacy = Math.max(0, r.legitimacy - 3)
  }
}
