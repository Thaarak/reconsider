const { contextBridge, ipcRenderer } = require('electron')
const api = { mac: process.platform === 'darwin' }
for (const channel of [
  'list',
  'open',
  'save',
  'position',
  'folder',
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
contextBridge.exposeInMainWorld('workspace', api)
