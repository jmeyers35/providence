export function sprite(canvas) {
  canvas.height = canvas.width = 16
  const c = canvas.getContext('2d')
  const box = (x, y, w, h, col) => {
    c.fillStyle = col
    c.fillRect(x, y, w, h)
  }
  const black = '#151922',
    gold = '#ffcb2e',
    blue = '#1559be',
    white = '#ffffed',
    red = '#be2e1f'
  const art = canvas.dataset.art
  if (art === 'graph') {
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
export function menu(page) {
  const params = new URLSearchParams(location.search)
  if (['sample', 'trial', 'study', 'palette'].some((k) => params.has(k))) {
    history.replaceState(null, '', page === 'atlas' ? './?view=atlas' : location.pathname)
  }
  const atlas = page === 'atlas',
    classic = page === 'classic',
    ledger = page === 'ledger'
  const links = [
    ['classic', 'Towns', './classic.html'],
    ['home', 'Atlas', './?view=atlas'],
    ['realms', 'Realms', './?view=realms'],
    ['faiths', 'Faiths', './?view=faiths'],
    ['gods', 'Pantheon', './?view=gods'],
    ['ledger', 'Ledger', './ledger.html'],
  ]
  const items = links
    .map(([key, title, url]) => {
      if (atlas) return `<button data-do="${key}">${title}</button>`
      if (ledger && key !== 'classic')
        return `<button data-page="${key === 'home' ? '' : key}" class="${key === 'ledger' ? 'active' : ''}">${title}</button>`
      return `<a href="${url}" class="${key === page ? 'active' : ''}" ${key === 'ledger' ? 'id="ledger"' : ''}>${title}</a>`
    })
    .join('')
  const right = atlas
    ? '<button data-do="away" id="recap" aria-label="While away"><span>While away</span></button><button data-do="info" aria-label="About Providence">?</button>'
    : '<a href="./?view=away" id="recap">While away</a>' +
      (classic ? '<span id="date">Loading…</span>' : '')
  document.querySelector('header').innerHTML =
    `<button class="brand" ${classic ? 'id="about"' : atlas ? 'data-do="info"' : ''}><canvas data-art="world"></canvas>Providence</button><nav aria-label="World views">${items}</nav><div class="actions">${right}</div>`
  if (ledger) document.querySelector('.brand').onclick = () => (location.href = './')
  document.querySelectorAll('[data-art]').forEach(sprite)
}
