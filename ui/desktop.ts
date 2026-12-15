export function sprite(canvas: HTMLCanvasElement) {
  canvas.height = canvas.width = 16
  const c = canvas.getContext('2d')
  const box = (x: number, y: number, w: number, h: number, col: string) => {
    c.fillStyle = col
    c.fillRect(x, y, w, h)
  }
  const black = '#151922',
    gold = '#ffcb2e',
    blue = '#1559be',
    white = '#ffffed',
    red = '#be2e1f'
  const art = canvas.dataset.art
  if (art === 'flag') {
    box(2, 0, 2, 16, black)
    box(4, 1, 11, 8, black)
    box(4, 2, 10, 6, red)
    box(7, 3, 3, 4, gold)
    box(6, 4, 5, 2, gold)
    box(0, 14, 7, 2, black)
  } else if (art === 'atlas') {
    box(0, 1, 16, 14, black)
    box(1, 2, 14, 12, '#6ab7e8')
    box(1, 3, 6, 5, '#479630')
    box(4, 7, 3, 5, '#479630')
    box(9, 6, 6, 5, '#479630')
    box(11, 4, 4, 4, '#479630')
    for (const x of [5, 10]) box(x, 2, 1, 12, '#ffffff85')
    box(8, 4, 4, 4, black)
    box(9, 4, 2, 6, red)
    box(8, 5, 4, 2, red)
  } else if (art === 'lorebook') {
    box(1, 0, 14, 16, black)
    box(2, 1, 12, 11, '#973227')
    box(4, 1, 1, 11, gold)
    box(7, 3, 5, 5, gold)
    box(8, 4, 3, 3, red)
    box(3, 13, 11, 2, white)
    box(10, 13, 2, 3, red)
  } else if (art === 'gazette') {
    box(0, 4, 16, 11, black)
    box(1, 5, 2, 9, '#919eaa')
    box(3, 1, 13, 14, black)
    box(4, 2, 11, 12, white)
    box(5, 3, 9, 2, red)
    box(5, 6, 4, 5, blue)
    for (const y of [6, 8, 10]) box(10, y, 4, 1, black)
    box(5, 12, 9, 1, black)
  } else if (art === 'find') {
    for (let x = 0; x < 12; x++)
      for (let y = 0; y < 12; y++) {
        const d = Math.hypot(x - 5.5, y - 5.5)
        if (d < 6) box(x, y, 1, 1, d > 4.3 ? black : '#a3dafe')
      }
    box(3, 3, 3, 2, white)
    for (let i = 0; i < 5; i++) box(i + 8, i + 9, 4, 3, black)
  } else if (art === 'graph') {
    box(0, 1, 16, 14, black)
    box(1, 2, 14, 12, white)
    for (let k = 0; k < 3; k++) {
      box(2 + 4 * k, 9 - 3 * k, 4, 5 + 3 * k, black)
      box(2 + 4 * k, 9 - 3 * k, 3, 4 + 3 * k, [red, blue, '#3cac41'][k])
    }
  } else if (art === 'world' || art === 'sun') {
    for (let i = 0; i < 16; i++)
      for (let j = 0; j < 16; j++) {
        const d = Math.hypot(i - 7.5, j - 7.5)
        if (d < 7.8)
          box(
            i,
            j,
            1,
            1,
            d > 6.8
              ? black
              : art === 'sun'
                ? d > 5
                  ? '#ec7322'
                  : gold
                : Math.sin(i * 0.8 + j * 0.41) + Math.cos(j * 1.2 - i * 0.5) > 0.43
                  ? '#65c134'
                  : blue,
          )
      }
    if (art === 'sun') {
      box(4, 5, 2, 3, black)
      box(10, 5, 2, 3, black)
      box(5, 10, 6, 1, red)
    }
    box(4, 3, 3, 1, white)
  } else if (art === 'books') {
    for (let i = 0; i < 3; i++) {
      box(3 - i, 1 + i * 4, 12, 6, black)
      box(4 - i, 2 + i * 4, 10, 4, [blue, gold, red][i])
      box(6 - i, 4 + i * 4, 8, 1, white)
    }
  } else if (art === 'arrow') {
    for (let j = 1; j < 15; j++) {
      const a = Math.round(7 - Math.abs(j - 7.5))
      box(1 + a, j, 7, 1, black)
      box(2 + a, j, 4, 1, gold)
    }
  } else if (art === 'keep') {
    box(1, 6, 14, 9, black)
    box(2, 7, 12, 7, white)
    box(7, 0, 1, 7, black)
    box(8, 0, 5, 3, red)
    for (let i of [1, 6, 11]) {
      box(i, 4, 4, 3, black)
      box(i + 1, 5, 2, 2, '#919eaa')
      box(i + 1, 8, 2, 2, blue)
    }
    box(6, 11, 4, 4, black)
  } else {
    for (let i = 0; i < 6; i++) box(9 + i, 9 + i, 3, 3, black)
    for (let i = 0; i < 12; i++)
      for (let j = 0; j < 12; j++) {
        const r = Math.hypot(i - 5.5, j - 5.5)
        if (r < 6) box(i, j, 1, 1, r > 4.9 ? black : '#aff4ff')
      }
    box(3, 5, 6, 2, black)
    if (art === 'in') box(5, 3, 2, 6, black)
  }
}
export function menu(page: 'atlas' | 'ledger' | 'classic' | 'lorebook') {
  const params = new URLSearchParams(location.search)
  if (['sample', 'trial', 'study', 'palette'].some((k) => params.has(k))) {
    history.replaceState(null, '', page === 'atlas' ? './?view=atlas' : location.pathname)
  }
  const atlas = page === 'atlas',
    classic = page === 'classic',
    ledger = page === 'ledger'

  const links = [
    ['home', 'Atlas', './', 'atlas', 'World map and chronicle'],
    ['gazette', 'Gazette', './?view=gazette', 'gazette', 'Read the latest issue'],
    ['lorebook', 'Lorebook', './lorebook.html', 'lorebook', 'Read the history of Providence'],
    ['classic', 'Towns', './classic.html', 'keep', 'Explore a live town and its census'],
    ['realms', 'Realms', './?view=realms', 'flag', 'Rulers, dynasties and territories'],
    ['faiths', 'Faiths', './?view=faiths', 'books', 'Religions, temples and teachings'],
    ['gods', 'Gods', './?view=gods', 'sun', 'Pantheon, prayers and divine acts'],
    ['ledger', 'Economy', './ledger.html', 'graph', 'Market ledger, trade and prices'],
  ]
  const art = (name: string) => `<canvas aria-hidden="true" data-art="${name}"></canvas>`
  const items = links
    .map(([key, title, url, image, hint]) => {
      const attrs = `title="${hint}"${key === page ? ' class="active" aria-current="page"' : ''}`
      const label = art(image) + title
      if (key === 'lorebook') return `<a href="${url}" ${attrs}>${label}</a>`
      if (atlas) return `<button data-do="${key}" ${attrs}>${label}</button>`
      if (ledger && key !== 'classic' && key !== 'gazette')
        return `<button data-page="${key === 'home' ? '' : key}" ${attrs}>${label}</button>`
      return `<a href="${url}" ${attrs} ${key === 'ledger' ? 'id="ledger"' : ''}>${label}</a>`
    })
    .join('')
  const find =
    art('find') + '<span>Find</span><span class="hint">people, places, events…</span><kbd>/</kbd>'
  const right = atlas
    ? `<button data-do="find" id="find" title="Search the atlas (/)">${find}</button>
       <button data-do="info" aria-label="Atlas guide" title="Atlas guide">?</button>`
    : `<a id="find" href="./?view=find" title="Search the atlas">${find}</a>` +
      (classic
        ? '<span id="date">Loading…</span><button id="about" aria-label="Town guide" title="Town guide">?</button>'
        : '')
  document.querySelector('header').innerHTML =
    `<a class="brand" href="./" title="Live atlas">${art('world')}Providence</a><nav aria-label="World views">${items}</nav><div class="actions">${right}</div>`
  document.querySelectorAll<HTMLCanvasElement>('[data-art]').forEach(sprite)
  document.addEventListener('keydown', (e) => {
    if (
      e.key !== '/' ||
      e.altKey ||
      e.ctrlKey ||
      e.metaKey ||
      document.querySelector('dialog[open]') ||
      (e.target instanceof Element && e.target.matches('input,select,textarea'))
    )
      return
    e.preventDefault()
    document.querySelector<HTMLElement>('#find').click()
  })
}
