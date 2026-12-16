const { contextBridge, ipcRenderer } = require('electron')
const api = { mac: process.platform === 'darwin' }
for (const channel of [
  'wiki',
  'updateWiki',
  'undo',
  'stopSharing',
  'connection',
  'wikiFolder',
  'list',
  'open',
  'save',
  'position',
  'folder',
  'copy',
  'addText',
  'preview',
  'saveWeb',
  'original',
  'import',
  'connect',
  'demo',
  'check',
  'discard',
]) {
  api[channel] = async (...args) => {
    const result = await ipcRenderer.invoke(channel, ...args)
    if (result.error) throw new Error(result.error)
    return result.value
  }
}
api.listen = (fn) => {
  const handler = (_, status) => fn(status)
  ipcRenderer.on('agentResult', handler)
  return () => ipcRenderer.removeListener('agentResult', handler)
}
contextBridge.exposeInMainWorld('workspace', api)
