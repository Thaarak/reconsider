const { app, dialog } = require('electron')
const path = require('node:path')
const fs = require('node:fs')
const assert = require('node:assert/strict')
const base = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'reconsider-ui-'))
const root = path.join(base, 'vault')
fs.mkdirSync(root)
app.setPath('userData', base)
const delay = (t) => new Promise((resolve) => setTimeout(resolve, t))
app.on('browser-window-created', (_, window) => {
  const web = window.webContents
  web.setBackgroundThrottling(false)
  web.on('console-message', (msg) => {
    if (msg.level === 'error') console.log(msg.message.slice(0, 250))
  })
  web.once('did-finish-load', async () => {
    const js = (code) => web.executeJavaScript(code)
    const click = async (selector) => {
      await js("document.querySelector('" + selector + "').click()")
      await delay(180)
    }
    const wait = async (test) => {
      for (let i = 0; i < 60; i++) {
        if (await js(test)) return
        await delay(210)
      }
      throw Error('Timeout: ' + test)
    }
    const type = async (selector, value) =>
      js(
        `(()=>{const el=document.querySelector('${selector}');Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value').set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event('input',{bubbles:true}))})()`,
      )
    const link = async (url) => {
      await click('.add')
      await type('.importDialog input', url)
      await delay(180)
      await click('.importDialog .wide')
      await wait('!!document.querySelector(".importDialog textarea")')
      await click('.importDialog .primary')
      await wait('!document.querySelector(".importDialog")')
    }
    try {
      await wait('!!document.querySelector(".wikiAction")')
      assert.ok(
        await js(
          'document.querySelector(".left").clientWidth>250 && document.querySelector(".right").clientWidth>250',
        ),
      )
      await click('.add')
      await click('.importDialog button')
      await click('.practiceButton')
      await type('.practice textarea', 'Light and traffic are both possible causes.')
      await click('.reveal')
      await wait('!!document.querySelector(".recallText")')
      await click('.rate button:nth-child(2)')
      await click('.practiceFoot button')
      await wait('document.querySelector(".practiceFoot").innerText.includes("Saved")')
      await click('.practiceTitle button')
      await click('.wikiAction')
      await click('.sampleButton')
      await wait('!!document.querySelector(".evidence")')
      const key = async (keyCode, modifiers = []) => {
        await js('window.focus()')
        web.sendInputEvent({ type: 'keyDown', keyCode, modifiers })
        web.sendInputEvent({ type: 'keyUp', keyCode, modifiers })
        await delay(180)
      }
      const mod = process.platform === 'darwin' ? 'meta' : 'control'
      // The new reading should find older evidence even before it is added to the wiki.
      const sampleRoot = path.join(base, 'Sample vault')
      const sampleVault = new (require('../desktop/vault.cjs').Vault)(sampleRoot)
      sampleVault.addPosition('The dawn chorus.md', {
        claim: 'Traffic explains it.',
        reason: 'Rushing cars',
        test: 'Traffic patterns stayed stable',
      })
      await click('.files button[title="A quieter dawn.md"]')
      await js('window.pinned=document.querySelector(".paperScroll");true')
      await click('.findConnections')
      await wait('!!document.querySelector(".excerpt")')
      assert.equal(await js('document.querySelectorAll(".excerpt").length'), 3)
      assert.equal(await js('document.querySelectorAll(".excerpt input:checked").length'), 1)
      await click('.excerpt:not(.included) input')
      await click('.startCompare')
      await wait('!!document.querySelector(".sendComparison")')
      assert.equal(await js('document.querySelectorAll(".outgoing section").length'), 2)
      await click('.sendComparison')
      await wait('!!document.querySelector(".comparison .promptBox")')
      const compare = require('../desktop/bridge.cjs').request
      const connection = path.join(base, 'agent-connection.json')
      const sent = await compare(connection, 'read_study')
      assert.equal(sent.mode, 'Compare')
      assert.ok(sent.evidence.every((e) => e.type === 'reading'))
      await compare(connection, 'submit_turn', {
        id: sent.id,
        reply: {
          message: 'The dimmed blocks changed [e1]. This addresses a limitation [e2].',
          insufficient: false,
          citations: sent.evidence.map((e) => ({ ref: e.ref, quote: e.text.slice(0, 35) })),
        },
      })
      await wait('document.querySelectorAll(".agentAnswer blockquote").length===2')
      await click('.comparison button[aria-label="Close comparison"]')
      await click('.startCompare')
      await wait('!!document.querySelector(".agentAnswer")')
      await key('Escape')
      assert.equal(await js('window.pinned===document.querySelector(".paperScroll")'), true)
      await click('.reviewPositions')
      await wait('!!document.querySelector(".topicLink")')
      assert.equal(
        await js(
          'document.querySelector(".connections").innerText.includes("Traffic explains it.")',
        ),
        false,
      )
      await click('.revisit')
      assert.equal(await js('document.querySelector(".revealPrior").disabled'), true)
      await type('.connections textarea', 'The dimmed sites started later.')
      await click('.revealPrior')
      assert.ok(
        await js(
          'document.querySelector(".connections").innerText.includes("Traffic explains it.")',
        ),
      )
      await click('.decisions button:nth-child(2)')
      await type('.connections label:last-of-type textarea', 'Both factors could matter.')
      await click('.saveReview')
      await wait('!!document.querySelector(".connections [role=status]")')
      await click('.connections button[title="Close connections"]')
      assert.equal(sampleVault.positions().length, 1)
      assert.equal(require('../desktop/revisit.cjs').history(sampleVault).length, 1)
      await click('.excerpt.included + h4 + .excerpt .evidenceLinks button')
      await wait('!!document.querySelector(".evidenceTarget")')
      await js(
        '(()=>{const range=document.createRange(); range.selectNodeContents(document.querySelector(".evidenceTarget")); const sel=window.getSelection();sel.removeAllRanges();sel.addRange(range)})()',
      )
      await click('.findConnections')
      await wait(
        'document.querySelector(".insights .search input").value.includes("cannot isolate")',
      )
      await click('.wikiNav')

      await click('.topicList button:last-child')
      await js('window.confirm=()=>true;true')
      await click('.history button')
      await wait('!!document.querySelector(".wikiEmpty")')
      fs.writeFileSync(path.join(root, 'Ecology.md'), '[[Field notes]]')
      fs.writeFileSync(path.join(root, 'Field notes.md'), 'My observation')
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [root] })
      await click('.vault .nav')
      await click('.menu button')
      await wait('!!document.querySelector(".bringIn")')
      assert.equal(await js('!!document.querySelector(".explorer,.ribbon,.insights")'), false)
      assert.equal(await js('document.querySelectorAll(".files button").length'), 0)
      await click('.bringIn .findConnections')
      await type('.insights .search input', 'field')
      await click('.insights .search button:last-child')
      await wait('document.querySelectorAll(".insights .excerpt").length===2')
      assert.equal(await js('document.querySelectorAll(".excerpt input:checked").length'), 0)
      await click('.excerpt input')
      await click('.excerpt:not(.included) input')
      await click('.startCompare')
      await wait('!!document.querySelector(".comparison")')
      assert.equal(await js('document.querySelectorAll(".outgoing section").length'), 2)
      assert.equal(fs.existsSync(connection), false)
      await click('.sendComparison')
      await wait('!!document.querySelector(".comparison .promptBox")')
      const noteRequest = await compare(connection, 'read_study')
      assert.ok(noteRequest.evidence.every((e) => e.type === 'note'))
      assert.equal(noteRequest.evidence.length, 2)
      await key('Escape')
      await wait('!document.querySelector(".comparison")')
      assert.equal(fs.existsSync(connection), false)
      await key('W', [mod])
      await key('G', [mod])
      await wait('document.querySelectorAll(".right .map circle").length===2')
      await js(
        'document.querySelector(".map g[data-node]").dispatchEvent(new MouseEvent("click",{bubbles:true}))',
      )
      await wait('!!document.querySelector(".notePreview .internal")')
      await click('.notePreview .internal')
      await wait('document.querySelector(".notePreview").innerText.includes("My observation")')
      await click('.noteMeta button[title="Edit Markdown"]')
      await type('.editor textarea', 'A new connection [[Eco')
      await wait('!!document.querySelector(".completions button")')
      await js(
        'document.querySelector(".completions button").dispatchEvent(new MouseEvent("mousedown",{bubbles:true}))',
      )
      await wait('document.querySelector(".noteMeta").innerText.includes("Saved")')
      assert.equal(
        fs.readFileSync(path.join(root, 'Field notes.md'), 'utf8'),
        'A new connection [[Ecology]]',
      )
      // Keyboard shortcuts are native Electron input events, including Cmd+W.
      await key('T', [mod])
      await wait('!!document.querySelector(".newTab")')
      await key('N', [mod])
      await wait('!!document.querySelector(".paletteSearch input")')
      await type('.paletteSearch input', 'Notebook')
      await delay(100)
      await key('Enter')
      await wait('!!document.querySelector(".right .editor textarea")')
      const notebook = path.join(root, 'Notebook.md')
      await type('.editor textarea', 'One prompt [[Ecology]]')
      await key('S', [mod])
      await wait('document.querySelector(".noteMeta").innerText.includes("Saved")')
      assert.equal(fs.readFileSync(notebook, 'utf8'), 'One prompt [[Ecology]]')
      fs.writeFileSync(notebook, 'Another editor made a change.')
      await wait(
        'document.querySelector(".editor textarea").value==="Another editor made a change."',
      )
      await type('.editor textarea', 'Local draft')
      fs.writeFileSync(notebook, 'External draft')
      await wait('document.querySelector(".noteMeta").innerText.includes("Unsaved")')
      assert.equal(await js('document.querySelector(".editor textarea").value'), 'Local draft')
      assert.equal(fs.readFileSync(notebook, 'utf8'), 'External draft')
      dialog.showMessageBox = async () => ({ response: 1 })
      await click('.error button')
      await wait('document.querySelector(".editor textarea").value==="External draft"')
      await key('E', [mod])
      await wait('!!document.querySelector(".right .notePreview")')
      await key('F', [mod])
      await wait('!!document.querySelector(".findNote input")')
      await type('.findNote input', 'draft')
      await delay(100)
      await key('Enter')
      assert.equal(await js('document.querySelector(".editor textarea").selectionStart'), 9)
      await key('Escape')
      await key('F', [mod, 'shift'])
      await type('.noteSearch .search input', '"external draft"')
      await wait('document.querySelector(".searchResults strong")?.innerText==="Notebook"')
      const count = await js('document.querySelectorAll("[role=tab]").length')
      await key('O', [mod])
      await type('.paletteSearch input', 'Ecology')
      await delay(100)
      await key('Enter')
      await wait('document.querySelectorAll("[role=tab]").length===' + (count + 1))
      await key('W', [mod])
      await wait('document.querySelectorAll("[role=tab]").length===' + count)
      await key('T', [mod, 'shift'])
      await wait('document.querySelectorAll("[role=tab]").length===' + (count + 1))
      await key('P', [mod])
      await type('.paletteSearch input', 'open graph')
      await delay(100)
      await key('Enter')
      await wait('document.querySelectorAll(".map circle").length===3')
      await click('button[title="Graph settings"]')
      await type('.graphOptions input[type="search"]', 'Ecology')
      await wait('document.querySelectorAll(".map circle").length===1')
      await click('.graphOptions button')
      await wait('document.querySelectorAll(".map circle").length===3')
      await click('button[title="Close graph settings"]')

      const pdf = path.join(base, 'Paper.pdf')
      fs.writeFileSync(pdf, await web.printToPDF({}))
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [pdf] })
      await click('.add')
      await click('.upload')
      await wait('!!document.querySelector("canvas")')
      await click('.foot button')
      await wait('document.querySelector(".noteMeta").innerText.includes("Saved")')
      assert.match(
        fs.readFileSync(path.join(root, 'Reconsider/Notes/Paper (pdf notes).md'), 'utf8'),
        /page=1/,
      )
      await js('window.pinned=document.querySelector(".left canvas");true')
      await key('O', [mod])
      await type('.paletteSearch input', 'Notebook')
      await delay(120)
      await key('Enter')
      await wait('!!document.querySelector(".right .notePreview")')
      await key('N', [mod])
      await type('.paletteSearch input', 'Margin')
      await delay(120)
      await key('Enter')
      await wait('!!document.querySelector(".right .editor textarea")')
      await type('.editor textarea', 'Check this new note before opening graph.')
      await key('G', [mod])
      await wait('!!document.querySelector(".right .map")')
      assert.equal(
        fs.readFileSync(path.join(root, 'Margin.md'), 'utf8'),
        'Check this new note before opening graph.',
      )
      await key('W', [mod])
      await key('T', [mod, 'shift'])
      await wait('!!document.querySelector(".right .map")')
      await js(
        '(()=>{const dataTransfer=new DataTransfer(),t=document.querySelectorAll(".tabStrip>div");for(const [target,event] of [[t[0],"dragstart"],[t[1],"drop"],[t[0],"dragend"]])target.dispatchEvent(new DragEvent(event,{bubbles:true,dataTransfer}))})()',
      )
      await delay(120)
      assert.equal(
        await js('window.pinned!==null&&window.pinned===document.querySelector(".left canvas")'),
        true,
      )
      await click('.wikiAction')
      await click('.wikiDialog .primary')
      await wait('!!document.querySelector(".promptBox")')
      const request = require('../desktop/bridge.cjs').request
      const file = path.join(base, 'agent-connection.json')
      const packet = await request(file, 'read')
      console.log('pdf text length', packet.pages[0].text.length)
      await request(file, 'submit', {
        id: packet.id,
        claims: [
          {
            quote: packet.pages[0].text.slice(0, 35),
            page: 1,
            topic: 'Reading',
            summary: 'The reading room',
          },
        ],
      })
      await wait('!document.querySelector(".wikiDialog")')
      await click('.wikiNav')
      await click('.evidence button')
      await wait('!!document.querySelector("canvas")')
      await link('https://example.org/article')
      await wait('document.querySelector("article").innerText.includes("Example passage")')
      await type('.editor textarea', 'My notes on the article.')
      await click('.foot button')
      await wait('document.querySelector(".noteMeta").innerText.includes("Saved")')
      assert.match(await js('document.querySelector(".editor textarea").value'), /example.org/)
      await link('https://example.org/episode.mp3')
      await click('button.attach')
      await type('form.attach textarea', 'A transcript added later.')
      await key('G', [mod])
      await wait('!!document.querySelector(".right .map")')
      assert.equal(
        await js('document.querySelector("form.attach textarea").value'),
        'A transcript added later.',
      )
      await click('form.attach button')
      await wait(
        'document.querySelector("article").innerText.includes("A transcript added later.")',
      )

      console.log('Pass')
      app.exit(0)
    } catch (err) {
      console.log(err)
      console.log(await js('document.body.innerText.slice(-1300)'))
      app.exit(1)
    }
  })
})
// Stub only the preview fetch. The import, reader, vault and wiki all run locally.
const webSource = require('../desktop/web.cjs')
webSource.preview = (raw) => ({
  ...webSource.classify(raw),
  title: raw.endsWith('mp3') ? 'Episode' : 'Example',
  text: raw.endsWith('mp3') ? '' : 'Example passage',
})
app.on('quit', () => fs.rmSync(base, { recursive: true, force: true }))
require('../desktop/main.cjs')
