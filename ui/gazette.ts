import type { World, ChronicleEvent } from './engine.js'
import { generate } from './engine.js'
import { heights } from './kernel.js'
import { census } from './society.js'
import { sprite } from './desktop.js'
import { headlines, period, type Chapter, type Story } from './chronicle.js'
import { compare, type Outcome } from './compare.js'

type Interest = { key: string; label: string; year: number; command: string }
type Article = { id: number; headline: string; sentences: { event: number; text: string }[] }
type Edition = { year: number; editor: string; leads: number[]; articles?: Article[] }
type Dispatch = Story & { article?: Article }
type Paper = {
  since: number
  until: number
  records: Chapter[]
  editions: Edition[]
  years?: number[]
  next?: number
}
export type Page = {
  since: number
  until: number
  edition?: boolean
  story?: number
  before?: number
  returning?: boolean
  expanded?: boolean
  compared?: string
  scroll?: number
  focus?: string
}
type Frame = (year: number) => Promise<World>
type Read = (path: string) => Promise<any>

const penName = 'Sable Rook'
const interests = new Map<string, Interest>()
const esc = (s: unknown) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const button = (command: string, text: string, style = 'ink') =>
  `<button class="${style}" data-do="${esc(command)}">${esc(text)}</button>`
const signed = (n: number) => (n > 0 ? '+' : '') + n.toLocaleString('en-US')
const visit = (e: ChronicleEvent, text = 'Year ' + e.year + ' · ' + e.title) =>
  button('visit:' + e.year + ',' + e.id, text, 'ink event')
const storageKey = (w: World) => 'gazette-' + w.seed
export function readFollows(w: World) {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey(w)))
    if (Array.isArray(saved)) {
      for (const item of saved)
        if (item && typeof item.key === 'string' && typeof item.command === 'string')
          interests.set(item.key, item)
    } else {
      const id = JSON.parse(localStorage.getItem('follow-' + w.seed))
      if (Number.isInteger(id) && w.realms[id])
        interests.set('realm:' + id, {
          key: 'realm:' + id,
          label: w.realms[id].name,
          year: w.year,
          command: 'realm:' + id,
        })
    }
  } catch {}
}

export function follow(w: World, key: string, label: string, command: string) {
  const item = { key, label, command, year: w.year }
  const action = key.startsWith('realm:')
    ? 'follow:' + key.slice(6)
    : 'subscribe:' + encodeURIComponent(JSON.stringify(item))
  return button(action, (interests.has(key) ? 'Unfollow ' : 'Follow ') + label, 'bordered subscription')
}
export function toggle(w: World, encoded: string, realm?: number) {
  const item: Interest =
    realm == null
      ? JSON.parse(decodeURIComponent(encoded))
      : { key: 'realm:' + realm, label: w.realms[realm].name, year: w.year, command: 'realm:' + realm }
  if (!interests.delete(item.key)) interests.set(item.key, item)
  try {
    localStorage.setItem(storageKey(w), JSON.stringify([...interests.values()]))
  } catch {}
}

function record(year: number, command: string, label: string) {
  return button('record:' + year + ',' + encodeURIComponent(command), label)
}
function sources(w: World, e: Chapter) {
  const god = w.gods[e.god],
    person = w.people?.[e.person]
  const links = [record(e.year, 'town:' + e.site, w.towns[e.site].name)]
  for (const id of new Set([e.realm, e.to]))
    if (w.realms[id]) links.push(record(e.year, 'realm:' + id, w.realms[id].name))
  if (person) links.push(record(e.year, 'person:' + person.id, person.name + ' of House ' + person.house))
  if (god) links.push(record(e.year, 'god:' + god.id, god.name))
  if (e.faith && w.faiths?.[e.faith])
    links.push(record(e.year, 'rite:' + encodeURIComponent(e.faith), e.faith))
  return `<div class="byline">Year ${e.year} · ${links.join(' · ')}</div>`
}

