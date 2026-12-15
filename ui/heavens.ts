import type { World, God, Town, Reference, Bond, Correspondence } from './engine.js'
import { icon } from './art.js'
import { recovery } from './engine.js'

const count = (n: number) => Math.round(n).toLocaleString('en-US')
const text = (s: unknown) =>
  String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const link = (action: string, label: string, cls = 'inline') =>
  `<button data-do="${action}" class="${cls}">${label}</button>`
const town = (t: Town) => link('town:' + t.id, t.name)
const faith = (name: string) => link('rite:' + encodeURIComponent(name), text(name))
const visit = (ref: Reference) => `visit:${ref.year},${ref.id}`
const entry = (ref: Reference, label: string, note = '') =>
  link(
    visit(ref),
    `<span><small>Year ${ref.year}${note ? ' · ' + text(note) : ''}</small>${text(label)}</span>${icon('next')}`,
    'testimony',
  )
const details = (heading: string, rows: string[]) =>
  rows.length ? `<details><summary>${heading} · ${rows.length}</summary>${rows.join('')}</details>` : ''

// Each path describes half the headpiece. Mirror it along the brow.
const regalia: Record<string, string[]> = {
  Harvest: ['#aade98', '#477646', 'M12 19H9V16H6V11H4V6H7V9H9V13H12ZM9 12V6H11V4H13V9H11V12Z'],
  Dominion: ['#f59977', '#a64b32', 'M18 16H10V13H7V10H5V3H7V6H10V9H13V12H18ZM11 8V4H13V6H15V10H13V8Z'],
  Wisdom: ['#c9b5f7', '#6c5699', 'M20 14H16V12H13V8H15V5H17V2H20ZM13 14H9V12H7V10H4V7H9V9H12V11H13Z'],
  Tides: [
    '#6ce0d3',
    '#287b89',
    'M12 18H7V15H4V10H6V8H10V11H8V13H11ZM12 12V6H14V4H17V1H19V7H16V11H14V12Z',
  ],
  Hearth: ['#ffbf65', '#b86436', 'M20 15H11V13H8V8H11V10H13V6H15V3H17V7H19V1H20Z'],
  Night: ['#93bdf7', '#495c93', 'M14 15H10V13H7V11H5V5H7V3H9V8H11V10H15V13H17V15ZM14 4H16V6H14Z'],
}

function portrait(g: God) {
  const [light, shade, crown] = regalia[g.domain] ?? regalia.Night
  const bearded = g.domain === 'Dominion' || g.domain === 'Tides'
  const mirror = (part: string) => part + '<g transform="translate(40 0) scale(-1 1)">' + part + '</g>'
  const lock = bearded
    ? 'M14 20H11V26H14V29H16V32H18V34H20V28H18V26H16V23H14Z'
    : 'M13 15H10V20H8V27H6V31H10V29H12V25H14V17H13Z'
  const jewel =
    g.uid % 2 ? 'M19 8H21V10H22V13H21V15H19V13H18V10H19Z' : 'M19 9H21V11H23V13H21V15H19V13H17V11H19Z'
  return `<svg class="numen" viewBox="-3 -3 46 46" aria-hidden="true">
  <circle cx="20" cy="20" r="19.5" fill="#13202b" stroke="#cfa663" stroke-width=".45"/>
  <circle cx="20" cy="20" r="18" stroke="${light}" opacity=".4" stroke-width="1.4" fill="none" stroke-dasharray=".4 1.17"/>
  <circle cx="20" cy="20" r="15" fill="${shade}" fill-opacity=".5" stroke="${light}" stroke-width=".5"/>
  <g shape-rendering="crispEdges">
  ${mirror(`<path fill="#141827" d="M20 8H14V10H11V14H9V26H6V31H8V34H11V36H15V38H20Z"/>
  <path fill="${shade}" d="M20 12H14V15H12V24H14V26H17V28H14V27H10V29H8V32H11V34H14V36H20Z"/>
  <path fill="#232139" d="M20 14H15V16H13V21H15V24H17V26H20Z"/>
  <path fill="${light}" d="${lock}"/>
  <path fill="#ffcf76" d="M20 36H18V34H16V32H13V30H11V29H14V31H17V33H20ZM20 17H18V15H13V13H18V14H20Z"/>
  <path fill="${light}" d="${crown}"/>
  <path fill="#fff6b0" d="M14 18H17V19H18V20H15V19H14ZM9 21H10V24H9Z"/>
  <path fill="#e9b86f" d="M19 24H20V25H19ZM19 19H20V22H19ZM10 12H12V14H10ZM18 28H20V30H18Z"/>`)}
  <path d="${jewel}" fill="#fff0b7"/><path d="M19 11H21V13H19Z" fill="${shade}"/>
  </g></svg>`
}

