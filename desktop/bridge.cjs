const fs = require('node:fs')
const net = require('node:net')
const path = require('node:path')
const { randomBytes } = require('node:crypto')
const { instruction } = require('./ai.cjs')
const study = require('./study.cjs')
const wiki = require('./wiki.cjs')

// Only listen during an explicit share. The stdio adapter reads a new local
// capability for each session. No vault path or provider secret goes to the agent.
function channel(socket, receive) {
  socket.setEncoding('utf8')
  socket.setTimeout(15000, () => socket.destroy(Error('Connection timed out.')))
  let data = ''
  socket.on('data', (part) => {
    data += part
    if (data.length > 2000000) return socket.destroy(Error('Message too large.'))
    if (data.includes('\n')) {
      socket.removeAllListeners('data')
      try {
        receive(JSON.parse(data.split('\n')[0]))
      } catch (e) {
        socket.end(JSON.stringify({ error: e.message }) + '\n')
      }
    }
  })
}

function request(file, action, args = {}) {
  return new Promise((resolve, reject) => {
    if (!fs.existsSync(file))
      throw Error('Select a source in Reconsider and choose Share with agent.')
    const { port, token } = JSON.parse(fs.readFileSync(file, 'utf8'))
    const socket = net.createConnection({ host: '127.0.0.1', port }, () =>
      socket.write(JSON.stringify({ token, action, args }) + '\n'),
    )
    socket.on('error', () => reject(Error('Reopen sharing in Reconsider.')))
    socket.on('close', () => reject(Error('Sharing has ended.')))
    channel(socket, (reply) => {
      socket.end()
      if (reply.error) reject(Error(reply.error))
      else resolve(reply.result)
    })
  })
}

async function share(file, vault, task, notify, expiry = 30 * 60 * 1000) {
  const token = randomBytes(32).toString('hex')
  let active = true
  let timer
  const server = net.createServer((socket) => {
    socket.on('error', () => {})
    channel(socket, (message) => {
      if (!active || message.token !== token) throw Error('No active permission.')
      let result
      if (task.kind === 'study') {
        if (message.action === 'read_study')
          result = { id: task.id, instruction: task.instruction, ...task.packet }
        else if (message.args?.id !== task.id) throw Error('Unknown or expired study request.')
        else if (message.action === 'search_wiki') result = study.search(task, message.args.query)
        else if (message.action === 'submit_turn') {
          const reply = study.check(vault, task, message.args.reply)
          result = { accepted: true }
          close()
          notify({ type: 'study', reply })
        } else throw Error('This share is for study only.')
      } else if (message.action === 'read') result = { id: task.id, instruction, ...task.packet }
      else if (message.action === 'submit' && message.args?.id === task.id) {
        const updated = wiki.publish(vault, task, message.args.claims, 'MCP agent')
        result = { saved: updated.history[0].titles }
        close()
        notify('saved')
      } else throw Error('Unknown or expired request.')
      socket.end(JSON.stringify({ result }) + '\n')
    })
  })
  function close() {
    active = false
    clearTimeout(timer)
    server.close()
    try {
      fs.unlinkSync(file)
    } catch {}
  }
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  try {
    const temp = file + '.' + token
    fs.writeFileSync(temp, JSON.stringify({ token, port: server.address().port }), {
      flag: 'wx',
      mode: 0o600,
    })
    fs.renameSync(temp, file)
  } catch (e) {
    close()
    throw e
  }
  timer = setTimeout(() => {
    close()
    notify('expired')
  }, expiry)
  return close
}
function config(file) {
  return {
    command: process.execPath,
    args: [path.join(__dirname, 'mcp.cjs'), file],
    env: { ELECTRON_RUN_AS_NODE: '1' },
  }
}
module.exports = { request, share, config }
