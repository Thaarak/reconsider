const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { Vault } = require('../desktop/vault.cjs')
const { classify, saveWeb, parseWeb, preview, publicUrl } = require('../desktop/web.cjs')

test('public web links only, even for pasted metadata', () => {
  for (const url of [
    'file:///etc/hosts',
    'https://127.0.0.1/',
    'http://[::1]/',
    'http://localhost/',
    'https://a:b@example.org/',
    'http://169.254.169.254',
    'http://0x7f000001',
    'http://[::ffff:7f00:1]',
    'https://example.org:3000',
  ]) {
    assert.throws(() => publicUrl(url))
  }
})
test('video, audio, social and episode URLs are classified without accepting arbitrary iframes', () => {
  const video = classify('https://youtu.be/aircAruvnKk?t=1m5s')
  assert.equal(video.embed, 'https://www.youtube-nocookie.com/embed/aircAruvnKk?start=65')
  assert.equal(classify('https://www.youtube.com/shorts/aircAruvnKk').kind, 'YouTube')
  assert.equal(classify('https://youtube.com.evil.org/watch?v=aircAruvnKk').embed, undefined)
  assert.equal(classify('https://cdn.example.org/episode.mp3?a=1').kind, 'Audio')
  assert.equal(
    classify('https://open.spotify.com/episode/1234567890123456789012?si=x').kind,
    'Spotify',
  )
  assert.equal(classify('https://x.com/example/status/123').kind, 'X post')
})
test('import without executable markup and preserve a manual fallback for blocked sites', async () => {
  const link = 'https://example.org/page'
  const result = await preview(link, async () => ({
    url: link,
    html:
      '<title>A test article</title><article><script>throw new Error()</script><p>' +
      'Study results. '.repeat(50) +
      '</p></article>',
  }))
  assert.match(result.text, /Study results/)
  assert.doesNotMatch(result.text, /script|throw/)
  assert.equal(
    (
      await preview(link, async () => {
        throw Error('blocked')
      })
    ).text,
    '',
  )
})
test('reimporting the same preview keeps notes and avoids a duplicate, changed text saves separately', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'capture-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const vault = new Vault(root)
  const data = { title: 'A test', url: 'https://example.org/p?one=1', text: 'A source passage.' }
  const name = saveWeb(vault, data)
  vault.saveNote(name, 'A human note.', null)
  assert.equal(saveWeb(vault, data), name)
  assert.equal(parseWeb(vault.open(name).body).text, data.text)
  assert.notEqual(saveWeb(vault, { ...data, text: 'A different passage.' }), name)
  assert.equal(vault.open(name).note, 'A human note.')
})

test('attach a transcript after saving a link without replacing a note or a later edit', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'media-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const vault = new Vault(root)
  const { addText } = require('../desktop/web.cjs')
  const { prepare } = require('../desktop/wiki.cjs')
  const name = saveWeb(vault, { title: 'Lecture', url: 'https://youtu.be/aircAruvnKk', text: '' })
  const original = vault.open(name).body
  vault.saveNote(name, 'Personal writing', null)
  assert.throws(() => prepare(vault, name), /No source text/)
  addText(vault, name, original, 'The lecture transcript.')
  assert.throws(() => addText(vault, name, original, 'Replace text'), /changed/)
  assert.equal(vault.open(name).note, 'Personal writing')
  assert.deepEqual(prepare(vault, name).packet.pages, [
    { page: 1, text: 'The lecture transcript.' },
  ])
})