function vitality(g: God) {
  const life = Math.ceil(g.vitality)
  return `<span class="essence"><span>${g.died ? 'Departed' : g.vitality <= 25 ? 'Fading · ' + life : 'Vitality ' + life}</span><span class="life-track"><span style="width:${life}%;background:${life < 30 ? '#ef957d' : (regalia[g.domain]?.[0] ?? '#eacc89')}"></span></span></span>`
}

function celestial(g: God) {
  return link(
    'god:' + g.id,
    portrait(g) +
      `<span class="divine-name">
    <small>${text(g.temper)} · ${text(g.domain)}</small>
    <strong>${text(g.name)}</strong>
    <span>${count(g.followers)} worshippers · ${g.power}/7 power</span>
    ${vitality(g)}</span>${icon('next')}`,
    'celestial',
  )
}

function appeal(t: Town, field: 'prayer' | 'law') {
  const p = t.temple[field]
  const source = field === 'prayer' ? p.speaker + ' to ' + p.name : 'Commandment of ' + p.name
  return entry(p, p.text, t.name + ' · ' + source)
}

function appeals(towns: Town[]) {
  if (!towns.length) return ''
  return `<div class="appeals"><h4>Unanswered prayers · ${towns.length}</h4>
    ${appeal(towns[0], 'prayer')}
    ${details(
      'Other prayers',
      towns.slice(1).map((t) => appeal(t, 'prayer')),
    )}
    </div>`
}

function memorial(w: World) {
  const departed = w.oracle.departed
  if (!departed.length) return ''
  return `<details class="departed"><summary>Departed gods · ${departed.length}</summary>
    ${[...departed]
      .sort((a, b) => b.died - a.died)
      .map((g) => entry(g, g.name + ' · ' + g.domain, g.born ? 'Born in ' + g.born : 'Founder'))
      .join('')}</details>`
}

function readings(w: World) {
  const { pressure, vacancies } = w.oracle
  if (!pressure || !Object.keys(pressure).length) return ''
  const signs: Record<string, string> = {
    Harvest: 'Hunger or drought',
    Dominion: 'Fortifications',
    Wisdom: 'Unfinished studies',
    Tides: 'Busy trade',
    Hearth: 'Plague',
    Night: 'Scars of conquest',
  }
  return `<details class="readings"><summary>What the Oracle sees</summary>
   <p>Years of need in the last 24. Vacant seats and surviving churches also weigh in the reading.</p>
   ${Object.entries(pressure)
     .sort((a, b) => b[1] - a[1])
     .map(
       ([domain, years]) =>
         `<div class="sign"><span>${text(domain)}<small>${signs[domain]}${vacancies[domain] ? ' · Vacant · ' + faith(vacancies[domain]) : ''}</small></span>
     <span class="life-track"><span style="width:${(100 * years) / 24}%;background:${regalia[domain][0]}"></span></span>${years}</div>`,
     )
     .join('')}</details>`
}

function relics(w: World) {
  return details(
    'Relics',
    Object.values(w.faiths)
      .filter((f) => f.relic)
      .sort((a, b) => b.relic.year - a.relic.year)
      .map(({ name, relic: r }) =>
        link(
          'rite:' + encodeURIComponent(name),
          `<span><small>Year ${r.year} · ${text(r.domain)} · ${r.claimant ? 'Disputed' : r.successor ? 'Claimed' : 'Unclaimed'}</small>${text(name)} · ${text(r.name)}</span>${icon('next')}`,
          'testimony',
        ),
      ),
  )
}

