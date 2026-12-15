export function chapterDraft(lore, title = 'The years of change') {
  const paragraphs = []
  for (let start = lore.since; start <= lore.until; start += 16) {
    const span = lore.records.filter((e) => e.year >= start && e.year < start + 16)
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
