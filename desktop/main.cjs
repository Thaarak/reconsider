const { app, BrowserWindow, dialog, ipcMain, shell, Menu, clipboard } = require('electron')
const fs = require('node:fs')
const path = require('node:path')
const { Vault, readText } = require('./vault.cjs')
const web = require('./web.cjs')
const wiki = require('./wiki.cjs')
const bridge = require('./bridge.cjs')
const { generate } = require('./ai.cjs')
const sample = require('./sample.cjs')

app.setName('Reconsider')
let win, vault, demo, config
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
    demo: vault.root === demo,
    sources: vault.sources(),
    positions: vault.positions(),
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
register('connection', () => ({ config: bridge.config(bridgeFile), shared: shared?.name }))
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
register('open', (name) => {
  const source = vault.open(name)
  return { ...source, web: web.parseWeb(source.body) }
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
register('save', (root, name, text, previous) => {
  if (root !== vault.root) throw Error('The workspace changed.')
  vault.saveNote(name, text, previous)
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
register('check', (name) => readText(vault.notePath(name)))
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
        ...(process.platform === 'darwin' ? [{ role: 'appMenu' }] : [{ role: 'fileMenu' }]),
        { role: 'editMenu' },
        { role: 'windowMenu' },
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
  })
  app.on('window-all-closed', () => app.quit())
}
