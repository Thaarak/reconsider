const dns = require('node:dns')
const https = require('node:https')
const http = require('node:http')
const path = require('node:path')
const ip = require('ipaddr.js')
const { readText, writeNew, sourceName, replaceExisting } = require('./vault.cjs')

function publicUrl(raw) {
  const url = new URL(raw)
  const host = url.hostname.replace(/^\[|\]$/g, '')
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.port ||
    url.username ||
    url.password ||
    !host.includes('.') ||
    host.endsWith('.local') ||
    (ip.isValid(host) && ip.process(host).range() !== 'unicast') ||
    url.href.length > 6000
  )
    throw Error('Use a public HTTP or HTTPS link without a login or custom port.')
  return url
}

// Resolve once at connection time. Redirects must pass the same checks.
function publicLookup(name, options, done) {
  dns.lookup(name, { all: true, verbatim: false }, (err, addresses) => {
    if (err) return done(err)
    const list = addresses.filter((a) => ip.process(a.address).range() === 'unicast')
    if (!list.length) return done(Error('No public address.'))
    if (options.all) done(null, list)
    else done(null, list[0].address, list[0].family)
  })
}

function download(raw, signal, redirects = 0) {
  const url = publicUrl(raw)
  if (redirects > 5) throw Error('Too many redirects.')
  return new Promise((resolve, reject) => {
    const req = (url.protocol === 'https:' ? https : http).get(
      url,
      {
        agent: false,
        signal,
        lookup: publicLookup,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (compatible; Reconsider/0.2; +https://github.com/Thaarak/reconsider)',
          Accept: 'text/html, text/plain, application/json',
        },
      },
      async (res) => {
        try {
          if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
            res.destroy()
            return resolve(download(new URL(res.headers.location, url), signal, redirects + 1))
          }
          if (res.statusCode !== 200) throw Error('This site did not return the source.')
          const type = res.headers['content-type'] || 'text/html'
          if (!/^(text\/(html|plain)|application\/(xhtml\+xml|json))\b/i.test(type))
            throw Error('Unsupported type.')
          const chunks = []
          let size = 0
          for await (const part of res) {
            size += part.length
            if (size > 4_000_000) throw Error('Page too large.')
            chunks.push(part)
          }
          resolve({ html: Buffer.concat(chunks).toString(), type, url: url.href })
        } catch (e) {
          res.destroy()
          reject(e)
        }
      },
    )
    req.on('error', reject)
  })
}

function classify(raw) {
  const url = publicUrl(raw)
  const host = url.hostname.replace(/^(www|mobile|m|music)\./, '')
  const bits = url.pathname.split('/').filter(Boolean)
  if (['youtu.be', 'youtube.com', 'youtube-nocookie.com'].includes(host)) {
    const id =
      host === 'youtu.be'
        ? bits[0]
        : ['shorts', 'live', 'embed'].includes(bits[0])
          ? bits[1]
          : url.searchParams.get('v')
    if (/^[\w-]{11}$/.test(id)) {
      const t = url.searchParams.get('t') || url.searchParams.get('start') || ''
      const match = t.match(/^(?:(\d+)h)?(?:(\d+)m)?(\d+)s?$/)
      const start = match ? +(match[1] || 0) * 3600 + +(match[2] || 0) * 60 + +match[3] : 0
      return {
        kind: 'YouTube',
        url: 'https://www.youtube.com/watch?v=' + id + (start ? '&t=' + start + 's' : ''),
        embed: 'https://www.youtube-nocookie.com/embed/' + id + (start ? '?start=' + start : ''),
      }
    }
  }
  if (
    host === 'open.spotify.com' &&
    bits.at(-2) === 'episode' &&
    /^[a-zA-Z0-9]{22}$/.test(bits.at(-1))
  ) {
    const route = 'episode/' + bits.at(-1)
    return {
      kind: 'Spotify',
      url: 'https://open.spotify.com/' + route,
      embed: 'https://open.spotify.com/embed/' + route,
    }
  }
  if (
    ['x.com', 'twitter.com'].includes(host) &&
    /^\d+$/.test(bits[2]) &&
    bits[1] === 'status' &&
    /^\w+$/.test(bits[0])
  )
    return { kind: 'X post', url: 'https://twitter.com/' + bits[0] + '/status/' + bits[2] }
  if (url.protocol === 'https:' && /\.(mp3|m4a|ogg|wav|aac)$/i.test(url.pathname))
    return { kind: 'Audio', url: url.href }
  return { kind: 'Article', url: url.href }
}

