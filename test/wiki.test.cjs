const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs')
const os = require('node:os')
const { Vault } = require('../desktop/vault.cjs')
const sample = require('../desktop/sample.cjs')
const wiki = require('../desktop/wiki.cjs')
const bridge = require('../desktop/bridge.cjs')
const { generate } = require('../desktop/ai.cjs')
const { Client } = require('@modelcontextprotocol/sdk/client/index.js')
const { StdioClientTransport } = require('@modelcontextprotocol/sdk/client/stdio.js')

function setup(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wiki-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const vault = new Vault(root)
  sample.seedDemo(vault)
  return {
    vault,
    task: wiki.prepare(vault, sample.name),
    folder: vault.dir('Wiki'),
    source: path.join(vault.dir('Sources'), sample.name),
  }
}
const example = sample.walkthrough
test('multiple linked pages, no duplicates, revised sources and undo', (t) => {
  const { vault, task, source, folder } = setup(t)
  const before = vault.open(sample.name)
  const first = wiki.publish(vault, task, example, 'test')
  assert.equal(first.pages.length, 2)
  const text = fs.readFileSync(path.join(folder, 'Dawn chorus.md'), 'utf8')
  assert.match(text, /Light%20and%20traffic/)
  assert.match(text, /Sources\/The%20dawn/)
  assert.throws(() => wiki.prepare(vault, sample.name), /already/)
  fs.appendFileSync(source, '\nAn updated account.')
  const revised = wiki.publish(vault, wiki.prepare(vault, sample.name), [example[1]], 'test')
  assert.equal(revised.pages.length, 1)
  assert.deepEqual(wiki.undo(vault, revised.history[0].at), first)
  assert.equal(vault.open(sample.name).note, before.note)
  fs.unlinkSync(source)
  assert.equal(wiki.view(vault).pages[0].entries[0].missing, true)
  assert.equal(wiki.undo(vault, first.history[0].at).pages.length, 0)
})
test('new readings contribute to an existing topic, retaining both sources', (t) => {
  const { vault, task } = setup(t)
  wiki.publish(vault, task, example, 'test')
  const next = wiki.prepare(vault, 'Library hours.md')
  assert.equal(next.packet.titles.length, 2)
  const result = wiki.publish(
    vault,
    next,
    [{ ...example[0], topic: 'dawn chorus', quote: 'before exams' }],
    'test',
  )
  assert.equal(result.pages[0].entries.length, 2)
  assert.throws(() => wiki.publish(vault, task, example, 'test'), /wiki changed/)
})
test('a bad path, unsupported quote or changed document never commits half an update', (t) => {
  const { vault, task, source, folder } = setup(t)
  for (const change of [
    { topic: '../Notes/Bad' },
    { topic: 'Index' },
    { page: 2 },
    { quote: 'invented quote' },
    { path: 'evil.md' },
  ]) {
    assert.throws(() =>
      wiki.publish(vault, task, [example[0], { ...example[1], ...change }], 'test'),
    )
  }
  assert.deepEqual(fs.readdirSync(folder), [])
  fs.appendFileSync(source, 'x')
  assert.throws(() => wiki.publish(vault, task, example, 'test'), /source changed/)
})
test('resume interrupted materialization and preserve manual changes', (t) => {
  const { vault, task, folder } = setup(t)
  const result = wiki.publish(vault, task, example, 'test')
  const to = JSON.parse(fs.readFileSync(path.join(folder, '.history.json')))
  fs.unlinkSync(path.join(folder, 'Index.md'))
  fs.unlinkSync(path.join(folder, '.history.json'))
  fs.writeFileSync(path.join(folder, '.pending.json'), JSON.stringify({ from: [], to }))
  assert.deepEqual(wiki.view(vault), result)
  const index = path.join(folder, 'Index.md')
  fs.writeFileSync(index, 'custom')
  assert.throws(() => wiki.undo(vault, result.history[0].at), /External/)
  assert.equal(fs.readFileSync(index, 'utf8'), 'custom')
})
test('provider adapters send only whitelisted context, decode responses and fail safely', async (t) => {
  const { task } = setup(t)
  const answer = JSON.stringify({ claims: example })
  for (const [provider, output] of Object.entries({
    OpenAI: { output: [{ content: [{ type: 'output_text', text: answer }] }] },
    Anthropic: { content: [{ type: 'text', text: answer }] },
    Gemini: { candidates: [{ content: { parts: [{ text: answer }] } }] },
  })) {
    const opts = { provider, model: 'model-id', key: 'test-secret' }
    const result = await generate(task.packet, opts, async (url, init) => {
      assert.doesNotMatch(init.body + url, /test-secret|My first instinct|\.md/)
      assert.match(init.body, /sustained song/)
      assert.match(JSON.stringify(init.headers), /test-secret/)
      return Response.json(output)
    })
    assert.deepEqual(result, example)
    await assert.rejects(
      generate(task.packet, opts, async () => new Response('error', { status: 401 })),
      /401/,
    )
  }
})
test('stdio MCP transport exposes one shared reading, rejects invalid updates and revokes access after success', async (t) => {
  const { vault, task } = setup(t)
  const file = path.join(vault.root, 'connection')
  const client = new Client({ name: 'review', version: '1' })
  const config = bridge.config(file)
  if (process.env.TEST_BUNDLE) {
    config.command = path.resolve(process.env.TEST_BUNDLE, 'MacOS/Reconsider')
    config.args[0] = path.resolve(process.env.TEST_BUNDLE, 'Resources/app.asar/desktop/mcp.cjs')
  }
  await client.connect(new StdioClientTransport(config))
  t.after(() => client.close())
  const call = (name, args = {}) => client.callTool({ name, arguments: args })
  assert.equal((await call('read_source')).isError, true)
  const close = await bridge.share(file, vault, task, () => {})
  t.after(close)
  const result = await call('read_source')
  assert.doesNotMatch(result.content[0].text, /My first instinct|\.md/)
  assert.equal(JSON.parse(result.content[0].text).id, task.id)
  const invalid = await call('submit_wiki', {
    id: task.id,
    claims: [{ ...example[0], quote: 'made up evidence' }],
  })
  assert.equal(invalid.isError, true)
  const ok = await call('submit_wiki', { id: task.id, claims: example })
  assert.ok(!ok.isError, ok.content[0].text)
  assert.equal(wiki.view(vault).pages.length, 2)
  assert.equal((await call('read_source')).isError, true)
})