function news(e: Chapter, article?: Article, events: Chapter[] = []) {
  if (article) {
    const lines = article.sentences.map((line) => {
      const source = events.find((event) => event.id === line.event)
      return esc(line.text) + ' ' + visit(source, '#' + source.id)
    })
    const quote =
      e.speech && e.speaker
        ? `<p><b>${esc(e.speaker)} said</b> “${esc(e.speech)}” ${visit(e, '#' + e.id)}</p>`
        : ''
    return `<div class="article-copy"><small><span title="Written by Inkling from the Gazette archives">By ${penName}</span> · ${visit(e, 'Source #' + e.id)}</small>
      <p>${lines.join(' ')}</p>${quote}</div>`
  }
  const quote = e.speech && e.speaker && e.text.startsWith('“' + e.speech + '”')
  if (!quote) return `<p>${esc(e.text)} ${visit(e, '#' + e.id)}</p>`
  return `<p><b>${esc(e.speaker)} said</b> “${esc(e.speech)}” ${visit(e, '#' + e.id)}</p>
    <p><b>On the ground</b> ${esc(e.text.slice(e.speech.length + 2).trim())} ${visit(e, '#' + e.id)}</p>`
}

function chapter(e: Chapter) {
  return `<li>${visit(e)}${e.cause ? ' · ' + button('visit:' + e.causeYear + ',' + e.cause, 'Recorded cause #' + e.cause) : ''}${e.act ? ' · ' + button('visit:' + e.year + ',' + e.act, 'Answered by #' + e.act) : ''}</li>`
}
const compareButton = (e: Chapter, until: number) =>
  e.speech && e.god != null && e.kind && until > e.year
    ? button(
        'compare:' + e.year + ',' + e.id + ',' + Math.min(until, e.year + 4),
        'What if they abstained?',
        'bordered',
      )
    : ''
function art(e: Chapter) {
  const name =
    e.god != null
      ? 'sun'
      : ['war', 'revolt'].includes(e.type)
        ? 'flag'
        : e.type === 'market'
          ? 'graph'
          : 'keep'
  return `<canvas class="woodcut" data-art="${name}" aria-hidden="true"></canvas>`
}

function feature(s: Dispatch, w: World, all: Chapter[], until: number) {
  const e = s.lead
  const answer = all.find((a) => a.act === e.id)
  const petition = answer && all.find((a) => a.id === answer.cause)
  const effects = all
    .filter((a) => a.cause === e.id)
    .sort((a, b) => Number(b.type === 'war') - Number(a.type === 'war'))
  const wars = effects.filter((a) => a.type === 'war')
  const campaign =
    wars.length > 1 &&
    w.realms[wars[0].to] &&
    w.realms[wars[0].realm] &&
    wars.every((a) => a.to === wars[0].to && a.realm === wars[0].realm)
  const covered = new Set(s.article?.sentences.map((line) => line.event))
  const otherEffects = effects.filter((a) => !covered.has(a.id))
  const title =
    s.article?.headline ??
    (campaign
      ? `${w.realms[wars[0].to].name} takes ${wars.map((a) => w.towns[a.site].name).join(' and ')} from ${w.realms[wars[0].realm].name}`
      : e.title)
  const place = esc(w.towns[e.site].name)
  const through = Math.max(
    e.year,
    ...effects.filter((a) => (campaign && a.type === 'war') || covered.has(a.id)).map((a) => a.year),
  )
  const dateline = through > e.year ? 'Years ' + e.year + '–' + through : 'Year ' + e.year
  const petitionLink = petition
    ? visit(petition) + ' · ' + esc(petition.text)
    : answer
      ? button('visit:' + answer.causeYear + ',' + answer.cause, 'The petition')
      : ''
  return `<section class="lead">${art(e)}<small>${s.personal ? 'Following · ' : ''}${place} / ${dateline}</small>
    <h2>${esc(title)}</h2>
    ${answer ? `<p>${petitionLink} ${visit(answer, answer.title)}.</p>` : ''}
    ${campaign && !s.article ? visit(e, e.title) : ''}${news(e, s.article, s.events)}
    ${
      otherEffects.length
        ? `<p><b>Consequences recorded in the archive</b></p><ul>${otherEffects
            .slice(0, 3)
            .map((a) => `<li>${visit(a, 'Year ' + a.year + ' · #' + a.id)} ${esc(a.text)}</li>`)
            .join('')}</ul>`
        : ''
    }
    ${sources(w, e)}
    ${petition?.person != null ? record(petition.year, 'person:' + petition.person, 'Meet the petitioner · ' + petition.year) : ''}
    <div class="press-tools">${button('story:' + e.id, 'Read the story', 'bordered')} ${follow(w, 'story:' + s.story, 'story', 'story:' + e.id)} ${compareButton(e, until)}</div>
    <div id="comparison" aria-live="polite"></div></section>`
}

