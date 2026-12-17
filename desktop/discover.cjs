// Local-only passage retrieval. Never include this index or its identifiers in an agent request.
const { randomUUID } = require('node:crypto')
const path = require('node:path')
const notes = require('./notes.cjs')
const wiki = require('./wiki.cjs')
const { parseWeb } = require('./web.cjs')

const ignored = new Set(
  'about above across after again against also always any are around because been before being both but can could did does doing each even few first for from further had has have here how into its just like make many may more most much must new not now only other our out over own paper results same should some study such than that the their them then there these they this those through time two under use used very was were what when where which while who why will with without would you your and note notes reading text source article research findings based using example into evidence show shows between compared whether different effects during week weeks months year years days period later next prior earlier since until follow report fictional stayed often different found through would suggests previous observed possible simple someone something think important including explain understand'.split(
    ' ',
  ),
)
const clean = (s) => s.replace(/\s+/g, ' ').trim()
function words(text) {
  return (
    text
      .normalize('NFC')
      .toLowerCase()
      .match(/[\p{L}\p{N}]{3,}/gu) || []
  )
    .filter((w) => !ignored.has(w) && !/^(\d+)$/.test(w))
    .map((w) => (w.length > 5 ? w.replace(/ies$/, 'y').replace(/(?<![sui])s$/, '') : w))
}
const states = new WeakMap()
function state(vault) {
  if (!states.has(vault))
    states.set(vault, { pdfs: new Map(), batches: new Map(), documents: new Map() })
  return states.get(vault)
}
function rememberPdf(vault, name, pdf) {
  if (!/\.pdf$/i.test(name)) throw Error('Choose a PDF.')
  const info = wiki.excerpt(vault, name, pdf, true)
  const cache = state(vault).pdfs
  cache.set(name, info)
  if (cache.size > 120) cache.delete(cache.keys().next().value)
}
function segment(pages, includeContext) {
  const parts = []
  for (const { page, text } of pages) {
    const paragraphs = text.split(/\r?\n\s*\r?\n/g)
    for (const [i, p] of paragraphs.entries()) {
      const prose = clean(p)
      if (prose.length < 8 || (/^#{1,6} [^#]+$/.test(prose) && !p.trim().includes('\n'))) continue
      for (let at = 0; at < prose.length; at += 490) {
        let quote = prose.slice(at, at + 570).trim()
        if (includeContext && at === 0 && quote.length > 60 && quote.length < 320) {
          const next = clean(paragraphs[i + 1] || '')
          if (next && !next.startsWith('#') && quote.length + next.length < 570) quote += ' ' + next
        }
        if (quote.length >= 8)
          parts.push({ page, paragraph: i + 1, text: quote, terms: new Set(words(quote)) })
      }
    }
  }
  return parts
}
function document(cache, key, hash, pages) {
  const old = cache.get(key)
  if (old?.hash === hash) return old.parts
  const parts = segment(pages, key.startsWith('source/'))
  if (cache.size >= 600) cache.delete(cache.keys().next().value)
  if (parts.length < 500) cache.set(key, { hash, parts })
  return parts
}
function collect(vault, name, personal) {
  const { documents, pdfs } = state(vault)
  const records = [],
    missing = [],
    pending = []
  const citations = new Map()
  let stale = 0
  const views = wiki.view(vault)
  for (const topic of views.pages)
    for (const entry of topic.entries) {
      if (entry.missing) {
        stale++
        continue
      }
      if (!citations.has(entry.name)) citations.set(entry.name, [])
      citations.get(entry.name).push({ ...entry, topic: topic.title })
    }
  const originals = new Set()
  const urls = new Set()
  const names = vault.sources()
  if (name && !names.includes(name)) throw Error('The selected reading moved. Reopen it first.')
  // Process the current work first so a duplicate import can never displace it.
  for (const file of name ? [name, ...names.filter((f) => f !== name)] : names) {
    try {
      // Do not load a large PDF just to learn it has no local text yet.
      if (/\.pdf$/i.test(file) && !pdfs.has(file) && !citations.has(file)) {
        pending.push(file)
        continue
      }
      const source = vault.open(file, false)
      const hash = wiki.digest(source.body)
      const current = (citations.get(file) || []).filter((c) => c.hash === hash)
      stale += (citations.get(file) || []).length - current.length
      const web = parseWeb(source.body)
      const text = source.pdf ? '' : (web?.text ?? source.body)
      const identity = source.pdf ? hash : wiki.digest(clean(text))
      if ((originals.has(identity) && (source.pdf || text.trim())) || (web && urls.has(web.url)))
        continue
      if (web && text.trim()) urls.add(web.url)
      originals.add(identity)
      let pages = []
      if (source.pdf) {
        const cached = pdfs.get(file)
        if (cached?.hash === hash) pages = cached.pages
        else pending.push(file)
      } else if (text.trim()) pages = [{ page: 1, text }]
      else missing.push(file)
      // Wiki summaries can lead to a passage but can never substitute for its source.
      const parts = current.map((c) => ({
        page: c.page,
        text: c.quote,
        topic: c.topic,
        terms: new Set(words(c.quote)),
        context: words(c.topic + ' ' + c.summary),
      }))
      if (pages.length) parts.push(...document(documents, 'source/' + file, hash, pages))
      if (parts.length)
        records.push({
          name: file,
          type: 'reading',
          parts,
          hash,
          identity,
          title: web?.title || path.parse(file).name,
        })
    } catch {
      missing.push(file)
    }
  }
  const graph = personal ? notes.index(vault) : null
  const currentNote = name ? notes.readingPath(vault, name) : null
  if (graph)
    for (const n of graph.nodes) {
      try {
        const body = notes.read(vault, n.id)
        if (!body?.trim()) continue
        const hash = wiki.digest(body)
        const parts = document(documents, 'note/' + n.id, hash, [{ page: 1, text: body }])
        if (parts.length)
          records.push({
            name: n.id,
            type: 'note',
            title: n.title,
            hash,
            identity: wiki.digest(clean(body)),
            parts,
            modified: n.modified,
          })
      } catch {
        missing.push(n.id)
      }
    }
  return { records, graph, currentNote, pending, missing, stale }
}
function entry(doc, part) {
  const { name, title, type, hash, identity, modified } = doc
  const { text, topic, page, paragraph } = part
  return { name, title, type, hash, identity, modified, text, topic, page, paragraph }
}
function rank(data, name, query, selection) {
  const { records, graph } = data
  const current = records.find((r) => r.type === 'reading' && r.name === name)
  const question = words(query)
  const freq = new Map(),
    counts = new Map()
  for (const r of records) {
    const tokens = new Set(words(r.title))
    for (const part of r.parts) {
      for (const t of part.terms) {
        tokens.add(t)
        if (r === current) counts.set(t, (counts.get(t) || 0) + 1)
      }
    }
    for (const t of tokens) freq.set(t, (freq.get(t) || 0) + 1)
  }
  const weight = (t) => 1 + Math.log((records.length + 1) / (1 + (freq.get(t) || 0)))
  const signal = new Set(question)
  if (!query && current) {
    for (const w of words(current.title)) signal.add(w)
    const terms = [...counts.keys()]
      .filter((w) => freq.get(w) > 1)
      .sort((a, b) => counts.get(b) * weight(b) - counts.get(a) * weight(a))
    for (const term of terms.slice(0, 45)) signal.add(term)
  }
  function score(doc, part, signals) {
    const title = words(doc.title + ' ' + (part.topic || ''))
    const terms = new Set(part.terms)
    // Explicit queries can target a title or a topic even if the source uses different wording.
    if (query) for (const word of title) terms.add(word)
    if (part.context) for (const word of part.context) terms.add(word)
    const shared = [...terms].filter((w) => signals.has(w))
    let value = shared.reduce(
      (n, t) => n + weight(t) * (part.terms.has(t) ? (title.includes(t) ? 1.6 : 1) : 0.65),
      0,
    )
    if (query && part.text.toLowerCase().includes(query.toLowerCase())) value *= 1.6
    if (part.topic) value *= 1.14
    return { value, shared }
  }
  const requiredTerms = query
    ? Math.min(3, Math.max(2, Math.ceil(question.length / 4)))
    : signal.size >= 12
      ? 3
      : 2
  const hits = []
  for (const doc of records) {
    if (doc === current || doc.identity === current?.identity) continue
    let best
    for (const part of doc.parts) {
      const { value, shared } = score(doc, part, signal)
      if (!value || shared.length < Math.min(signal.size, requiredTerms)) continue
      if (!best || best.value < value)
        best = {
          ...entry(doc, part),
          value,
          shared: shared.sort((a, b) => weight(b) - weight(a)).slice(0, 6),
        }
    }
    if (best) {
      const citation = doc.parts.find(
        (p) => p.topic && best.page === p.page && best.text.includes(p.text),
      )
      if (citation && !best.topic) {
        best.topic = citation.topic
        best.wikiQuote = citation.text
      }
      hits.push(best)
    }
  }
  hits.sort((a, b) => b.value - a.value)
  const neighbors = new Set()
  if (graph) {
    const seeds = new Set([
      data.currentNote,
      ...hits
        .filter((h) => h.type === 'note')
        .slice(0, 2)
        .map((h) => h.name),
    ])
    for (const edge of graph.edges) {
      if (seeds.has(edge.from)) neighbors.add(edge.to)
      if (seeds.has(edge.to)) neighbors.add(edge.from)
    }
    for (const hit of hits)
      if (hit.type === 'note' && neighbors.has(hit.name)) {
        hit.linked = true
        hit.value *= 1.15
      }
    hits.sort((a, b) => b.value - a.value)
  }
  const readings = hits.filter((h) => h.type === 'reading').slice(0, 10)
  const personal = hits.filter((h) => h.type === 'note').slice(0, 8)
  const results = [...readings, ...personal]
  const anchors = []
  if (current) {
    const candidates = [...results.slice(0, 5), ...personal.slice(0, 2)]
    // Let the reader choose the anchor, including when an old question points
    // to a different part of the reading than the highest ranked passage.
    for (const seed of [null, ...candidates]) {
      const signals = seed ? new Set(seed.shared) : signal
      let best
      for (const part of current.parts) {
        const { value } = score(current, part, signals)
        if (value && (!best || best.value < value)) best = { ...entry(current, part), value }
      }
      if (best && !anchors.some((a) => a.text === best.text)) anchors.push(best)
    }
    if (!anchors.length && !query) anchors.push(entry(current, current.parts[0]))
    // When the query is a literal selection, offer that text verbatim first.
    const exact = clean(query)
    const original =
      selection &&
      exact.length >= 8 &&
      current.parts.find((p) => !p.topic && p.text.includes(exact))
    if (original && anchors[0]?.text !== exact)
      anchors.unshift({ ...entry(current, original), text: exact })
  }
  return { anchors: anchors.slice(0, 5), results }
}
function discover(
  vault,
  { name = null, query = '', personal = true, preview = false, selection = false },
) {
  if (typeof query !== 'string' || query.length > 500)
    throw Error('Search with up to 500 characters.')
  const data = collect(vault, name, personal)
  const { anchors, results } = rank(data, name, query.trim(), selection)
  if (preview) return { count: results.length }
  const batch = randomUUID()
  const refs = [...anchors, ...results].map((r, i) => ({ ...r, key: 'p' + i }))
  const batches = state(vault).batches
  if (batches.size >= 12) batches.delete(batches.keys().next().value)
  batches.set(batch, refs)
  const visible = refs.map(({ hash, identity, value, wikiQuote, shared, ...rest }) => {
    // Display the original words, rather than the stems used internally for matching.
    const tokens =
      (rest.text + ' ' + rest.title + ' ' + (rest.topic || '')).match(/[\p{L}\p{N}]{3,}/gu) || []
    const matched = shared?.map((t) => tokens.find((w) => words(w)[0] === t) || t)
    return { ...rest, matched }
  })
  return {
    batch,
    anchors: visible.slice(0, anchors.length),
    results: visible.slice(anchors.length),
    pending: data.pending,
    missing: data.missing,
    stale: data.stale,
    notes: data.graph?.nodes.length || 0,
    skipped: data.graph?.skipped || 0,
    readings: data.records.filter((r) => r.type === 'reading').length,
  }
}
function verify(vault, refs) {
  for (const ref of refs) {
    const body =
      ref.type === 'note' ? notes.read(vault, ref.name) : vault.open(ref.name, false).body
    if (body == null || wiki.digest(body) !== ref.hash)
      throw Error('Evidence changed. Refresh Connections and compare again.')
    if (
      ref.topic &&
      !wiki
        .view(vault)
        .pages.some(
          (p) =>
            p.title === ref.topic &&
            p.entries.some(
              (c) =>
                c.hash === ref.hash &&
                c.quote === (ref.wikiQuote || ref.text) &&
                c.name === ref.name,
            ),
        )
    )
      throw Error('Wiki evidence changed. Refresh Connections.')
  }
}
function selected(vault, batch, keys) {
  const list = state(vault).batches.get(batch)
  if (!list || !Array.isArray(keys) || keys.length < 2 || keys.length > 5)
    throw Error('Refresh and select two to five distinct passages.')
  const refs = keys.map((key, i) => {
    const r = list.find((item) => item.key === key)
    if (!r) throw Error('Unknown evidence. Refresh Connections.')
    return { ...r, ref: 'e' + (i + 1) }
  })
  if (new Set(refs.map((r) => r.identity)).size !== refs.length)
    throw Error('Choose passages from different documents.')
  verify(vault, refs)
  return refs
}
module.exports = { discover, selected, verify, rememberPdf }
