const fs = require('node:fs')
const path = require('node:path')
const { randomUUID } = require('node:crypto')
const { writeNew, readText } = require('./vault.cjs')
const { wikiItems } = require('./study.cjs')
const { excerpt, digest } = require('./wiki.cjs')

const stop = new Set(
  'the their its they there this that these those what when with without from then than and but was were have has had can how for are would should been which our into about also study research results found comparison reported evidence would could more after before during between over only some under across same change showed changing different while first next both here later each does may most such through new where because upon'.split(
    ' ',
  ),
)
function words(text) {
  return new Set(
    (
      text
        .toLowerCase()
        .normalize('NFC')
        .match(/[\p{L}\p{N}]{3,}/gu) || []
    ).filter((w) => !stop.has(w) && !/^\d+$/.test(w)),
  )
}
function passages(pages) {
  const parts = []
  for (const { text, page } of pages) {
    // Bound the match to a passage. Two words scattered across a paper are a poor signal.
    for (const sentence of text.split(/(?<=[.?!])\s+|\r?\n\s*\r?\n/)) {
      for (let i = 0; i < sentence.length; i += 310) {
        const quote = sentence.slice(i, i + 350).trim()
        if (quote) parts.push({ page, quote, terms: words(quote) })
      }
    }
  }
  return parts
}
function best(parts, query) {
  const terms = words(query)
  let hit = null
  for (const { page, quote, terms: here } of parts) {
    const shared = [...terms].filter((w) => here.has(w))
    if (shared.length < 2 || shared.length / Math.min(10, terms.size) < 0.3) continue
    if (!hit || shared.length > hit.shared.length) hit = { page, quote, shared }
  }
  return hit
}
function parse(item) {
  const body = item.body.replaceAll('\r\n', '\n')
  const match = body.match(
    /^# Position\n\n([^\n]+)\n\nReading: ([^\n]+)\n\n## My view\n\n([\s\S]*?)\n\n## My reasoning\n\n([\s\S]*?)\n\n## What would change my mind\?\n\n([\s\S]*?)\n\n\[Open source\]/,
  )
  if (!match) return null
  const [, date, name, claim, reason, test] = match
  return { file: item.file, date, name, claim, reason, test, version: digest(item.body) }
}
function history(vault) {
  const dir = vault.dir('Positions')
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((f) => f.isFile() && /^Review .*\.md$/.test(f.name))
    .reverse()
    .map((f) => {
      const body = readText(path.join(dir, f.name))
      const lines = body.split(/\r?\n/)
      return {
        file: f.name,
        position: lines[4]?.slice(10),
        label: lines[0].slice(2),
        date: lines[2],
        text: lines.slice(8).join('\n').split('\n\n[Earlier position]')[0],
      }
    })
}
function find(vault, name, pdf) {
  const { hash, pages } = excerpt(vault, name, pdf, true)
  const parts = passages(pages)
  const prior = wikiItems(vault).filter((item) => item.name !== name && item.hash !== hash)
  const topics = prior
    .map((item) => ({
      ...item,
      match: best(parts, item.topic + ' ' + item.text) || best(parts, item.topic),
    }))
    .filter((item) => item.match)
  const positions = vault
    .positions()
    .map(parse)
    .filter((p) => p?.test && p.name !== name)
    .map((p) => ({ ...p, match: best(parts, p.test) }))
    .filter((p) => p.match)
  const rank = (a, b) => b.match.shared.length - a.match.shared.length
  return {
    hash,
    topics: topics.sort(rank).slice(0, 8),
    positions: positions.sort(rank).slice(0, 5),
  }
}
const link = (name) => encodeURIComponent(name).replaceAll('(', '%28').replaceAll(')', '%29')
function save(vault, { name, pdf, hash, file, version, fresh, decision, reason }) {
  if (
    !['Keep', 'Qualify', 'Revise'].includes(decision) ||
    [fresh, reason].some((x) => typeof x !== 'string' || !x.trim() || x.length > 12000)
  )
    throw Error('Add your view and explain the decision.')
  const results = find(vault, name, pdf)
  const prior = results.positions.find((p) => p.file === file && p.version === version)
  if (results.hash !== hash || !prior)
    throw Error('This reading or earlier position changed. Reopen Connections before saving.')
  const at = new Date().toISOString()
  const review = 'Review ' + at.replaceAll(':', '-') + '-' + randomUUID().slice(0, 8) + '.md'
  const { page, quote } = prior.match
  const text = [
    '# ' + decision + ' my view',
    at,
    'Position: ' + file,
    'Reading: ' + name,
    '## My first response',
    fresh.trim(),
    '## My decision',
    reason.trim(),
    '## Earlier test',
    prior.test,
    '## Passage from ' + name + (pdf ? ' · p. ' + page : ''),
    '> ' + quote,
    '[Earlier position](' + link(file) + ')',
    '[New reading](../Sources/' + link(name) + (pdf ? '#page=' + page : '') + ')',
  ].join('\n\n')
  writeNew(path.join(vault.dir('Positions'), review), text + '\n')
  return review
}
module.exports = { find, save, history }
