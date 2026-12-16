import { menu } from './desktop.js'

type Span = { since: number; until: number }
type Entry = Span & { title: string }
type Book = {
  contents: Entry[]
  pending?: Span & { lastAttempt?: { year: number; reason: string } }
  chapter: (Entry & { paragraphs: { text: string; events: number[] }[] }) | null
  sources: { id: number; year: number; title: string }[]
}

menu('lorebook')
const status = document.querySelector<HTMLElement>('#status')
const contents = document.querySelector<HTMLDetailsElement>('#contents')
const article = document.querySelector('article')
const esc = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const years = (e: Span) => `Years ${e.since}–${e.until}`

function render({ chapter, contents: entries, sources, pending }: Book) {
  if (pending) {
    const last = pending.lastAttempt
    const message = !last
      ? 'The Historian has yet to publish this chapter.'
      : last.reason === 'rejected'
        ? `The draft from year ${last.year} needs revision.`
        : `The Historian will try again after an unsuccessful attempt in year ${last.year}.`
    status.innerHTML = `<strong>${years(pending)}</strong> · ${message} <a href="./?view=gazette">Read the Gazette</a>`
  } else if (!chapter) {
    status.innerHTML =
      'The first chapter is still unwritten. <a href="./?view=atlas">Read the Chronicle</a>'
  }
  if (!chapter) return
  const index = entries.findIndex((entry) => entry.until === chapter.until)
  document.title = chapter.title + ' · Providence Lorebook'
  document.querySelector('#position').textContent = `Chapter ${index + 1} of ${entries.length}`
  contents.querySelector('ol').innerHTML = entries
    .map(
      (entry, i) => `<li><a href="?chapter=${entry.until}" ${i === index ? 'aria-current="page"' : ''}>
      ${esc(entry.title)} <span>${years(entry)}</span></a></li>`,
    )
    .join('')
  const notes = chapter.paragraphs.map(({ events }, i) => {
    const links = events.map((id) => {
      const e = sources.find((source) => source.id === id)
      return `<a href="./?year=${e.year}&event=${e.id}">Year ${e.year} · ${esc(e.title)}</a>`
    })
    return `<li id="note-${i + 1}">${links.join('')}</li>`
  })
  const paragraphs = chapter.paragraphs.map(
    ({ text }, i) =>
      `<p>${esc(text)}<sup><a href="#note-${i + 1}" aria-label="Sources for paragraph ${i + 1}">[${i + 1}]</a></sup></p>`,
  )
  const prev = entries[index - 1],
    next = entries[index + 1]
  article.querySelector('section').innerHTML = `
    <div class="years">${years(chapter)}</div>
    <h1>${esc(chapter.title)}</h1>
    ${paragraphs.join('')}
    <details><summary>Chronicle sources</summary><ol>${notes.join('')}</ol></details>
    <footer>
      ${prev ? `<a rel="prev" href="?chapter=${prev.until}">‹ Previous chapter</a>` : ''}
      ${next ? `<a rel="next" href="?chapter=${next.until}">Next chapter ›</a>` : '<a href="./?view=gazette">Latest Gazette ›</a>'}
    </footer>`
  status.hidden = !pending
  contents.hidden = article.hidden = false
  contents.open = matchMedia('(min-width: 761px)').matches
  const current = contents.querySelector<HTMLElement>('[aria-current]')
  if (current) contents.querySelector('ol').scrollTop = current.offsetTop - 60
}

async function openBook() {
  const year = new URLSearchParams(location.search).get('chapter')
  const response = await fetch(
    '/api/lorebook' + (year === null ? '' : '?chapter=' + encodeURIComponent(year)),
  )
  if (year !== null && (response.status === 400 || response.status === 404)) {
    status.innerHTML = 'Chapter unavailable. <a href="lorebook.html">Start at the beginning</a>'
    return
  }
  if (!response.ok) throw Error('Lorebook unavailable')
  render(await response.json())
}

openBook().catch(() => {
  status.innerHTML = 'Could not open the Lorebook. <a href="">Try again</a>'
})
