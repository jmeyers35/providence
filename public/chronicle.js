export function roll(w, id, channel) {
  let v =
    w.seed ^ Math.imul(w.year, 0x7f4a7c15) ^ Math.imul(id, 0xa5cb9243) ^ Math.imul(channel, 0x9e3779b1)
  v = Math.imul(v ^ (v >>> 16), 0x7feb352d)
  v = Math.imul(v ^ (v >>> 15), 0x846ca68b)
  return ((v ^ (v >>> 16)) >>> 0) / 4294967296
}

export function record(w, t, type, title, text, cause = null, extra = {}) {
  const { year } = w
  const id = ++w.serial
  w.events.push({
    year,
    id,
    type,
    title,
    text,
    site: t.id,
    realm: t.realm,
    cause: cause?.id ?? null,
    causeYear: cause?.year ?? null,
    ...extra,
  })
  return { year, id }
}
