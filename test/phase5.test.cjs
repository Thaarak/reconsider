const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { Vault } = require('../desktop/vault.cjs')
const sample = require('../desktop/sample.cjs')
const study = require('../desktop/study.cjs')
const wiki = require('../desktop/wiki.cjs')
const { discover, selected, rememberPdf } = require('../desktop/discover.cjs')
const bridge = require('../desktop/bridge.cjs')
const { request } = require('../desktop/ai.cjs')
const { Client } = require('@modelcontextprotocol/sdk/client/index.js')
const { StdioClientTransport } = require('@modelcontextprotocol/sdk/client/stdio.js')
const name = 'A quieter dawn.md'
function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'connections-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const v = new Vault(root)
  sample.seedDemo(v)
  return v
}
function publish(v) {
  wiki.publish(v, wiki.prepare(v, sample.name), sample.walkthrough, 'test')
}
function compare(v, personal = false) {
  const { anchors, results, batch } = discover(v, { name })
  const keys = [anchors[0].key, results[personal ? 1 : 0].key]
  return study.prepare(v, {
    mode: 'Compare',
    input: 'What changed?',
    keys,
    batch,
    includeWiki: true,
    history: [{ speaker: 'Reader', text: 'private history' }],
  })
}
function supported(task) {
  return {
    message: 'What changed between [e1] and [e2]?',
    insufficient: false,
    citations: task.packet.evidence.map((e) => ({ ref: e.ref, quote: e.text.slice(0, 60) })),
  }
}
test('match the two genuine follow-ups before ingesting any wiki and ignore generic overlap', (t) => {
  const v = fixture(t)
  for (const [a, b] of [
    [name, sample.name],
    ['Library hours.md', 'Two branches compared.md'],
  ]) {
    for (const [current, other] of [
      [a, b],
      [b, a],
    ]) {
      const data = discover(v, { name: current, personal: false })
      assert.deepEqual(
        data.results.map((r) => r.name),
        [other],
      )
      assert.equal(data.notes, 0)
      assert.equal(data.anchors[0].name, current)
    }
  }
  const data = discover(v, { name })
  assert.equal(data.results[1].type, 'note')
  assert.equal(data.results[1].modified > 0, true)
  assert.match(data.anchors[0].text, /nine minutes later/)
  assert.match(data.results[0].text, /cannot isolate/)
  assert.deepEqual(discover(v, { name, preview: true }), { count: 2 })
  assert.deepEqual(discover(v, { name, query: 'quantum tunneling' }).results, [])
})
test('deduplicate wiki citations and duplicate file contents, flag stale wiki evidence', (t) => {
  const v = fixture(t)
  publish(v)
  const original = path.join(v.dir('Sources'), sample.name)
  fs.copyFileSync(original, path.join(v.dir('Sources'), 'Z duplicate.md'))
  const data = discover(v, { name, personal: false })
  assert.equal(data.results.length, 1)
  assert.equal(data.results[0].topic, 'Light and traffic noise')
  const task = compare(v)
  fs.appendFileSync(original, '\nNew text')
  assert.throws(() => study.check(v, task, supported(task)), /changed/)
  const updated = discover(v, { name })
  assert.equal(updated.stale, 2)
  assert.ok(updated.results.every((r) => !r.topic))
})
test('two older notes can be compared with no current reading, and links explain the match', (t) => {
  const v = fixture(t)
  fs.writeFileSync(
    path.join(v.root, 'Unlisted.md'),
    'Thermal conductivity changes with temperature. See [[Another]].',
  )
  fs.writeFileSync(path.join(v.root, 'Another.md'), 'Thermal conductivity of the samples varied.')
  fs.writeFileSync(path.join(v.root, '.secret.md'), 'Thermal conductivity hidden folder.')
  const { results, batch } = discover(v, { query: 'thermal conductivity' })
  assert.equal(results.length, 2)
  assert.ok(results.every((r) => r.type === 'note' && r.linked))
  const task = study.prepare(v, {
    mode: 'Compare',
    batch,
    input: 'What did I think?',
    keys: results.map((r) => r.key),
  })
  assert.ok(study.check(v, task, supported(task)).citations.every((c) => c.type === 'note'))
  assert.equal(discover(v, { query: 'thermal conductivity', personal: false }).results.length, 0)
  assert.throws(() => selected(v, batch, [results[0].key, results[0].key]), /different/)
  assert.throws(() => selected(v, batch, ['p0', 'p12345']), /Unknown evidence/)
  assert.throws(() => selected(fixture(t), batch, ['p0', 'p1']), /Unknown evidence|Refresh/)
})
test('PDFs need local extraction and matching bytes, and preserve the page number', (t) => {
  const v = fixture(t)
  const filename = 'Notes.pdf'
  const file = path.join(v.dir('Sources'), filename)
  fs.writeFileSync(file, 'PDF fixture')
  const query = 'biological clocks'
  assert.deepEqual(discover(v, { query }).pending, [filename])
  const pdf = { hash: wiki.digest('PDF fixture'), pages: ['', 'Biological clocks in birds'] }
  rememberPdf(v, filename, pdf)
  const data = discover(v, { query })
  assert.equal(data.results[0].page, 2)
  assert.deepEqual(data.pending, [])
  fs.appendFileSync(file, 'changed')
  assert.throws(() => rememberPdf(v, filename, pdf), /Reopen/)
  assert.deepEqual(discover(v, { query }).pending, [filename])
})
test('comparison requires unchanged evidence from all documents or a clear abstention', (t) => {
  const v = fixture(t)
  const task = compare(v, true)
  const answer = supported(task)
  assert.doesNotMatch(
    JSON.stringify(task.packet),
    /private history|\.md|Reconsider|currentNote|hash|paragraph|title/,
  )
  assert.deepEqual(
    task.packet.evidence.map((e) => e.type),
    ['reading', 'note'],
  )
  assert.throws(() => study.search(task, 'light'), /No wiki access/)
  assert.throws(
    () => study.check(v, task, { ...answer, citations: answer.citations.slice(1) }),
    /every/,
  )
  assert.throws(() => study.check(v, task, { ...answer, message: 'Paraphrase [e99]' }), /Unknown/)
  assert.throws(
    () =>
      study.check(v, task, {
        ...answer,
        citations: [answer.citations[0], { ref: 'e2', quote: 'made up this quote' }],
      }),
    /does not match/,
  )
  const insufficient = { message: 'Need primary evidence.', citations: [], insufficient: true }
  assert.deepEqual(study.check(v, task, insufficient), insufficient)
  fs.appendFileSync(v.notePath(sample.name), ' changed')
  assert.throws(() => study.check(v, task, answer), /changed/)
  assert.throws(() => study.check(v, task, insufficient), /changed/)
})
test('direct provider receives the same approved text without file metadata or personal history', async (t) => {
  const v = fixture(t)
  const task = compare(v)
  const result = await request(
    task.packet,
    { provider: 'OpenAI', model: 'stub', key: 'not-a-key' },
    task.instruction,
    async (_, opts) => {
      const body = JSON.parse(opts.body)
      assert.deepEqual(JSON.parse(body.input), task.packet)
      assert.doesNotMatch(body.input, /\.md|My first instinct|private history/)
      assert.equal(body.store, false)
      return {
        ok: true,
        json: async () => ({
          output: [{ content: [{ type: 'output_text', text: JSON.stringify(supported(task)) }] }],
        }),
      }
    },
  )
  assert.equal(study.check(v, task, result).citations.length, 2)
})
test('one real MCP turn cannot browse the wiki, leak notes or reuse a finished share', async (t) => {
  const v = fixture(t)
  publish(v)
  const task = compare(v)
  const file = path.join(v.root, 'bridge')
  const client = new Client({ name: 'compare-test', version: '1' })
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
  const data = JSON.parse((await call('read_study')).content[0].text)
  assert.deepEqual(data.evidence, task.packet.evidence)
  assert.equal(data.canSearchWiki, false)
  assert.doesNotMatch(JSON.stringify(data), /\.md|My first instinct|private history/)
  const id = data.id,
    reply = supported(task)
  assert.equal((await call('read_source')).isError, true)
  assert.equal((await call('search_wiki', { id, query: 'light' })).isError, true)
  assert.equal(
    (await call('submit_turn', { id, reply: { ...reply, citations: [] } })).isError,
    true,
  )
  assert.ok(!(await call('submit_turn', { id, reply })).isError)
  assert.equal(received.reply.citations[1].name, sample.name)
  assert.equal((await call('read_study')).isError, true)
  assert.equal(wiki.view(v).history.length, 1)
})
test('wiki summary terms lead to the original quote and withdrawal invalidates the comparison', (t) => {
  const v = fixture(t)
  const claim = {
    ...sample.walkthrough[1],
    summary: 'Which variables are confounded in these observations?',
  }
  wiki.publish(v, wiki.prepare(v, sample.name), [claim], 'test')
  const data = discover(v, { query: 'confounded variables', personal: false })
  assert.equal(data.results.length, 1)
  assert.equal(data.results[0].text, claim.quote)
  const task = compare(v)
  wiki.undo(v, wiki.view(v).history[0].at)
  assert.throws(() => study.check(v, task, supported(task)), /Wiki evidence changed/)
})
test('selected sentences are offered verbatim, search terms alone do not replace the source', (t) => {
  const v = fixture(t)
  const query = 'The dawn chorus started nine minutes later on the dimmed blocks.'
  const data = discover(v, { name, query, selection: true })
  assert.equal(data.anchors[0].text, query)
  assert.notEqual(discover(v, { name, query: 'researchers' }).anchors[0].text, 'researchers')
  assert.equal(
    discover(v, { name, query: 'astrophysics or astronomy', selection: true }).anchors.length,
    0,
  )
})
test('media without a transcript is surfaced, copied links cannot inflate support', (t) => {
  const v = fixture(t)
  const { saveWeb } = require('../desktop/web.cjs')
  const episode = saveWeb(v, { title: 'Episode', url: 'https://example.org/episode.mp3', text: '' })
  const article = {
    title: 'Ice shelf',
    url: 'https://example.org/shelf',
    text: 'Ice shelves melt quickly in warm seas.',
  }
  saveWeb(v, article)
  saveWeb(v, { ...article, text: article.text + ' More observations.' })
  const data = discover(v, { query: 'ice shelves' })
  assert.ok(data.missing.includes(episode))
  assert.equal(data.results.length, 1)
})
