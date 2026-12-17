const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { Vault } = require('../desktop/vault.cjs')
const notes = require('../desktop/notes.cjs')
const sample = require('../desktop/sample.cjs')
const wiki = require('../desktop/wiki.cjs')
const revisit = require('../desktop/revisit.cjs')

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'workspace-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  return new Vault(root)
}
test('create in existing folders, reindex external changes and search inside personal notes', (t) => {
  const v = fixture(t)
  const dir = notes.create(v, 'Field reports', '', true)
  const nested = notes.create(v, 'Summer', dir, true)
  const id = notes.create(v, 'Observations', nested)
  assert.equal(id, 'Field reports/Summer/Observations.md')
  notes.save(v, id, 'An early morning flight #birds\n\n[[Song]]', '')
  const g = notes.index(v)
  assert.ok(g.folders.includes(nested))
  assert.deepEqual(g.unresolved, [{ from: id, target: 'Song' }])
  assert.equal(notes.search(v, 'path:"field reports" tag:birds "early morning" -evening')[0].id, id)
  assert.equal(notes.search(v, 'file:observations content:flight').length, 1)
  assert.equal(notes.search(v, 'file:flight').length, 0)
  fs.writeFileSync(path.join(v.root, id), 'A late evening flight')
  fs.writeFileSync(path.join(v.dir('Sources'), 'hidden.md'), 'A late evening flight')
  notes.index(v)
  assert.equal(notes.search(v, 'morning').length, 0)
  assert.equal(notes.search(v, 'evening').length, 1)
  assert.equal(notes.read(v, id), 'A late evening flight')
  assert.throws(() => notes.save(v, id, 'my later draft', 'old version'), /Another editor/)
  assert.throws(() => notes.create(v, 'Observations.md', nested))
})
test('creation rejects traversal, protected paths and symlinked folders', (t) => {
  const v = fixture(t)
  for (const folder of [
    '..',
    'Reconsider',
    'Reconsider/Positions',
    'Reconsider/Wiki',
    'Reconsider/Sources',
    'Reconsider/Notes/..',
    '.obsidian',
    '/tmp',
    'C:\\temp',
    'node_modules',
  ]) {
    for (const dir of [true, false])
      assert.throws(() => notes.create(v, 'Danger', folder, dir), folder)
  }
  for (const invalid of ['..', '.file', '  .oops', 'x/y', 'a\\b', '', ' .md', 'a:1'])
    assert.throws(() => notes.create(v, invalid, ''))
  if (process.platform !== 'win32') {
    fs.symlinkSync(v.dir('Sources'), path.join(v.root, 'alias'))
    assert.throws(() => notes.create(v, 'Oops', 'alias'))
    assert.throws(() => notes.create(v, 'Oops', 'alias', true))
  }
})
test('size follows distinct incoming notes, reciprocal edges render once and local depth works', async () => {
  const { network, defaults, layout } = await import('../src/network.mjs')
  const data = {
    nodes: ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, title: id })),
    edges: [
      { from: 'b', to: 'a' },
      { from: 'b', to: 'a' },
      { from: 'a', to: 'b' },
      { from: 'c', to: 'a' },
      { from: 'd', to: 'c' },
    ],
    unresolved: [{ from: 'c', target: 'Other' }],
  }
  const result = network(data, defaults)
  assert.equal(result.edges.length, 4)
  assert.equal(result.edges.filter((l) => l.both).length, 1)
  assert.equal(result.nodes[0].cites, 2)
  assert.ok(result.nodes[0].r > result.nodes[1].r)
  assert.equal(network(data, { ...defaults, orphans: false, unresolved: false }).nodes.length, 4)
  assert.equal(network(data, defaults, 'b', 1).nodes.length, 2)
  assert.equal(network(data, defaults, 'b', 2).nodes.length, 3)
  assert.equal(network(data, { ...defaults, filter: 'Other' }).nodes.length, 1)
  const points = layout(result, defaults, 900, 500).nodes
  assert.ok(points.every((n) => Math.abs(n.x) < 450 && Math.abs(n.y) < 250))
})
test('compare wiki passages and old tests locally, ignore distractions, same source and stale citations', (t) => {
  const v = fixture(t)
  sample.seedDemo(v)
  wiki.publish(v, wiki.prepare(v, sample.name), sample.walkthrough, 'test')
  v.addPosition(sample.name, {
    claim: 'It is just noise.',
    reason: 'Morning traffic',
    test: 'What if traffic patterns stayed stable?',
  })
  const name = 'A quieter dawn.md'
  const found = revisit.find(v, name)
  assert.equal(found.positions.length, 1)
  assert.ok(found.positions[0].match.quote.includes('Traffic patterns'))
  assert.equal(found.topics.length, 2)
  assert.equal(revisit.find(v, sample.name).positions.length, 0)
  assert.equal(revisit.find(v, sample.name).topics.length, 0)
  fs.writeFileSync(
    path.join(v.dir('Sources'), 'Unrelated.md'),
    'Traffic accidents near a new library. Members borrowed books on knitting patterns.',
  )
  const unrelated = revisit.find(v, 'Unrelated.md')
  assert.deepEqual(unrelated.positions, [])
  assert.deepEqual(unrelated.topics, [])
  fs.appendFileSync(path.join(v.dir('Sources'), sample.name), 'New source revision')
  assert.equal(revisit.find(v, name).topics.length, 0)
})
test('dated decisions are separate files and require matching source and prior versions', (t) => {
  const v = fixture(t)
  sample.seedDemo(v)
  v.addPosition(sample.name, {
    claim: 'The first view',
    reason: 'The reason',
    test: 'Traffic patterns stayed stable',
  })
  const [before] = v.positions()
  const name = 'A quieter dawn.md'
  const {
    hash,
    positions: [{ file, version }],
  } = revisit.find(v, name)
  const review = {
    name,
    hash,
    file,
    version,
    decision: 'Keep',
    fresh: 'Traffic stayed stable.',
    reason: 'I still want to see replication.',
  }
  for (const decision of ['Keep', 'Qualify', 'Revise']) revisit.save(v, { ...review, decision })
  assert.equal(revisit.history(v).length, 3)
  assert.ok(revisit.history(v).every((r) => r.position === file && r.text.includes(review.fresh)))
  assert.deepEqual(v.positions(), [before])
  for (const extra of [
    { reason: '' },
    { decision: 'Unsure' },
    { file: '../Bad.md' },
    { version: 'old' },
    { hash: 'old' },
  ])
    assert.throws(() => revisit.save(v, { ...review, ...extra }))
  fs.appendFileSync(path.join(v.dir('Sources'), name), ' more information')
  assert.throws(() => revisit.save(v, review), /changed/)
  assert.equal(revisit.history(v).length, 3)
})
