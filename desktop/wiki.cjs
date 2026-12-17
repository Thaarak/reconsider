const fs = require('node:fs')
const path = require('node:path')
const { randomUUID, createHash } = require('node:crypto')
const { z } = require('zod')
const { readText, writeNew, sourceName } = require('./vault.cjs')
const { parseWeb } = require('./web.cjs')

const clean = (s) => s.replace(/\s+/g, ' ').trim()
const digest = (s) => createHash('sha256').update(s).digest('hex')
const title = z
  .string()
  .trim()
  .min(1)
  .max(76)
  .regex(/^[\p{L}\p{N}][\p{L}\p{N} ,’'&()–-]*$/u)
const claim = z
  .object({
    topic: title,
    summary: z.string().trim().min(1).max(850),
    quote: z.string().trim().min(8).max(600),
    page: z.number().int().positive(),
  })
  .strict()
const claims = z.array(claim).min(1).max(12)
const record = z.object({
  name: z.string().refine((s) => {
    try {
      return !!sourceName(s)
    } catch {
      return false
    }
  }),
  hash: z.string().regex(/^[a-f0-9]{64}$/),
  at: z.string(),
  by: z.string(),
  claims,
})
const history = z.array(record)
const escape = (s) =>
  s
    .replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c])
    .replace(/[\\[\]!*_`#|~]/g, '\\$&')
const link = (s) => encodeURIComponent(s).replaceAll('(', '%28').replaceAll(')', '%29')

function topics(events) {
  const latest = new Map(events.map((event) => [event.name, event]))
  const pages = new Map()
  for (const { name, hash, claims, by } of latest.values()) {
    for (const { topic, ...entry } of claims) {
      const key = topic.toLowerCase()
      if (!pages.has(key)) pages.set(key, { title: topic, entries: [], related: new Set() })
      const page = pages.get(key)
      page.entries.push({ ...entry, name, hash, example: by === 'Illustrative example' })
      for (const other of claims) if (other.topic !== topic) page.related.add(other.topic)
    }
  }
  return [...pages.values()]
    .map((p) => ({ ...p, related: [...p.related] }))
    .sort((a, b) => a.title.localeCompare(b.title))
}

function markdown(events) {
  const files = new Map()
  const pages = topics(events)
  const topicLink = (t) => '[' + escape(t) + '](' + link(t + '.md') + ')'
  if (pages.length)
    files.set(
      'Index.md',
      '# Wiki\n\n' + pages.map((p) => '- ' + topicLink(p.title)).join('\n') + '\n',
    )
  for (const p of pages) {
    const lines = ['# ' + p.title]
    for (const c of p.entries) {
      const pdf = /\.pdf$/i.test(c.name)
      lines.push(
        escape(c.summary),
        '> ' +
          escape(c.quote) +
          '\n>\n> [' +
          escape(c.name) +
          (pdf ? ', p. ' + c.page : '') +
          '](../Sources/' +
          link(c.name) +
          (pdf ? '#page=' + c.page : '') +
          ')',
      )
    }
    if (p.related.length) lines.push('## Related topics', p.related.map(topicLink).join(' · '))
    files.set(p.title + '.md', lines.join('\n\n') + '\n')
  }
  return files
}

function replace(file, old, next) {
  if (old === null) return writeNew(file, next)
  if (next === null) return fs.unlinkSync(file)
  const tmp = file + '.' + randomUUID() + '.tmp'
  fs.writeFileSync(tmp, next, { flag: 'wx' })
  try {
    if (readText(file) !== old) throw Error('The wiki changed during this update.')
    fs.renameSync(tmp, file)
  } finally {
    if (fs.existsSync(tmp)) fs.unlinkSync(tmp)
  }
}

function changes(dir, from, to) {
  const previous = markdown(from),
    next = markdown(to)
  const edits = []
  for (const name of new Set([...previous.keys(), ...next.keys()])) {
    const old = previous.get(name) ?? null
    const text = next.get(name) ?? null
    if (old === text) continue
    const file = path.join(dir, name)
    const current = readText(file)
    if (current === text) continue
    if (current !== old)
      throw Error(
        'External wiki edit in ' +
          name +
          '. Back up your changes and restore the generated file first.',
      )
    edits.push({ file, old, text })
  }
  return edits
}

// A journal with the before and after events makes a partially written set of pages resumable.
function load(vault) {
  const dir = vault.dir('Wiki')
  const file = path.join(dir, '.history.json')
  const journal = path.join(dir, '.pending.json')
  const pending = readText(journal)
  let raw = readText(file)
  if (pending) {
    const { from, to } = z.object({ from: history, to: history }).parse(JSON.parse(pending))
    const target = JSON.stringify(to)
    if ((raw ?? '[]') !== JSON.stringify(from) && raw !== target)
      throw Error('Wiki history has conflicting changes.')
    for (const edit of changes(dir, from, to)) replace(edit.file, edit.old, edit.text)
    if (raw !== target) replace(file, raw, target)
    raw = target
    fs.unlinkSync(journal)
  }
  return { dir, journal, events: history.parse(JSON.parse(raw ?? '[]')) }
}

function commit(vault, state, to) {
  const data = JSON.stringify({ from: state.events, to })
  if (Buffer.byteLength(data) > 48000000) throw Error('Wiki history is full.')
  changes(state.dir, state.events, to)
  writeNew(state.journal, data)
  load(vault)
  return view(vault)
}

function view(vault) {
  const { events } = load(vault)
  const available = new Set(vault.sources())
  const pages = topics(events)
  for (const page of pages) for (const c of page.entries) c.missing = !available.has(c.name)
  return {
    pages,
    history: events
      .map(({ name, at, by, claims }) => ({
        name,
        at,
        by,
        titles: [...new Set(claims.map((c) => c.topic))],
      }))
      .reverse(),
  }
}

function excerpt(vault, name, pdf, preserveBreaks = false) {
  const source = vault.open(name)
  const hash = digest(source.body)
  const web = parseWeb(source.body)
  if (source.pdf && pdf?.hash !== hash) throw Error('Reopen the PDF before building the wiki.')
  const text = source.pdf ? pdf.pages : [web?.text ?? source.body]
  const pages = text
    .map((value, i) => ({ page: i + 1, text: preserveBreaks ? value.trim() : clean(value) }))
    .filter((p) => p.text)
  if (!pages.length)
    throw Error('No source text. Add a transcript or a PDF with selectable text first.')
  if (pages.reduce((n, p) => n + p.text.length, 0) > 120000)
    throw Error(
      'This source exceeds 120,000 characters. Import a shorter excerpt for this preview.',
    )
  return { hash, pages }
}
function prepare(vault, name, pdf) {
  const { hash, pages } = excerpt(vault, name, pdf)
  const { events } = load(vault)
  const previous = events.findLast((e) => e.name === name)
  if (previous?.hash === hash) throw Error('This version of the source is already in the wiki.')
  const titles = topics(events).map((p) => p.title)
  return {
    id: randomUUID(),
    name,
    hash,
    revision: digest(JSON.stringify(events)),
    packet: { titles, pages },
  }
}
function publish(vault, task, updates, by) {
  const state = load(vault)
  if (task.revision !== digest(JSON.stringify(state.events)))
    throw Error('The wiki changed. Start a fresh update.')
  if (task.hash !== digest(vault.open(task.name).body))
    throw Error('The source changed. Reopen it and try again.')
  const titles = new Map(task.packet.titles.map((t) => [t.toLowerCase(), t]))
  const parsed = claims.safeParse(updates)
  if (!parsed.success)
    throw Error('Invalid wiki update. Check the topic, summary, quote and page fields.')
  const entries = parsed.data.map((c) => {
    const topic = clean(c.topic).normalize('NFC')
    const key = topic.toLowerCase()
    if (
      key === 'index' ||
      /^(con|prn|aux|nul|com\d|lpt\d)$/.test(key) ||
      Buffer.byteLength(topic) > 210
    )
      throw Error('Choose a different topic title.')
    if (!titles.has(key)) titles.set(key, topic)
    const quote = clean(c.quote)
    const page = task.packet.pages.find((p) => p.page === c.page)
    if (quote.length < 8 || !page?.text.includes(quote))
      throw Error(
        'Could not match a quote on page ' + c.page + '. Copy a contiguous passage exactly.',
      )
    return { topic: titles.get(key), summary: clean(c.summary), quote, page: c.page }
  })
  const event = {
    name: task.name,
    hash: task.hash,
    by,
    at: new Date().toISOString(),
    claims: entries,
  }
  return commit(vault, state, [...state.events, event])
}
function undo(vault, at) {
  const state = load(vault)
  if (!at || state.events.at(-1)?.at !== at) throw Error('Refresh the wiki before undoing.')
  return commit(vault, state, state.events.slice(0, -1))
}

module.exports = { excerpt, view, prepare, publish, undo, claims, digest }