function extract({ html, url, type = '' }) {
  if (type.startsWith('text/plain')) return { text: html.trim() }
  const { JSDOM } = require('jsdom')
  const { Readability } = require('@mozilla/readability')
  // No resources, scripts or markup are passed to the desktop reader.
  const dom = new JSDOM(html, { url })
  try {
    const doc = dom.window.document
    const result = new Readability(doc, {
      charThreshold: 80,
      maxElemsToParse: 50000,
      serializer: (node) => node,
    }).parse()
    if (!result) throw Error('No article found.')
    const blocks = [...result.content.querySelectorAll('p,h1,h2,h3,h4,li,pre,blockquote')]
      .filter((el) => !el.querySelector('p,li,pre,blockquote'))
      .map((el) => (el.tagName.startsWith('H') ? '## ' : '') + el.textContent.trim())
      .filter(Boolean)
    return {
      title: result.title,
      text: blocks.length ? blocks.join('\n\n') : result.textContent.trim(),
    }
  } finally {
    dom.window.close()
  }
}

function cleanTitle(title) {
  const chars = Array.from(
    String(title || '')
      .replace(/[\\/<>:"|?*#\[\]\x00-\x1f]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/^\.+/, ''),
  ).slice(0, 120)
  while (Buffer.byteLength(chars.join('')) > 185) chars.pop()
  return chars.join('').trim()
}

async function preview(raw, fetchPage = download) {
  const data = classify(raw)
  const site = new URL(data.url)
  let title =
    site.hostname.replace(/^www\./, '') +
    ' ' +
    decodeURI(site.pathname.split('/').filter(Boolean).at(-1) || '').replace(/[-_]/g, ' ')
  let text = ''
  const signal = AbortSignal.timeout(13000)
  try {
    if (data.kind === 'Article') {
      const result = extract(await fetchPage(data.url, signal))
      title = result.title || title
      text = result.text
    } else if (data.kind !== 'Audio') {
      const endpoint = {
        'X post': 'https://publish.twitter.com/oembed?omit_script=1&url=',
        YouTube: 'https://www.youtube.com/oembed?format=json&url=',
        Spotify: 'https://open.spotify.com/oembed?url=',
      }[data.kind]
      const result = JSON.parse(
        (await fetchPage(endpoint + encodeURIComponent(data.url), signal)).html,
      )
      title = result.title || title
      if (data.kind === 'X post') {
        const { JSDOM } = require('jsdom')
        const fragment = JSDOM.fragment(result.html)
        text = fragment.querySelector('blockquote p')?.textContent || ''
        title = 'Post by ' + (result.author_name || site.pathname.split('/')[1])
      }
    }
  } catch {
    /* The original link and a manual paste are still useful. */
  }
  return { ...data, title: cleanTitle(title), text: text.length <= 500000 ? text : '' }
}

const marker = '<!-- Reconsider source v1 -->\n'
function parseWeb(body) {
  if (typeof body !== 'string' || !body.startsWith(marker)) return null
  const match = body.slice(marker.length).match(/^# (.+)\n\n\[Original\]\(<([^>\n]+)>\)\n\n/)
  if (!match) return null
  try {
    return {
      ...classify(match[2]),
      title: match[1],
      text: body.slice(marker.length + match[0].length).trim(),
    }
  } catch {
    return null
  }
}
function saveWeb(vault, { url, title, text }) {
  const item = classify(url)
  const base = cleanTitle(title)
  if (!base || typeof text !== 'string' || text.length > 500000)
    throw Error('Provide a title and up to 500,000 characters.')
  const body = marker + '# ' + base + '\n\n[Original](<' + item.url + '>)\n\n' + text.trim() + '\n'
  for (let n = 1; n < 1000; n++) {
    const name = base + (n === 1 ? '' : ' (' + n + ')') + '.md'
    const dest = path.join(vault.dir('Sources'), name)
    const previous = readText(dest)
    if (previous === body) return name
    if (previous === null) {
      writeNew(dest, body)
      return name
    }
  }
  throw Error('Choose a different title.')
}
function addText(vault, name, original, text) {
  const item = parseWeb(original)
  if (!item || item.text || !text.trim() || text.length > 500000)
    throw Error('Choose a link with no text and paste up to 500,000 characters.')
  const file = path.join(vault.dir('Sources'), sourceName(name))
  if (readText(file) !== original) throw Error('Source changed. Reopen it first.')
  const body = original.trimEnd() + '\n\n' + text.trim() + '\n'
  replaceExisting(file, body, original)
  return { body, web: parseWeb(body) }
}
module.exports = { addText, preview, parseWeb, saveWeb, classify, extract, publicUrl }