export function heaven(w: World) {
  if (!w.oracle) return ''
  const gods = w.gods.filter((g) => !g.died)
  const prayers = w.towns
    .filter((t) => t.temple.prayer)
    .sort((a, b) => a.temple.prayer.until - b.temple.prayer.until)
  const oracle = w.events.filter((e) => e.type === 'birth' || e.type === 'death').reverse()
  const next = gods.length < 6 ? 'Next reading · Year ' + w.oracle.next : 'All six seats are held'
  return `<section class="heaven">
   <div class="oracle">
    <img alt="" src="eye.svg"/>
    <div><small>The Oracle</small><strong>${next}</strong></div>
   </div>
   ${readings(w)}
   ${gods.length ? gods.map(celestial).join('') : '<p class="empty">No living gods remain. The Oracle will seek a new voice.</p>'}
   ${
     oracle.length
       ? '<h4>Births and deaths</h4>' +
         entry(oracle[0], oracle[0].title) +
         details(
           'Earlier records',
           oracle.slice(1).map((e) => entry(e, e.title)),
         )
       : ''
   }
   ${memorial(w)}
   ${relics(w)}
   ${details(
     'Temple inquiries',
     w.towns
       .filter((t) => t.evidence)
       .sort((a, b) => b.evidence.id - a.evidence.id)
       .map((t) => finding(t)),
   )}
   ${appeals(prayers)}
  </section>`
}

function bond(w: World, b: Bond) {
  const person = w.people[b.person]
    ? link('person:' + b.person, text(b.name))
    : text((b.office ? b.office + ' ' : '') + b.name)
  return `<div class="divine-bond"><strong>${person}</strong> · ${town(w.towns[b.site])} <p>${link(visit(b), 'Year ' + b.year + ' · Read the record')}</p></div>`
}

const pactLabel: Record<Correspondence['pact'], string> = {
  proposed: 'Rain requested',
  promised: 'Rain promised',
  refused: 'Rain refused',
  kept: 'Promise kept',
  broken: 'Promise broken',
}

function ambition(g: God) {
  const a = g.ambition
  if (!a) return ''
  const labels: Record<string, string> = {
    miracle: 'Sanctuary raised',
    setback: 'Setback',
    abandon: 'Change of plans',
    milestone: 'Vow kept',
    wait: 'Saving power',
  }
  const history = [...g.milestones].reverse().map((m) => entry(m, m.text, labels[m.kind]))
  const goal = g.died
    ? ''
    : `<h4>Ambition since year ${a.since}</h4><p>${text(a.aim)}</p>
    <div class="pledge">${Array.from({ length: a.target }, (_, i) => `<i aria-hidden="true" class="${i < a.progress ? 'kept' : ''}"></i>`).join('')}
    ${a.progress} of ${a.target} vows · Requires 7 power</div>`
  return `<section class="ambition">${goal}${history[0] ?? ''}${details('Earlier milestones', history.slice(1))}</section>`
}

