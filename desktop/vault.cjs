const fs = require('node:fs')
const path = require('node:path')
const { randomUUID } = require('node:crypto')

const extensions = new Set(['.pdf', '.txt', '.md'])
const maxBytes = 50 * 1024 * 1024
const fields = ['claim', 'reason', 'test']

function sourceName(name) {
  if (
    typeof name !== 'string' ||
    !name ||
    /[\\/:\0\r\n]/.test(name) ||
    name.startsWith('.') ||
    !extensions.has(path.extname(name).toLowerCase())
  ) {
    throw Error('Choose a PDF, Markdown or plain text file with a valid filename.')
  }
  return name
}

function checkFile(file) {
  const info = fs.lstatSync(file, { throwIfNoEntry: false })
  if (!info) return false
  if (!info.isFile() || info.isSymbolicLink())
    throw Error('Expected a regular file in the workspace.')
  if (info.size > maxBytes) throw Error('This version supports files up to 50 MB.')
  return true
}

function readText(file) {
  return checkFile(file) ? fs.readFileSync(file, 'utf8') : null
}

function writeNew(file, data) {
  const temp = file + '.' + randomUUID() + '.tmp'
  fs.writeFileSync(temp, data, { flag: 'wx' })
  try {
    fs.linkSync(temp, file)
  } finally {
    fs.unlinkSync(temp)
  }
}

function replaceExisting(file, text, previous) {
  const temp = file + '.' + randomUUID() + '.tmp'
  fs.writeFileSync(temp, text, { flag: 'wx', mode: fs.statSync(file).mode })
  try {
    if (readText(file) !== previous)
      throw Error('Concurrent edit detected. Copy your draft before reloading.')
    fs.renameSync(temp, file)
  } finally {
    if (fs.existsSync(temp)) fs.unlinkSync(temp)
  }
}

function folder(parent, name) {
  const dir = path.join(parent, name)
  const info = fs.lstatSync(dir, { throwIfNoEntry: false })
  if (!info) fs.mkdirSync(dir)
  else if (info.isSymbolicLink() || !info.isDirectory())
    throw Error('Choose a vault with regular folders.')
  return dir
}

class Vault {
  constructor(root) {
    this.root = fs.realpathSync(root)
    for (const name of ['Sources', 'Notes', 'Positions']) this.dir(name)
  }

  dir(name) {
    return folder(folder(this.root, 'Reconsider'), name)
  }

  sources() {
    return fs
      .readdirSync(this.dir('Sources'), { withFileTypes: true })
      .filter(
        (file) =>
          file.isFile() &&
          !file.name.startsWith('.') &&
          extensions.has(path.extname(file.name).toLowerCase()),
      )
      .map((file) => file.name)
      .sort((a, b) => a.localeCompare(b))
  }

  importSource(file) {
    const name = sourceName(path.basename(file))
    if (!checkFile(file)) throw Error('This file could not be found.')
    const dest = path.join(this.dir('Sources'), name)
    if (fs.realpathSync(file) === dest) return name
    if (checkFile(dest))
      throw Error('That name is already in your library. Rename the incoming file to keep both.')
    writeNew(dest, fs.readFileSync(file))
    return name
  }

  notePath(name) {
    const parsed = path.parse(sourceName(name))
    return path.join(this.dir('Notes'), parsed.name + ' (' + parsed.ext.slice(1) + ' notes).md')
  }

  open(name, includeNote = true) {
    const file = path.join(this.dir('Sources'), sourceName(name))
    if (!checkFile(file)) throw Error('Source has moved. Refresh the library.')
    const pdf = name.toLowerCase().endsWith('.pdf')
    return {
      name,
      pdf,
      body: fs.readFileSync(file, pdf ? undefined : 'utf8'),
      note: includeNote ? readText(this.notePath(name)) : null,
    }
  }

  saveNote(name, text, previous) {
    if (typeof text !== 'string') throw Error('Invalid note.')
    const file = this.notePath(name)
    const current = readText(file)
    if (current === text) return
    if (current !== previous) {
      throw Error(
        'Another editor changed this note. Copy your draft, then reload the disk version.',
      )
    }
    if (current === null) return writeNew(file, text)
    replaceExisting(file, text, previous)
  }

  addPosition(name, data) {
    if (fields.some((key) => typeof data[key] !== 'string') || !data.claim.trim()) {
      throw Error('Write a position before saving.')
    }
    const date = new Date().toISOString()
    const file = 'Position ' + date.replaceAll(':', '-') + '-' + randomUUID().slice(0, 8) + '.md'
    const lines = [
      '# Position',
      date,
      'Reading: ' + sourceName(name),
      '## My view',
      data.claim.trim(),
      '## My reasoning',
      data.reason.trim(),
      '## What would change my mind?',
      data.test.trim(),
    ]
    const source = encodeURIComponent(name).replaceAll('(', '%28').replaceAll(')', '%29')
    lines.push('[Open source](../Sources/' + source + ')')
    writeNew(path.join(this.dir('Positions'), file), lines.join('\n\n') + '\n')
  }

  positions() {
    const dir = this.dir('Positions')
    return fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((file) => file.isFile() && /^Position .*\.md$/.test(file.name))
      .map((file) => file.name)
      .sort()
      .reverse()
      .map((file) => ({ file, body: readText(path.join(dir, file)) }))
  }
}

module.exports = { replaceExisting, Vault, readText, writeNew, sourceName }
