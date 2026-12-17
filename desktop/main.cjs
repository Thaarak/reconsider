const { app, BrowserWindow, dialog, ipcMain, shell, Menu, clipboard, screen } = require('electron')
const fs = require('node:fs')
const path = require('node:path')
const { Vault } = require('./vault.cjs')
const web = require('./web.cjs')
const notes = require('./notes.cjs')
const wiki = require('./wiki.cjs')
const bridge = require('./bridge.cjs')
const study = require('./study.cjs')
const agent = require('./agent.cjs')
const { generate, request } = require('./ai.cjs')
const { watch } = require('./watch.cjs')
const discover = require('./discover.cjs')
const revisit = require('./revisit.cjs')
const sample = require('./sample.cjs')

app.setName('Reconsider')
let win, vault, demo, config
let unwatch
function watchFolder() {
  unwatch?.()
  unwatch = watch(vault.root, (root) => {
    if (root === vault.root && win && !win.isDestroyed()) win.webContents.send('vaultChanged', root)
  })
}
app.on('will-quit', () => unwatch?.())
let closing = false
let bridgeFile,
  shared,
  working = false
function stopSharing() {
  shared?.close()
  shared = null
}
app.on('before-quit', stopSharing)

function describe() {
  return {
    folder: vault.root,
    obsidian: fs.existsSync(path.join(vault.root, '.obsidian')),
    graph: notes.index(vault),
    demo: vault.root === demo,
    sources: vault.sources(),
    positions: vault.positions(),
    reviews: revisit.history(vault),
    sample: sample.name,
  }
}

function choose(root) {
  if (working) throw Error('Wait for the wiki update to finish.')
  stopSharing()
  const next = new Vault(root)
  next.sources()
  next.positions()
  fs.writeFileSync(config, next.root)
  vault = next
  watchFolder()
  return describe()
}

function register(channel, action) {
  ipcMain.handle(channel, async (event, ...args) => {
    if (event.senderFrame !== win.webContents.mainFrame) throw Error('Unexpected window')
    try {
      return { value: await action(...args) }
    } catch (error) {
      return { error: error.message }
    }
  })
}

register('wiki', () => wiki.view(vault))
register('wikiFolder', () => shell.openPath(vault.dir('Wiki')))
register('undo', (at) => {
  if (working || shared) throw Error('Stop the current wiki update first.')
  return wiki.undo(vault, at)
})
register('stopSharing', stopSharing)
register('connection', async () => ({
  config: bridge.config(bridgeFile),
  shared: shared?.name,
  status: await agent.inspect(bridgeFile),
  prompt: agent.wikiPrompt,
  studyPrompt: agent.studyPrompt,
}))
register('verifyAgent', () => agent.verify(bridgeFile))
register('connectAgent', async () => {
  const choice = await dialog.showMessageBox(win, {
    type: 'question',
    message: 'Add Reconsider to Codex?',
    detail:
      'Registers this app as a local MCP server in your Codex configuration. No reading is shared. Restart Codex after adding it.',
    buttons: ['Cancel', 'Connect Codex'],
    cancelId: 0,
    defaultId: 1,
  })
  if (choice.response === 1) await agent.connect(bridgeFile)
  return agent.inspect(bridgeFile)
})
register('openAgent', async () => {
  if (!shared) throw Error('Start sharing first.')
  if ((await agent.inspect(bridgeFile)) !== 'configured')
    throw Error('Connect Codex first or copy the prompt into your agent.')
  return shell.openExternal(agent.link(shared.study))
})
register('recall', (root, name, pdf) => wiki.excerpt(current(root), name, pdf).pages)
register('savePractice', (root, payload) => study.save(current(root), payload))
register('study', async (root, data, options) => {
  if (root !== vault.root || working || shared)
    throw Error('Finish the other request before starting this turn.')
  working = true
  try {
    const task = study.prepare(vault, data)
    if (options.provider === 'MCP') {
      const close = await bridge.share(bridgeFile, vault, task, (status) => {
        shared = null
        if (win && !win.isDestroyed()) win.webContents.send('studyResult', status)
      })
      shared = { name: 'Study', study: true, close }
      return { sharing: true }
    }
    const raw = await request(task.packet, options, task.instruction)
    return { reply: study.check(vault, task, raw) }
  } finally {
    working = false
  }
})
register('updateWiki', async (root, name, pdf, options) => {
  if (root !== vault.root || working || shared)
    throw Error('Stop the current update or reopen the source.')
  working = true
  try {
    const task = wiki.prepare(vault, name, pdf)
    if (options.provider === 'MCP') {
      const close = await bridge.share(bridgeFile, vault, task, (status) => {
        shared = null
        if (win && !win.isDestroyed()) win.webContents.send('agentResult', status)
      })
      shared = { name, close }
      return { sharing: true }
    }
    if (options.provider === 'Sample' && vault.root === demo && name === sample.name) {
      return wiki.publish(vault, task, sample.walkthrough, 'Illustrative example')
    }
    const updates = await generate(task.packet, options)
    return wiki.publish(vault, task, updates, options.provider + ' · ' + options.model)
  } finally {
    working = false
  }
})
register('list', describe)
function current(root) {
  if (root !== vault.root) throw Error('Vault changed. Reopen the note.')
  return vault
}
register('graph', (root) => notes.index(current(root)))
register('readNote', (root, rel) => notes.read(current(root), rel))
register('writeNote', (root, rel, text, before) => notes.save(current(root), rel, text, before))
register('createNote', (root, title, parent, folder) =>
  notes.create(current(root), title, parent, folder),
)
register('searchNotes', (root, query) => notes.search(current(root), query))
register('discover', (root, params) => discover.discover(current(root), params))
register('indexPdf', (root, name, pdf) => discover.rememberPdf(current(root), name, pdf))
register('pdfBody', (root, name) => {
  if (!/\.pdf$/i.test(name)) throw Error('Choose a PDF.')
  return current(root).open(name, false).body
})
register('connections', (root, name, pdf) => revisit.find(current(root), name, pdf))
register('saveReview', (root, review) => revisit.save(current(root), review))
let bounds
register('native', async (root, rel, pair) => {
  const url = notes.uri(current(root), rel, 'window')
  await shell.openExternal(url)
  if (pair && !bounds && !win.isFullScreen() && !win.isMaximized()) {
    bounds = win.getBounds()
    const area = screen.getDisplayMatching(bounds).workArea
    win.setMinimumSize(450, 500)
    win.setBounds({ ...area, width: Math.floor(area.width * 0.52) })
    return true
  }
  return false
})
register('unpair', () => {
  if (!bounds) return
  win.setMinimumSize(920, 620)
  win.setBounds(bounds)
  bounds = null
})
register('open', (name) => {
  const source = vault.open(name)
  return { ...source, noteId: notes.readingPath(vault, name), web: web.parseWeb(source.body) }
})
register('preview', web.preview)
register('copy', (value) => clipboard.writeText(value))
register('addText', (name, original, text) => web.addText(vault, name, original, text))
register('saveWeb', (item) => {
  const name = web.saveWeb(vault, item)
  return { name, info: describe() }
})
register('original', (name) => {
  const item = web.parseWeb(vault.open(name).body)
  if (!item) throw Error('Link unavailable.')
  return shell.openExternal(item.url)
})
register('position', (root, name, data) => {
  if (vault.root !== root) throw Error('The workspace changed.')
  vault.addPosition(name, data)
  return true
})
register('folder', () => shell.openPath(vault.dir('Notes')))
register('demo', () => choose(demo))
register('connect', async () => {
  const picked = await dialog.showOpenDialog(win, {
    title: 'Choose a vault or a new folder for Reconsider',
    message:
      'Reconsider will create Sources, Notes, Positions and Wiki under Reconsider/ in this folder.',
    properties: ['openDirectory', 'createDirectory'],
  })
  if (!picked.canceled) return choose(picked.filePaths[0])
})
register('import', async () => {
  const picked = await dialog.showOpenDialog(win, {
    title: 'Copy a reading to this workspace',
    properties: ['openFile'],
    filters: [{ name: 'Reading', extensions: ['pdf', 'md', 'txt'] }],
  })
  if (picked.canceled) return
  const name = vault.importSource(picked.filePaths[0])
  return { info: describe(), name }
})
register('discard', async () => {
  const result = await dialog.showMessageBox(win, {
    message: 'Reload the version on disk and discard your local draft?',
    buttons: ['Keep draft', 'Reload'],
    cancelId: 0,
    defaultId: 0,
  })
  return result.response === 1
})

