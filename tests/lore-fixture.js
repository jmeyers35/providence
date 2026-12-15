export function chapterDraft(lore, title = 'The years of change') {
  const paragraphs = []
  const quarter = Math.ceil((lore.until - lore.since + 1) / 4)
  for (let start = lore.since; start <= lore.until; start += quarter) {
    const span = lore.records.filter((e) => e.year >= start && e.year < start + quarter)
    for (const event of [span[0], span.at(-1)]) {
      const e = event ?? lore.records[0]
      paragraphs.push({
        text: 'In year ' + e.year + ', ' + e.title + '.' + ' Word spread.'.repeat(25),
        events: [e.id],
      })
    }
  }
  return { title, paragraphs }
}