function brief(s: Dispatch) {
  const e = s.lead
  return `<section class="brief">${art(e)}<small>${s.personal ? 'Following · ' : ''}Year ${e.year}</small>
    <h3>${visit(e, s.article?.headline ?? e.title)}</h3>${news(e, s.article, s.events)}${button('story:' + e.id, 'Trace this story ›')}</section>`
}

function subscriptions() {
  const items = [...interests.values()].map((i) =>
    i.command.startsWith('story:')
      ? button(i.command, i.label + ' #' + i.key.slice(6) + ' · Following')
      : record(i.year, i.command, i.label + ' · Following'),
  )
  return items.length ? `<div class="press-tools">${items.join(' ')}</div>` : ''
}

async function storyPage(page: Page, read: Read, frame: Frame, records: Chapter[], latest: number) {
  const { story, until, before } = page
  const list: Chapter[] = await read(
    `gazette?event=${story}&until=${until}${before ? '&before=' + before : ''}`,
  )
  if (!list.length) return '<p>No chapters at this date.</p>'
  const lead = list.find((a) => a.id === story) ?? list.at(-1)
  const tags = new Set(list.flatMap((e) => e.tags))
  const related = records
    .filter((e) => e.story !== lead.story && e.tags.some((t) => tags.has(t) && !t.startsWith('realm:')))
    .slice(-6)
  const w = await frame(lead.year)
  return `<h2>${esc(lead.title)}</h2>${sources(w, lead)}${news(lead)}
    <div class="press-tools">${follow(w, 'story:' + lead.story, 'story', 'story:' + lead.id)} ${compareButton(lead, until)} ${until < latest ? button('latest:' + lead.id, 'Continue through today', 'bordered') : ''}</div><div id="comparison" aria-live="polite"></div>
    <h3>Story #${lead.story} · From the archives</h3>
    ${list.length === 80 ? button('earlier:' + list[0].id, 'Earlier chapters') : ''}
    <ol>${list.map(chapter).join('')}</ol>
    ${related.length ? '<h3>Related people, places and institutions</h3><p>These records share a subject. No causal link is implied.</p>' + related.map((e) => visit(e)).join('<br>') : ''}`
}

function mapPlate(w: World, site: number) {
  return `<figure>${button('record:' + w.year + ',' + encodeURIComponent('town:' + site), w.towns[site].name + ' · Year ' + w.year)}
    <canvas width="160" height="104" data-map="${w.year}" data-site="${site}" aria-label="Territories in year ${w.year}. ${esc(w.towns[site].name)} marked by a cross."></canvas>
    <figcaption>${esc(w.realms[w.towns[site].realm].name)} · ${w.towns[site].pop.toLocaleString('en-US')} residents</figcaption></figure>`
}