function openWindow() {
  win = new BrowserWindow({
    width: 1410,
    height: 900,
    minWidth: 920,
    minHeight: 620,
    backgroundColor: '#fafafc',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  })
  const session = win.webContents.session
  session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false))
  session.setPermissionCheckHandler(() => false)
  session.on('will-download', (event) => event.preventDefault())
  session.webRequest.onBeforeSendHeaders(
    { urls: ['https://www.youtube-nocookie.com/embed/*'] },
    (details, callback) => {
      const headers = details.requestHeaders
      if (details.resourceType === 'subFrame')
        headers.Referer = 'https://io.github.thaarak.reconsider/'
      callback({ requestHeaders: headers })
    },
  )
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (event) => event.preventDefault())
  win.on('close', async (event) => {
    if (closing || win.webContents.isCrashed()) return
    event.preventDefault()
    try {
      if (!(await win.webContents.executeJavaScript('window.finishSession?.() ?? true'))) return
    } catch {
      const result = dialog.showMessageBoxSync(win, {
        message: 'Could not verify your saved work.',
        buttons: ['Stay', 'Close anyway'],
        defaultId: 0,
        cancelId: 0,
      })
      if (result === 0) return
    }
    closing = true
    stopSharing()
    win.close()
  })
  win.loadFile(path.join(__dirname, '../dist/index.html'))
}

if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', () => win?.focus())
  app.whenReady().then(() => {
    const base = app.getPath('userData')
    bridgeFile = path.join(base, 'agent-connection.json')
    config = path.join(base, 'last-folder')
    const samplePath = path.join(base, 'Sample vault')
    fs.mkdirSync(samplePath, { recursive: true })
    demo = fs.realpathSync(samplePath)
    Menu.setApplicationMenu(
      Menu.buildFromTemplate([
        ...(process.platform === 'darwin'
          ? [{ role: 'appMenu' }]
          : [{ label: 'File', submenu: [{ role: 'quit' }] }]),
        { role: 'editMenu' },
        {
          label: 'Window',
          submenu: [
            { role: 'minimize' },
            { role: 'zoom' },
            ...(process.platform === 'darwin' ? [{ role: 'front' }] : []),
          ],
        },
      ]),
    )
    vault = new Vault(demo)
    sample.seedDemo(vault)
    if (fs.existsSync(config)) {
      const root = fs.readFileSync(config, 'utf8')
      try {
        vault = new Vault(root)
      } catch {
        dialog.showErrorBox(
          'Vault unavailable',
          'Opening the sample vault. Reconnect your folder when available.',
        )
      }
    }
    openWindow()
    watchFolder()
  })
  app.on('window-all-closed', () => app.quit())
}
