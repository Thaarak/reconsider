const fs = require('node:fs')

// Treat filesystem notifications as invalidations. Re-read through the same
// checked paths as a manual refresh, never directly from a reported filename.
function watch(root, notify) {
  let timer, watcher
  const stop = () => {
    clearTimeout(timer)
    watcher?.close()
  }
  try {
    watcher = fs.watch(root, { recursive: true, persistent: false }, (event, name) => {
      if (name && (/(^|[\\/])\./.test(name) || name.endsWith('.tmp'))) return
      if (event === 'change' && name && !/\.md$/i.test(name)) return
      clearTimeout(timer)
      timer = setTimeout(() => notify(root), 240)
    })
    watcher.on('error', stop)
  } catch {
    /* Window focus and manual refresh still work without recursive watch. */
  }
  return stop
}
module.exports = { watch }