export function illustrate(container: HTMLElement, frames: Map<number, World>) {
  container.querySelectorAll<HTMLCanvasElement>('[data-art]').forEach(sprite)
  container.querySelectorAll<HTMLCanvasElement>('[data-map]').forEach((canvas) => {
    const w = frames.get(+canvas.dataset.map)
    const { sites } = generate(w.seed),
      c = canvas.getContext('2d'),
      { width, height } = canvas
    const elevation = heights(w.seed, width, height)
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const land = elevation[y * width + x] > 0
        let nearest = 0,
          distance = Infinity
        if (land)
          sites.forEach((s, i) => {
            const d = ((s.x - x / width) * 1.32) ** 2 + (s.y - y / height) ** 2
            if (d < distance) {
              distance = d
              nearest = i
            }
          })
        c.fillStyle = land ? w.realms[w.towns[nearest].realm].color : '#b9d6d6'
        c.fillRect(x, y, 1, 1)
      }
    sites.forEach((s, i) => {
      const x = Math.round(s.x * width),
        y = Math.round(s.y * height)
      c.fillStyle = '#172546'
      c.fillRect(x - 1, y - 1, 3, 3)
      c.fillStyle = '#ffffea'
      c.fillRect(x, y, 1, 1)
      if (i === +canvas.dataset.site) {
        for (const n of [2, 1]) {
          c.fillStyle = n === 2 ? '#171824' : '#fffbd2'
          c.fillRect(x - n, y - 5 - n, n * 2 + 1, 11 + n * 2)
          c.fillRect(x - 5 - n, y - n, 11 + n * 2, n * 2 + 1)
        }
      }
    })
  })
}
export async function gazette(page: Page, read: Read, frame: Frame, latest: number) {
  const { edition, story } = page
  const start = Math.max(page.since, page.until - 500)
  const packet: Paper = await read(
    edition ? 'gazette?edition=' + page.until : `gazette?since=${start}&until=${page.until}`,
  )
  const { records, editions, years, next } = packet
  const since = edition ? packet.since : page.since
  const until = packet.until
  const editionPlan = edition && editions[0]
  const issueBar = edition
    ? `<div class="issues" aria-label="Browse editions">
    ${years.length > 1 ? button('edition:' + years[1], '‹ Earlier', 'bordered') : ''}
    <select id="issue" aria-label="Choose an issue">${years.map((y) => `<option value="${y}">Year ${y}</option>`).join('')}</select>
    ${next ? button('edition:' + next, 'Later ›', 'bordered') + button('gazette', 'Latest') : `<span>Next issue · Year ${(Math.floor(until / period) + 1) * period}</span>`}
    </div>`
    : ''
  const date = story
    ? 'Story archive'
    : edition
      ? 'Morning Chronicle · ' +
        (editionPlan?.articles?.length
          ? 'Dispatches'
          : editionPlan?.editor === 'model'
            ? 'Editor’s selection'
            : 'Archive digest')
      : page.returning
        ? 'While you were away'
        : 'Morning Chronicle'
  const frames = new Map<number, World>()
  const heading = `<div class="kicker">${date}</div><div class="sheet"><h1>Providence Gazette</h1>
    <div class="dateline"><span>${story ? 'Through year ' + until : 'Years ' + (since + 1) + ' – ' + until}</span> ${story || edition ? button('away', 'While away') : ''} ${button('live', 'Live atlas ↗')}</div>${issueBar}`
  if (story)
    return {
      frames,
      issue: null,
      html: heading + (await storyPage(page, read, frame, records, latest)) + '</div>',
    }
  const [past, end] = await Promise.all([frame(since), frame(until)])
  const population = (w: World) => w.towns.reduce((sum, t) => sum + t.pop, 0)
  const changed = end.towns.filter((t) => past.towns[t.id].realm !== t.realm)
  const selected: Story[] = editionPlan
    ? editionPlan.leads.map((id) => {
        const lead = records.find((e) => e.id === id)
        return {
          lead,
          story: lead.story,
          events: records.filter((e) => e.story === lead.story),
          personal: false,
        }
      })
    : headlines(records, edition ? new Set() : new Set(interests.keys()))
  const reporting = new Map(editions.flatMap((d) => d.articles ?? []).map((a) => [a.id, a]))
  const [first, ...more]: Dispatch[] = selected.map((story) => {
    const article = reporting.get(story.lead.id)
    if (!article?.sentences.every((line) => story.events.some((e) => e.id === line.event))) return story
    return { ...story, article }
  })
  let front =
    '<p class="quiet">No major turning points in these years. The town registers remain open below.</p>'
  let plates = '',
    watch = ''
  if (first) {
    const e = first.lead
    const [w, thread]: [World, Chapter[]] = await Promise.all([
      frame(e.year),
      read(`gazette?event=${e.id}&until=${until}`),
    ])
    const all = [...new Map([...first.events, ...thread].map((a) => [a.id, a])).values()].sort(
      (a, b) => a.id - b.id,
    )
    front = feature(first, w, all, until)
    const target = all.find((a) => a.cause === e.id && a.type === 'war') ?? e
    const before = await frame(Math.max(0, target.year - 1))
    frames.set(before.year, before)
    frames.set(end.year, end)
    plates = mapPlate(before, target.site) + mapPlate(end, target.site)
    const town = end.towns[target.site]
    watch = `<h3>What to watch</h3><p>Who will hold ${record(until, 'town:' + town.id, town.name)} next winter? ${record(until, 'realm:' + town.realm, end.realms[town.realm].name)} holds the town in year ${until}.</p>`
  }
  const older = Math.floor(until / period) * period
  const shelf = edition
    ? ''
    : editions
        .map((d) =>
          button('edition:' + d.year, 'Year ' + d.year + (d.articles?.length ? ' · ' + penName : '')),
        )
        .join(' ') + (older && !editions.length ? button('edition:' + older, 'Year ' + older) : '')
  const extra = more.slice(3).filter((s) => s.personal)
  const former = census(past)[0][0],
    dominant = census(end)[0][0]
  const faith =
    former !== dominant
      ? '<p>' +
        record(until, 'faiths', dominant) +
        ' overtook ' +
        record(since, 'faiths', former) +
        ' as the largest faith.</p>'
      : ''
  const trade =
    end.economy && until > end.economy.since
      ? '<p>' +
        record(
          until,
          'ledger',
          end.towns.reduce((sum, t) => sum + t.market.exports, 0).toLocaleString('en-US') +
            ' silver in trade in year ' +
            until,
        ) +
        '</p>'
      : ''

  return {
    frames,
    issue: edition ? { since, until } : null,
    html:
      heading +
      `
    <div class="tally">${button('year:' + since, 'Year ' + since)} to ${button('year:' + until, 'year ' + until)} · Population ${signed(population(end) - population(past))} · ${changed.length ? changed.length + (changed.length === 1 ? ' town has' : ' towns have') + ' a different allegiance' : 'No net change in town allegiances'}</div>
    ${!edition && start > since ? `<p>Headlines cover the latest 500 years. ${button('window:' + start, 'Earlier years ›')}</p>` : ''}
    ${edition ? '' : subscriptions()}
    <div class="columns"><div>${front}${watch}</div><div class="briefs">${more.slice(0, 2).map(brief).join('')}${plates ? '<div class="plates">' + plates + '</div>' : ''}${more.slice(2, 3).map(brief).join('')}</div></div>
    ${extra.length ? '<h3>More from your follows</h3>' + extra.map((s) => button('story:' + s.lead.id, 'Year ' + s.lead.year + ' · ' + s.lead.title)).join('<br>') : ''}
    ${faith}${trade}
    ${shelf ? '<div class="press-tools"><b>Morning Chronicle</b> ' + shelf + '</div>' : ''}
    <details><summary>Town registers and source events · ${records.length}</summary>${changed.map((t) => record(until, 'town:' + t.id, t.name + ' · ' + end.realms[t.realm].name)).join(' · ')}
    <ol>${records.map(chapter).join('')}</ol></details></div>`,
  }
}

