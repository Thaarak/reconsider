const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { Vault } = require('../desktop/vault.cjs')
const notes = require('../desktop/notes.cjs')
const agent = require('../desktop/agent.cjs')
const sample = require('../desktop/sample.cjs')
const study = require('../desktop/study.cjs')
const wiki = require('../desktop/wiki.cjs')
const bridge = require('../desktop/bridge.cjs')
const { Client } = require('@modelcontextprotocol/sdk/client/index.js')
const { StdioClientTransport } = require('@modelcontextprotocol/sdk/client/stdio.js')
function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'learn-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const v = new Vault(root)
  sample.seedDemo(v)
  fs.mkdirSync(path.join(root, '.obsidian'))
  fs.mkdirSync(path.join(root, 'Ideas'))
  fs.writeFileSync(
    path.join(root, 'Ideas/Light & sound.md'),
    '[[Ecology#Noise|See it]] and [[Unknown]].',
  )
  fs.writeFileSync(
    path.join(root, 'Ecology.md'),
    '[Reading](Ideas/Light%20%26%20sound.md) and `[[comment]]`',
  )
  return v
}
function seed(v) {
  wiki.publish(v, wiki.prepare(v, sample.name), sample.walkthrough, 'test')
}
test('index real folders and both link styles, excluding generated and hidden material', (t) => {
  const v = fixture(t)
  seed(v)
  const graph = notes.index(v)
  assert.equal(graph.nodes.length, 3)
  assert.equal(graph.edges.length, 2)
  assert.deepEqual(graph.unresolved, [{ from: 'Ideas/Light & sound.md', target: 'Unknown' }])
  const uri = notes.uri(v, 'Ideas/Light & sound.md', 'window')
  assert.match(uri, /Light%20%26%20sound.md&paneType=window/)
  assert.equal(new URL(uri).searchParams.get('path'), path.join(v.root, 'Ideas/Light & sound.md'))
  const created = notes.create(v, 'Unknown')
  assert.equal(notes.index(v).unresolved.length, 0)
  assert.equal(notes.read(v, created), '')
})
test('edit in place with stale write, hidden folder and symlink protection', (t) => {
  const v = fixture(t)
  const before = notes.read(v, 'Ecology.md')
  notes.save(v, 'Ecology.md', 'new draft', before)
  assert.equal(notes.read(v, 'Ecology.md'), 'new draft')
  assert.throws(() => notes.save(v, 'Ecology.md', 'older text', before), /Another editor/)
  for (const file of [
    '../note.md',
    'Reconsider/Wiki/Bad.md',
    'Reconsider/Positions/test.md',
    '.obsidian/Private.md',
    'Ideas/../../test.md',
    'other.md',
  ]) {
    assert.throws(() => notes.save(v, file, 'unsafe', null))
  }
  if (process.platform !== 'win32') {
    fs.symlinkSync(path.join(v.root, 'Ideas'), path.join(v.root, 'escape'))
    assert.throws(() => notes.read(v, 'escape/Light & sound.md'))
  }
})
test('practice grants exclude notes, deny wiki by default and return exact evidence', (t) => {
  const v = fixture(t)
  seed(v)
  const data = { mode: 'Peer review', name: sample.name, input: 'What can we infer?' }
  const task = study.prepare(v, data)
  assert.throws(() => study.search(task, 'light'))
  assert.doesNotMatch(JSON.stringify(task.packet), /My first instinct|Ecology.md/)
  const reply = {
    message: 'A challenge',
    citations: [{ ref: 's1', quote: 'The recordings alone' }],
    insufficient: false,
  }
  assert.equal(study.check(v, task, reply).citations[0].name, sample.name)
  assert.throws(() => study.check(v, task, { ...reply, citations: [] }))
  assert.throws(() =>
    study.check(v, task, { ...reply, citations: [{ ref: 's1', quote: 'Fabricated' }] }),
  )
  assert.ok(study.prepare(v, { ...data, includeWiki: true }).packet.canSearchWiki)
  const name = study.save(v, {
    mode: 'Recall',
    name: sample.name,
    recall: 'Reader response',
    turns: [],
  })
  assert.match(fs.readFileSync(path.join(v.dir('Practice'), name), 'utf8'), /Reader response/)
  assert.equal(notes.index(v).nodes.length, 3)
  fs.appendFileSync(path.join(v.dir('Sources'), sample.name), 'Changed')
  assert.throws(() => study.check(v, task, reply), /changed/)
  assert.throws(() => study.prepare(v, { mode: 'Ask wiki', input: 'Light' }), /current wiki/)
})
test('real stdio study exchange searches wiki, blocks writes and closes after one turn', async (t) => {
  const v = fixture(t)
  seed(v)
  const task = study.prepare(v, { mode: 'Ask wiki', input: 'Could light explain this?' })
  const file = path.join(v.root, 'bridge')
  const client = new Client({ name: 'study-test', version: '1' })
  const config = bridge.config(file)
  if (process.env.TEST_BUNDLE) {
    config.command = path.resolve(process.env.TEST_BUNDLE, 'MacOS/Reconsider')
    config.args[0] = path.resolve(process.env.TEST_BUNDLE, 'Resources/app.asar/desktop/mcp.cjs')
  }
  await client.connect(new StdioClientTransport(config))
  t.after(() => client.close())
  const call = (name, args = {}) => client.callTool({ name, arguments: args })
  let received
  const close = await bridge.share(file, v, task, (event) => (received = event))
  t.after(close)
  assert.equal((await call('read_source')).isError, true)
  const { id } = JSON.parse((await call('read_study')).content[0].text)
  assert.equal((await call('submit_wiki', { id, claims: sample.walkthrough })).isError, true)
  const refs = JSON.parse(
    (await call('search_wiki', { id, query: 'traffic noise' })).content[0].text,
  )
  assert.equal(refs[0].topic, 'Light and traffic noise')
  const reply = {
    message: 'We cannot separate the effects.',
    insufficient: false,
    citations: [{ ref: refs[0].ref, quote: refs[0].text }],
  }
  assert.ok(!(await call('submit_turn', { id, reply })).isError)
  assert.equal(received.reply.message, reply.message)
  assert.equal((await call('read_study')).isError, true)
  assert.equal(wiki.view(v).history.length, 1)
})
test('Codex handoff contains a fixed prompt and no vault data', () => {
  for (const study of [false, true]) {
    const url = new URL(agent.link(study))
    assert.equal(url.protocol, 'codex:')
    assert.deepEqual([...url.searchParams.keys()], ['prompt'])
    assert.match(url.searchParams.get('prompt'), study ? /submit_turn/ : /submit_wiki/)
  }
})
