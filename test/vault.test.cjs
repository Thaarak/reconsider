const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { Vault } = require('../desktop/vault.cjs')

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'reconsider-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  fs.writeFileSync(path.join(root, 'Reading.md'), 'Original')
  const vault = new Vault(root)
  const name = vault.importSource(path.join(root, 'Reading.md'))
  return { root, vault, name }
}

test('the source and reader note survive reopening as separate files', (t) => {
  const { root, vault, name } = fixture(t)
  assert.equal(vault.open(name).note, null)
  vault.saveNote(name, 'My view', null)
  const opened = new Vault(root).open(name)
  assert.equal(opened.note, 'My view')
  assert.equal(opened.body, 'Original')
  assert.equal(fs.readFileSync(path.join(root, 'Reading.md'), 'utf8'), 'Original')
  assert.throws(() => vault.importSource(path.join(root, 'Reading.md')), /already in/)
})

test('a stale autosave cannot replace an external edit or resurrect a deleted note', (t) => {
  const { vault, name } = fixture(t)
  vault.saveNote(name, 'First', null)
  fs.writeFileSync(vault.notePath(name), 'External edit')
  assert.throws(() => vault.saveNote(name, 'My draft', 'First'), /Another editor/)
  assert.equal(vault.open(name).note, 'External edit')
  fs.unlinkSync(vault.notePath(name))
  assert.throws(() => vault.saveNote(name, 'My draft', 'External edit'), /Another editor/)
  assert.equal(vault.open(name).note, null)
})

test('two positions are distinct snapshots and leave the original text alone', (t) => {
  const { vault, name } = fixture(t)
  const data = { claim: 'Here is my view', reason: 'An observation', test: 'A counterexample' }
  vault.addPosition(name, data)
  vault.addPosition(name, { ...data, claim: 'A revised view' })
  const positions = vault.positions()
  assert.equal(positions.length, 2)
  assert.ok(positions.some((p) => p.body.includes('Here is my view')))
  assert.ok(positions.every((p) => p.body.includes('[Open source](../Sources/Reading.md)')))
  assert.equal(vault.open(name).note, null)
})

test('reject path traversal and links out of the vault', (t) => {
  const { vault, name, root } = fixture(t)
  assert.throws(() => vault.open('../Reading.md'), /valid filename/)
  if (process.platform === 'win32') return
  fs.symlinkSync(path.join(root, 'Reading.md'), vault.notePath(name))
  assert.throws(() => vault.saveNote(name, 'overwrite', 'Original'), /regular file/)
  assert.equal(fs.readFileSync(path.join(root, 'Reading.md'), 'utf8'), 'Original')
})