const summaries = new Map<string, string>()
export async function hypothetical(arg: string, read: Read) {
  if (summaries.has(arg)) return summaries.get(arg)
  const [year, id, until] = arg.split(',').map(Number)
  const [packet, events, end] = await Promise.all([
    read(`ledger?start=${year - 1}&until=${until}`),
    read(`events?since=${year - 1}&until=${until}`),
    read('world?year=' + until),
  ])
  const result = compare(packet, events, end, id)
  const outcome = (
    label: string,
    o: Outcome,
  ) => `<p><b>${label}</b> · ${esc(o.kind)}${o.kind === 'wait' ? '' : ' in ' + esc(o.target)}. ${
    o.changes.length
      ? o.changes
          .map(
            (t) =>
              esc(t.town) +
              ' belongs to ' +
              esc(t.alternate) +
              ' (recorded owner, ' +
              esc(t.recorded) +
              ').',
          )
          .join(' ')
      : 'Town ownership is unchanged.'
  } Population ${signed(o.populationDelta)} relative to history.
    ${o.invalid.length ? 'Ranked replacements in ' + o.invalid.join(', ') + '.' : 'No later decisions replaced.'}</p>`
  const html = `<h3>Hypothetical · Years ${year}–${until}</h3><p>Verified the recorded events and final state first. Only ${button('visit:' + year + ',' + id, 'choice #' + id)} changes. Later decisions stand when legal, otherwise the engine uses its ranked choice.</p>${outcome('Ranked fallback', result.ranked)}${outcome('Abstention', result.abstain)}`
  if (summaries.size >= 16) summaries.delete(summaries.keys().next().value)
  summaries.set(arg, html)
  return html
}
