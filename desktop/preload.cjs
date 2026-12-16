const { contextBridge, ipcRenderer } = require('electron')
const api = { mac: process.platform === 'darwin' }
for (const channel of [
  'graph',
  'readNote',
  'writeNote',
  'createNote',
  'native',
  'unpair',
  'connectAgent',
  'verifyAgent',
  'openAgent',
  'recall',
  'study',
  'savePractice',
  'wiki',
  'updateWiki',
  'undo',
  'stopSharing',
  'connection',
  'wikiFolder',
  'list',
  'open',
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
  'discard',
]) {
  api[channel] = async (...args) => {
    const result = await ipcRenderer.invoke(channel, ...args)
    if (result.error) throw new Error(result.error)
    return result.value
  }
}
api.onStudy = (fn) => {
  const handler = (_, status) => fn(status)
  ipcRenderer.on('studyResult', handler)
  return () => ipcRenderer.removeListener('studyResult', handler)
}
api.listen = (fn) => {
  const handler = (_, status) => fn(status)
  ipcRenderer.on('agentResult', handler)
  return () => ipcRenderer.removeListener('agentResult', handler)
}
contextBridge.exposeInMainWorld('workspace', api)
