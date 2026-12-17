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
function directory(vault, parent) {
  if (typeof parent !== 'string' || (parent && !allowed(parent + '/Note.md')))
    throw Error('Choose a personal folder.')
  // Reuse the full path and symlink checks for every ancestor.
  if (!parent) return vault.root
  let base = vault.root
  for (const part of parent.split('/')) {
    base = path.join(base, part)
    const stat = fs.lstatSync(base, { throwIfNoEntry: false })
    if (!stat?.isDirectory() || stat.isSymbolicLink())
      throw Error('Choose an existing personal folder.')
  }
  return base
}
function create(vault, title, parent = 'Reconsider/Notes', folder = false) {
  if (
    typeof title !== 'string' ||
    !stem(title.trim()).trim() ||
    /[\\/:*?"<>|#\[\]\x00-\x1f]/.test(title) ||
    title.trim().startsWith('.') ||
    key(title.trim()) === 'node_modules'
  )
    throw Error('Enter a plain note title.')
  const base = directory(vault, parent)
  const prefix = parent ? parent + '/' : ''
  if (folder) {
    const rel = prefix + title.trim()
    if (!allowed(rel + '/Note.md')) throw Error('Choose a personal folder name.')
    fs.mkdirSync(path.join(base, title.trim()))
    return rel
  }
  const rel = prefix + stem(title.trim()) + '.md'
  const file = safeFile(vault, rel)
  if (fs.existsSync(file)) throw Error('A note with this name exists.')
  writeNew(file, '')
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
// Only the main process retains the local text index. Never put it in an agent packet.
const cache = new WeakMap()
function search(vault, query) {
  if (typeof query !== 'string' || !query.trim()) return []
  if (!cache.has(vault)) index(vault)
  const parts = [
    ...key(query.slice(0, 500)).matchAll(/(-?)(?:(file|path|content|tag):)?("[^"]+"|\S+)/g),
  ]
  const results = []
  for (const [id, item] of cache.get(vault)) {
    const body = item.body ?? read(vault, id)
    if (body == null) continue
    const lower = key(body)
    let at = -1
    const matches = parts.every(([, negative, mode, term]) => {
      const word = term.replace(/^"|"$/g, '')
      const title = key(path.posix.basename(id))
      if (mode === 'tag' && !word.startsWith('#')) term = '#' + word
      const pos = lower.indexOf(mode === 'tag' ? term.replaceAll('"', '') : word)
      if (!negative && at < 0 && pos >= 0) at = pos
      const found =
        mode === 'file'
          ? title.includes(word)
          : mode === 'path'
            ? key(id).includes(word)
            : pos >= 0 || (!mode && title.includes(word))
      return negative ? !found : found
    })
    if (matches)
      results.push({
        id,
        title: basename(id),
        snippet: at < 0 ? '' : body.slice(Math.max(0, at - 32), at + 105).replace(/\s+/g, ' '),
      })
  }
  return results
}
function index(vault) {
  const previous = cache.get(vault),
    next = new Map(),
    folders = []
  let remaining = 32 * 1024 * 1024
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
          if (key(id) !== 'reconsider') folders.push(id)
          scan(path.join(dir, d.name), id + '/')
        } catch {
          skipped++
        }
      } else if (d.isFile() && allowed(id)) {
        try {
          const stat = fs.lstatSync(path.join(dir, d.name))
          const signature = [stat.ino, stat.ctimeMs, stat.mtimeMs, stat.size].join(':')
          const old = previous?.get(id)
          const item =
            old?.signature === signature
              ? old
              : (() => {
                  const body = read(vault, id)
                  return { body, links: references(body), signature }
                })()
          remaining -= stat.size
          next.set(id, remaining >= 0 ? item : { ...item, body: null })
          data.set(id, item.links)
          nodes.push({ id, title: basename(id), modified: stat.mtimeMs })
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
  cache.set(vault, next)
  return { nodes, edges, unresolved, skipped, folders }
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
module.exports = { search, index, read, save, create, readingPath, uri }