export function divinity(w: World, g: God) {
  if (!w.oracle || !g) return ''
  const authored = g.source === 'model' ? 'Model' : 'Instinct'
  const origin = g.origin
    ? link(visit(g.origin), 'Born in ' + g.born + ' · ' + authored)
    : 'Founding deity'
  const prayers = w.towns.filter((t) => t.temple.prayer?.uid === g.uid)
  const laws = w.towns.filter((t) => t.temple.law?.uid === g.uid)
  const letters = [...(g.letters ?? [])].reverse().map((l) => {
    const label = l.pact
      ? pactLabel[l.pact] + ' · ' + w.towns[l.site].name + (l.rival ? ' · Against ' + l.rival : '')
      : '“' + l.text + '”'
    return entry(l, label, l.from + ' → ' + l.to)
  })
  return `<section class="divinity">
   <div class="epiphany">
    ${portrait(g)}
    <div class="divine-name">
     <small>${text(g.temper)} · ${text(g.domain)}</small>
     <strong>${count(g.followers)} worshippers</strong>
     <span>${origin}</span>${vitality(g)}
    </div>
   </div>
   ${g.died ? '<p>Died in year ' + g.died + '.</p>' : `<p class="divine-power">Power ${g.power} of 7 · Regains ${recovery(w, g)} after acting</p>`}
   ${ambition(g)}
   ${g.warning && g.vitality <= 25 ? entry(g.warning, 'The first warning of decline') : ''}
   ${w.faiths[g.name] ? '<p>Patron of ' + faith(g.name) + ' and its branches.</p>' : ''}
   <h4>Divine gift · ${text(g.signature)}</h4>
   <p>${text(g.gift)}</p>
   ${g.chosen ? '<h4>Chosen mortal</h4>' + bond(w, g.chosen) : ''}
   ${g.grief ? '<h4>In mourning</h4>' + bond(w, g.grief) : ''}
   ${letters.length ? '<h4>Private letters</h4>' + letters[0] + details('Earlier letters', letters.slice(1)) : ''}
   ${details(
     'Lasting memories',
     [...(g.recollections ?? [])].reverse().map((r) => entry(r, r.text)),
   )}
   ${appeals(prayers)}
   ${laws.length ? '<h4>Commandments in force</h4>' + laws.map((t) => appeal(t, 'law')).join('') : ''}
  </section>`
}

const agendas: Record<string, string> = {
  relief: 'Relief',
  court: 'Court influence',
  missions: 'Missions',
}
function finding(t: Town) {
  return entry(t.evidence, t.evidence.title, 'Evidence ' + t.evidence.status)
}

export function sanctuary(w: World, t: Town) {
  const m = t.temple
  if (!m) return ''
  return `<section class="sanctuary"><h4>Temple of ${faith(m.faith)}</h4>
  <div class="facts">
    <div><small>Temple treasury</small>${count(m.treasury)} silver</div>
    <div><small>Influence</small>${count(m.influence)} / 100</div>
  </div>
  <p>Priority · ${text(agendas[m.agenda] ?? m.agenda)}</p>
  ${m.prayer ? '<h4>Prayer until year ' + m.prayer.until + '</h4>' + appeal(t, 'prayer') : ''}
  ${m.law ? '<h4>Commandment until year ' + m.law.until + '</h4>' + appeal(t, 'law') : ''}
  ${t.evidence ? '<h4>Temple inquiry</h4>' + finding(t) : ''}
  ${m.last ? entry(m.last, m.last.text) : ''}
  ${t.claim?.forgery ? entry(t.claim.forgery, 'Read the false claim to the sign at ' + t.name) : ''}</section>`
}

export function church(w: World, name: string) {
  if (!w.oracle) return ''
  const seats = w.towns
    .filter((t) => t.temple.faith === name)
    .sort((a, b) => b.temple.treasury - a.temple.treasury)
  const f = w.faiths[name]
  const patron = f?.lostPatron ?? (w.gods[f?.patron]?.died ? w.gods[f.patron].name : null)
  const r = f?.relic
  const relic = r
    ? `<section class="relic"><h4>Relic of ${text(r.domain)} · ${text(r.name)}</h4>
    <p>Kept at ${town(w.towns[r.site])}. ${r.successor ? text(r.successor) + ' claimed the relic.' : 'The seat is vacant.'}
    ${r.claimant ? text(r.claimant) + ' disputed the claim.' : ''}</p>
    ${entry(r, 'The death of ' + name)}
    ${r.birth ? entry(r.birth, 'The birth of ' + r.successor) : ''}</section>`
    : ''
  const legacy =
    relic ||
    (patron
      ? '<h4>Faith of a departed god</h4><p>The rites of ' + text(patron) + ' outlived their patron.</p>'
      : '')
  if (!seats.length) return legacy
  const silver = seats.reduce((total, t) => total + t.temple.treasury, 0)
  return `<section class="parishes">${legacy}<h4>Temple treasuries · ${count(silver)} silver</h4>
   ${seats.map((t: Town) => link('town:' + t.id, `<span>${t.name}<small>${agendas[t.temple.agenda] ?? text(t.temple.agenda)}</small></span>${count(t.temple.treasury)}${icon('next')}`, 'parish')).join('')}
   </section>`
}
