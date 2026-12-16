const fs = require('node:fs')
const path = require('node:path')
const { writeNew, replaceExisting } = require('./vault.cjs')

const key = (s) => s.normalize('NFC').toLowerCase()
const stem = (s) => s.replace(/\.md$/i, '')
const basename = (s) => path.posix.basename(stem(s))
function allowed(rel) {
  if (typeof rel !== 'string' || !rel || /[\\:\0\r\n]/.test(rel) || !/\.md$/i.test(rel))
    return false
  const parts = rel.split('/')
  if (parts.some((p) => !p || p.startsWith('.') || key(p) === 'node_modules')) return false
  return key(parts[0]) !== 'reconsider' || (parts.length >= 3 && key(parts[1]) === 'notes')
}
function safeFile(vault, rel) {
  if (!allowed(rel)) throw Error('Choose a Markdown file in your personal vault.')
  const parts = rel.split('/')
  let file = vault.root
  for (const [i, part] of parts.entries()) {
    file = path.join(file, part)
    const stat = fs.lstatSync(file, { throwIfNoEntry: false })
    if (!stat && i === parts.length - 1) break
    if (
      !stat ||
      stat.isSymbolicLink() ||
      (i === parts.length - 1 ? !stat.isFile() : !stat.isDirectory())
    )
      throw Error('Choose a regular note inside the vault.')
    if (stat.isFile() && stat.size > 5 * 1024 * 1024)
      throw Error('Open notes over 5 MB in Obsidian.')
  }
  return file
}
function read(vault, rel) {
  const file = safeFile(vault, rel)
  if (!fs.existsSync(file)) return null
  const buffer = fs.readFileSync(file)
  const text = buffer.toString('utf8')
  if (text.includes('\0') || !buffer.equals(Buffer.from(text)))
    throw Error('This file is not a UTF-8 note.')
  return text
}
function save(vault, rel, text, previous) {
  const file = safeFile(vault, rel)
  const current = read(vault, rel)
  if (typeof text !== 'string' || Buffer.byteLength(text) > 5 * 1024 * 1024)
    throw Error('Invalid or oversized note.')
  if (current === text) return
  if (current !== previous)
    throw Error('Another editor changed this note. Copy your draft before reloading.')
  if (current === null) {
    if (!rel.startsWith('Reconsider/Notes/')) throw Error('Create new notes in Reconsider/Notes.')
    return writeNew(file, text)
  }
  replaceExisting(file, text, previous)
}
function readingPath(vault, name) {
  return path.relative(vault.root, vault.notePath(name)).split(path.sep).join('/')
}
function create(vault, title) {
  if (
    typeof title !== 'string' ||
    !stem(title.trim()).trim() ||
    /[\\/:*?"<>|#\[\]\x00-\x1f]/.test(title) ||
    title.startsWith('.')
  )
    throw Error('Enter a plain note title.')
  const rel = 'Reconsider/Notes/' + stem(title.trim()) + '.md'
  if (read(vault, rel) !== null) throw Error('A note with this name exists.')
  save(vault, rel, '', null)
  return rel
}
function references(text) {
  const prose = text
    .replace(/^(?:```|~~~)[^\n]*\n[\s\S]*?^(?:```|~~~).*$/gm, '')
    .replace(/`[^`\n]*`/g, '')
    .replace(/%%[\s\S]*?%%/g, '')
  const refs = []
  for (const [, link] of prose.matchAll(/(?<!\\)\[\[([^\]\n]+)\]\]/g)) {
    const target = link.split(/[|#]/)[0].trim()
    if (target) refs.push({ target })
  }
  for (const [, link] of prose.matchAll(/\[[^\]\n]*\]\((<[^>]+>|[^)\s]+)\)/g)) {
    try {
      const target = decodeURIComponent(link.replace(/^<|>$/g, '').split('#')[0])
      if (/\.md$/i.test(target) && !target.includes(':')) refs.push({ target, relative: true })
    } catch {}
  }
  return refs
}
function index(vault) {
  const nodes = [],
    edges = [],
    unresolved = []
  const data = new Map()
  let skipped = 0
  function scan(dir, prefix = '') {
    for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
      if (d.name.startsWith('.') || key(d.name) === 'node_modules' || d.isSymbolicLink()) continue
      const id = prefix + d.name
      if (d.isDirectory()) {
        if (key(prefix) === 'reconsider/' && key(d.name) !== 'notes') continue
        try {
          scan(path.join(dir, d.name), id + '/')
        } catch {
          skipped++
        }
      } else if (d.isFile() && allowed(id)) {
        try {
          const body = read(vault, id)
          data.set(id, references(body))
          nodes.push({ id, title: basename(id) })
        } catch {
          skipped++
        }
      }
    }
  }
  scan(vault.root)
  nodes.sort((a, b) => a.title.localeCompare(b.title))
  const byPath = new Map(nodes.map((n) => [key(stem(n.id)), n.id]))
  const byName = new Map()
  for (const n of nodes) {
    const k = key(n.title)
    byName.set(k, byName.has(k) ? null : n.id)
  }
  for (const [from, links] of data) {
    const unique = new Set()
    for (const { target, relative } of links) {
      const ref = key(stem(target).replace(/^\//, ''))
      const nearby = byPath.get(
        path.posix.normalize(path.posix.join(path.posix.dirname(key(from)), ref)),
      )
      const to = relative ? nearby || byPath.get(ref) : byPath.get(ref) || nearby || byName.get(ref)
      if (to && to !== from && !unique.has(to)) {
        edges.push({ from, to })
        unique.add(to)
      }
      if (!to && !relative && !/\.(pdf|jpe?g|png|webp|gif|svg|mp[34])$/i.test(ref))
        unresolved.push({ from, target })
    }
  }
  return { nodes, edges, unresolved, skipped }
}
function uri(vault, rel, mode = 'tab') {
  const file = safeFile(vault, rel)
  if (!fs.existsSync(file)) throw Error('Save your note first.')
  if (!fs.existsSync(path.join(vault.root, '.obsidian')))
    throw Error('Choose an existing Obsidian vault from the bottom left first.')
  return (
    'obsidian://open?path=' +
    encodeURIComponent(file) +
    '&paneType=' +
    (mode === 'window' ? 'window' : 'tab')
  )
}
module.exports = { index, read, save, create, readingPath, uri }
