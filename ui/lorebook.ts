import { menu, sprite } from './desktop.js'
import { glossary, type Mention } from './glossary.js'

type Span = { since: number; until: number }
type Entry = Span & { title: string }
type Book = {
  contents: Entry[]
  pending?: Span
  chapter: (Entry & { paragraphs: { text: string; events: number[] }[] }) | null
  sources: { id: number; year: number; title: string }[]
}

menu('lorebook')
const status = document.querySelector<HTMLElement>('#status')
const contents = document.querySelector<HTMLDetailsElement>('#contents')
const article = document.querySelector('article')
const esc = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const years = (e: Span) => `Years ${e.since}–${e.until}`

async function annotate({ chapter, sources }: Book) {
  const response = await fetch('/api/world?year=' + chapter.until)
  if (!response.ok) return
  const lookup = glossary(await response.json())
  const card = document.querySelector<HTMLAnchorElement>('#gloss')
  const icon = card.querySelector('canvas')
  let active: HTMLAnchorElement
  let timer: number
  function hide() {
    clearTimeout(timer)
    active?.classList.remove('preview')
    active = null
    card.hidden = true
  }
  const leave = () => (timer = window.setTimeout(hide, 160))
  card.onpointerenter = () => clearTimeout(timer)
  card.onpointerleave = (e) => {
    if (e.pointerType === 'mouse') leave()
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') hide()
  })
  document.addEventListener('pointerdown', (e) => {
    if (e.target !== active && !card.contains(e.target as Node)) hide()
  })
  window.addEventListener('scroll', hide)
  window.addEventListener('resize', hide)

  function mention({ part, term }: Mention) {
    if (!term) return part
    const link = document.createElement('a')
    link.className = 'mention'
    link.href = './?year=' + chapter.until + '&' + term.target
    link.textContent = part
    const label = term.kind + ' · Year ' + chapter.until
    link.setAttribute('aria-description', [term.name, label, term.detail].join('. '))
    function show() {
      hide()
      active = link
      link.classList.add('preview')
      card.href = link.href
      icon.dataset.art = term.art
      sprite(icon)
      card.querySelector('small').textContent = label
      card.querySelector('strong').textContent = term.name
      card.querySelector('span').textContent = term.detail
      card.hidden = false
      const rect = link.getBoundingClientRect()
      const left = rect.left + (rect.width - card.offsetWidth) / 2
      card.style.left = Math.max(8, Math.min(left, innerWidth - card.offsetWidth - 10)) + 'px'
      const above = rect.top - card.offsetHeight - 6
      card.style.top = (above >= 8 ? above : rect.bottom + 6) + 'px'
    }
    link.onpointerenter = (e) => {
      if (e.pointerType === 'mouse') show()
    }
    link.onpointerleave = (e) => {
      if (e.pointerType === 'mouse' && active === link) leave()
    }
    link.onfocus = () => {
      if (link.matches(':focus-visible')) show()
    }
    link.onblur = (e) => {
      if (active === link && e.relatedTarget !== card) hide()
    }
    let previewOnTap = false
    link.onpointerdown = (e) => {
      previewOnTap = e.pointerType !== 'mouse' && active !== link
    }
    link.onclick = (e) => {
      if (previewOnTap && e.detail) {
        e.preventDefault()
        previewOnTap = false
        show()
      }
    }
    return link
  }

  article.querySelectorAll('p').forEach((p, i) => {
    const { text, events } = chapter.paragraphs[i]
    const dates = sources.filter((s) => events.includes(s.id)).map((s) => s.year)
    const nodes = lookup(text, dates).map(mention)
    p.firstChild.replaceWith(...nodes)
  })
}

function render({ chapter, contents: entries, sources, pending }: Book) {
  if (pending) {
    status.innerHTML = `<strong>${years(pending)}</strong> · Awaiting publication. <a href="./?view=gazette">Read the Gazette</a>`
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
  const book: Book = await response.json()
  render(book)
  if (book.chapter) annotate(book).catch((error) => console.warn('Glossary unavailable', error))
}

openBook().catch(() => {
  status.innerHTML = 'Could not open the Lorebook. <a href="">Try again</a>'
})
