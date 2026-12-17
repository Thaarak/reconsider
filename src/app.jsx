import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  Check,
  ChevronDown,
  GraduationCap,
  Plug,
  FolderOpen,
  FolderSync,
  Library,
  Network,
  Waypoints,
  Search,
  FileText,
  Share2,
  PanelLeft,
  PenLine,
  Plus,
  RefreshCw,
  X,
} from 'lucide-react'
import { Graph } from './Graph.jsx'
import { NoteEditor } from './Notes.jsx'
import Practice from './Practice.jsx'
import { AgentDialog, WikiView, WikiDialog } from './Wiki.jsx'
import AddSource from './AddSource.jsx'
import Reader from './Reader.jsx'
import { SearchPane, Palette, Tabs } from './Navigation.jsx'
import { defaults } from './network.mjs'
import Connections from './Connections.jsx'
import './style.css'
import './workspace.css'
import Insights from './Insights.jsx'

const api = window.workspace
const title = (name) => name.replace(/\.[^.]+$/, '')
const nameOf = (folder) => folder.split(/[\\/]/).at(-1)
const blank = { claim: '', reason: '', test: '' }

function App() {
  const [vault, setVault] = useState(null)
  const [wiki, setWiki] = useState({ pages: [], history: [] })
  const [paired, setPaired] = useState(false)
  const [practice, setPractice] = useState(null)
  const [settings, setSettings] = useState(false)
  function study(ask) {
    if (shared) {
      setError('Finish or stop the shared wiki update first.')
      return
    }
    move(async () => setPractice({ ask }))
  }
  const [building, setBuilding] = useState(false)
  const [shared, setShared] = useState(null)
  const [updated, setUpdated] = useState(false)
  function showWiki(data, title = '') {
    setWikiTitle(title)
    setWiki(data)
    bindNote(vault, null, null)
    place({ mode: 'wiki' })
    setBuilding(false)
    setUpdated(false)
  }
  function build() {
    move(async () => setBuilding(true))
  }
  useEffect(
    () =>
      api.listen(async (status) => {
        setShared(null)
        setBuilding(false)
        if (status === 'expired') {
          setError('Agent sharing expired. Start a new update to share again.')
          return
        }
        try {
          const result = await api.wiki()
          setWiki(result)
          setUpdated(true)
        } catch (e) {
          report(e)
        }
      }),
    [],
  )
  const [adding, setAdding] = useState(false)
  const [source, setSource] = useState(null)
  const [error, setError] = useState('')
  const [positionError, setPositionError] = useState('')
  const [status, setStatus] = useState('Saved')
  const [page, setPage] = useState(1)
  const [showSidebar, setSidebar] = useState(true)
  const [menu, setMenu] = useState(false)
  const [busy, setBusy] = useState(false)
  const [noteId, setNoteId] = useState(null)
  const [wikiTitle, setWikiTitle] = useState('')
  const [note, setNote] = useState('')
  const [draft, setDraft] = useState(blank)
  const writer = useRef(null)
  const editorActions = useRef(null)
  const dialog = useRef(null)
  const connection = useRef(null)
  const session = useRef(null)
  const timer = useRef()
  const moving = useRef(false)
  const drag = useRef(null)
  const layout = useRef(null)

  // Tabs describe the right-hand pane only. A tab never owns a reader or a player.
  const [tabs, setTabs] = useState([{ mode: 'new' }])
  const [index, setIndex] = useState(0)
  const [recents, setRecents] = useState([])
  const [palette, setPalette] = useState(null)
  const [selected, setSelected] = useState('')
  const [graphSettings, setGraphSettings] = useState(defaults)
  const [kind, setKind] = useState('Notes')
  const [query, setQuery] = useState('')
  const [connections, setConnections] = useState(false)
  const [focusText, setFocusText] = useState('')
  const [jump, setJump] = useState(null)
  const dirtyReview = useRef(false)
  const transcript = useRef('')
  const closed = useRef([])
  const activeRoot = useRef()
  const keyHandler = useRef()
  const current = tabs[index]
  const mode = current.mode
  const trail = current.trail || []
  const forward = current.forward || []
  const lastNote = useRef(null)
  const [matches, setMatches] = useState(0)
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    let live = true
    setMatches(0)
    if (!source || source.pdf) return
    const timer = setTimeout(
      () =>
        api
          .discover(vault.folder, { name: source.name, personal: true, query: '', preview: true })
          .then((result) => {
            if (live) setMatches(result.count)
          })
          .catch(() => {}),
      650,
    )
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [source, updated, revision, wiki.history.length])

  function open(kind, seed = '') {
    setPalette({ kind, seed })
  }
  function readingSafe() {
    if (transcript.current) throw Error('Save or cancel your pasted text before changing readings.')
  }
  function place(item, replace = false, list = tabs, slot = index) {
    const existing = list.findIndex((t) =>
      item.mode === 'note' ? t.id === item.id : t.mode === item.mode && item.mode !== 'new',
    )
    if (existing >= 0 && (!replace || slot !== existing)) {
      setTabs(list.map((t, i) => (i === existing ? { ...t, ...item } : t)))
      setIndex(existing)
    } else if (replace || list[slot]?.mode === 'new') {
      setTabs(list.map((t, i) => (i === slot ? item : t)))
      setIndex(slot)
    } else {
      setTabs([...list, item])
      setIndex(list.length)
    }
  }
  async function loadPane(t) {
    if (t.mode === 'note') {
      const body = await api.readNote(vault.folder, t.id)
      if (body === null && t.id !== source?.noteId)
        throw Error('Note moved. Reopen it with the quick switcher.')
      bindNote(vault, t.id, body)
      return
    }
    if (t.mode === 'wiki' || t.mode === 'graph') setWiki(await api.wiki())
    bindNote(vault, null, null)
  }
  function reorder(from, to) {
    if (from === to || moving.current) return
    const list = tabs.slice()
    const [item] = list.splice(from, 1)
    list.splice(to, 0, item)
    setIndex(list.indexOf(current))
    setTabs(list)
  }
  function changeTab(i) {
    if (i === index || !tabs[i]) return
    move(async () => {
      await loadPane(tabs[i])
      setIndex(i)
    })
  }
  function addTab(undo = false) {
    move(async () => {
      const t = undo ? closed.current.at(-1) : { mode: 'new' }
      if (!t) return
      await loadPane(t)
      if (undo) closed.current.pop()
      place(t)
    })
  }
  function closeTab(i) {
    move(async () => {
      const list = tabs.slice()
      const [removed] = list.splice(i, 1)
      if (!list.length) list.push({ mode: 'new' })
      const next = Math.min(list.length - 1, index - (i < index ? 1 : 0))
      if (i === index) await loadPane(list[next])
      closed.current = [...closed.current.slice(-9), removed]
      setTabs(list)
      setIndex(next)
    })
  }
  function go(next, topic = '') {
    move(async () => {
      const t = { mode: next }
      await loadPane(t)
      if (next === 'wiki') {
        setWikiTitle(topic)
        setUpdated(false)
      }
      place(t)
    })
  }
  function explore() {
    const selected = window.getSelection()
    const within = document.querySelector('.paperScroll article')
    if (
      selected?.anchorNode &&
      within?.contains(selected.anchorNode) &&
      within.contains(selected.focusNode) &&
      selected.toString().trim()
    ) {
      setFocusText(selected.toString().trim().slice(0, 500))
      selected.removeAllRanges()
      setRevision((r) => r + 1)
    }
    go('insights')
  }
  function read(name, page = 1, quote = null) {
    move(async () => {
      readingSafe()
      const info = await api.list()
      await openReading(info, name)
      setPage(page)
      if (quote) setJump({ quote })
    })
  }
  function library() {
    if (source) visit(source.noteId)
    else addSource()
  }
  function visit(id) {
    openNote(id, false, true)
  }
  async function createEntry(title, parent, folder) {
    if (moving.current) throw Error('Wait for the current save to finish.')
    if (!(await flush())) throw Error('Resolve your unsaved note before creating a file.')
    const id = await api.createNote(vault.folder, title, parent, folder)
    setVault(await api.list())
    if (folder) {
      setSelected(id)
      return
    }
    setSelected('')
    place({ mode: 'note', id })
    bindNote(vault, id, '')
    requestAnimationFrame(() => writer.current?.focus())
  }
  function refresh() {
    move(async () => {
      setVault(await api.list())
      await loadPane(current)
      setRevision((r) => r + 1)
    })
  }

  const mod = api.mac ? '⌘' : 'Ctrl+'
  const commands = [
    { title: 'Quick switcher: Find or create a note', key: 'o', run: () => open('switch') },
    { title: 'Create new note', key: 'n', run: () => open('note') },
    { title: 'Create new folder', run: () => open('folder') },
    { title: 'Search all notes', key: 'shift+f', run: () => go('search') },
    { title: 'Show source library', run: () => setSidebar(true) },
    { title: 'Explore connections', run: explore },
    { title: 'Command palette', key: 'p', run: () => open('command') },
    { title: 'Add source', run: addSource },
    { title: 'Open graph view', key: 'g', run: () => go('graph') },
    { title: 'Open wiki', run: () => go('wiki') },
    { title: 'Open positions', run: () => go('all') },
    { title: 'New tab', key: 't', run: () => addTab() },
    { title: 'Close current tab', key: 'w', run: () => closeTab(index) },
    { title: 'Reopen closed tab', key: 'shift+t', run: () => addTab(true) },
    { title: 'Next tab', key: 'shift+]', run: () => changeTab((index + 1) % tabs.length) },
    {
      title: 'Previous tab',
      key: 'shift+[',
      run: () => changeTab((index - 1 + tabs.length) % tabs.length),
    },
    { title: 'Toggle left sidebar', run: () => setSidebar(!showSidebar) },
    { title: 'Refresh vault', run: refresh },
    { title: 'Agent connection', run: () => setSettings(true) },
    ...(noteId && mode === 'note'
      ? [
          {
            title: 'Toggle reading and editing view',
            key: 'e',
            run: () => editorActions.current?.toggle(),
          },
          { title: 'Find in current note', key: 'f', run: () => editorActions.current?.find() },
        ]
      : []),
    ...(noteId ? [{ title: 'Save current file', key: 's', run: flush }] : []),
    ...(noteId && vault?.obsidian ? [{ title: 'Open note in Obsidian', run: native }] : []),
    ...(source
      ? [
          { title: 'Update wiki from this reading', run: build },
          { title: 'Practice this reading', run: () => study(false) },
        ]
      : []),
    ...(trail.length && mode === 'note'
      ? [{ title: 'Navigate back', key: '[', run: () => openNote(trail.at(-1), true) }]
      : []),
    ...(forward.length && mode === 'note'
      ? [{ title: 'Navigate forward', key: ']', run: () => openNote(forward.at(-1), 'next') }]
      : []),
  ].map((c) => ({
    ...c,
    hot: c.key ? mod + c.key.replace('shift+', api.mac ? '⇧' : 'Shift+').toUpperCase() : '',
  }))
  keyHandler.current = (e) => {
    if (
      !vault ||
      paired ||
      e.defaultPrevented ||
      e.isComposing ||
      !(e.ctrlKey || e.metaKey) ||
      e.altKey
    )
      return
    const key =
      e.code === 'BracketLeft' ? '[' : e.code === 'BracketRight' ? ']' : e.key.toLowerCase()
    const chord = (e.shiftKey ? 'shift+' : '') + key
    let run = chord === 'p' ? () => open('command') : commands.find((c) => c.key === chord)?.run
    if (key === 'tab')
      run = () => changeTab((index + (e.shiftKey ? -1 : 1) + tabs.length) % tabs.length)
    if (/^[1-9]$/.test(chord))
      run = () => changeTab(key === '9' ? tabs.length - 1 : Number(key) - 1)
    if (run) {
      e.preventDefault()
      if (!document.querySelector('dialog[open]') && !moving.current) run()
    }
  }

  function report(e) {
    setError(e.message || String(e))
  }
  async function openReading(info, name) {
    const switched = info.folder !== activeRoot.current
    const data = name ? await api.open(name) : null
    if (switched) {
      activeRoot.current = info.folder
      closed.current = []
      lastNote.current = null
      setIndex(0)
      setRecents([])
      setSelected('')
      setGraphSettings(defaults)
      setKind('Notes')
      setWikiTitle('')
      setQuery('')
    }
    setVault(info)
    setSource(data)
    setPage(1)
    setFocusText('')
    setJump(null)
    setError('')
    const item = data ? { mode: 'note', id: data.noteId } : { mode: 'new' }
    if (switched) setTabs([item])
    else {
      // An untouched reading note is a placeholder, not a file on disk.
      const previous = source?.noteId
      const transient =
        previous && previous !== item.id && !info.graph.nodes.some((n) => n.id === previous)
      const keep = (t) => !transient || t.id !== previous
      const list = tabs.filter(keep)
      if (transient) closed.current = closed.current.filter(keep)
      if (!list.length) {
        setTabs([item])
        setIndex(0)
      } else place(item, false, list, list.indexOf(current))
    }
    bindNote(info, data?.noteId || null, data?.note ?? null)
  }
  function bindNote(info, id, body) {
    const text = body ?? ''
    session.current = id ? { root: info.folder, name: id, text, previous: body } : null
    setNoteId(id)
    if (id) {
      lastNote.current = id
      setRecents((old) => [id, ...old.filter((p) => p !== id)].slice(0, 40))
    }
    setNote(text)
    setStatus(body == null ? 'New note' : 'Saved')
  }
  function openNote(id, back = false, other = false) {
    move(async () => {
      const t = { mode: 'note', id }
      await loadPane(t)
      const replace = mode === 'note' && !other && !tabs.some((tab) => tab.id === id)
      if (replace) {
        if (back === true) {
          t.trail = trail.slice(0, -1)
          t.forward = [...forward, noteId]
        } else if (back === 'next') {
          t.forward = forward.slice(0, -1)
          t.trail = [...trail, noteId]
        } else if (noteId !== id) t.trail = [...trail.slice(-20), noteId]
      }
      place(t, replace)
    })
  }

  function createNote(title) {
    open('note', title)
  }
  function native() {
    move(async () => {
      if (session.current.previous === null) {
        if (!window.confirm('Create this empty note in your vault and open it in Obsidian?')) return
        await api.writeNote(vault.folder, noteId, '', null)
        session.current.previous = ''
      }
      if (await api.native(vault.folder, noteId, !!source)) setPaired(true)
    })
  }
  async function refreshGraph(root) {
    const graph = await api.graph(root)
    setVault((v) => (v?.folder === root ? { ...v, graph } : v))
  }
  async function flush() {
    clearTimeout(timer.current)
    const active = session.current
    if (!active) return true
    if (active.saving) {
      const ok = await active.saving
      return ok && flush()
    }
    if (active.text === (active.previous ?? '')) {
      if (active.failed) {
        active.failed = false
        setError('')
      }
      setStatus(active.previous === null ? 'New note' : 'Saved')
      return true
    }
    const written = active.text
    setStatus('Saving…')
    active.saving = api
      .writeNote(active.root, active.name, written, active.previous)
      .then(() => {
        active.previous = written
        refreshGraph(active.root).catch(report)
        active.failed = false
        setStatus(active.text === written ? 'Saved' : 'Editing…')
        return true
      })
      .catch((e) => {
        active.failed = true
        setStatus('Unsaved')
        report(e)
        return false
      })
      .finally(() => {
        active.saving = null
      })
    return active.saving
  }

  function changeNote(text) {
    session.current.text = text
    setNote(text)
    setStatus('Editing…')
    clearTimeout(timer.current)
    timer.current = setTimeout(flush, 450)
  }

  async function refreshOnFocus() {
    const active = session.current
    if (moving.current || !activeRoot.current) return
    const info = await api.list()
    if (info.folder !== activeRoot.current) return
    setVault((old) => {
      if (old?.folder !== info.folder) return old
      if (JSON.stringify(old.graph) === JSON.stringify(info.graph)) info.graph = old.graph
      return info
    })
    if (!active || active.failed || active.saving) return
    const baseline = active.previous
    const value = await api.readNote(active.root, active.name)
    if (
      active !== session.current ||
      active.previous !== baseline ||
      active.saving ||
      active.failed ||
      active.text !== (active.previous ?? '')
    )
      return
    if (value === null && active.previous !== null) {
      setStatus('Moved')
      setError('This note moved or was deleted outside the app. Reopen it from the vault.')
      return
    }
    if (value !== active.previous) {
      active.previous = value
      active.text = value ?? ''
      setNote(active.text)
      setStatus('Reloaded')
    }
  }

  useEffect(() => {
    api
      .list()
      .then((info) =>
        openReading(
          info,
          info.demo && info.sources.includes(info.sample) ? info.sample : info.sources[0],
        ),
      )
      .catch(report)
    const focus = () => refreshOnFocus().catch(report)
    const unsubscribe = api.onVaultChange((root) => {
      if (root === activeRoot.current) focus()
    })
    const click = (e) => {
      if (!connection.current?.contains(e.target)) setMenu(false)
    }
    const save = (e) => keyHandler.current(e)
    window.addEventListener('focus', focus)
    window.addEventListener('pointerdown', click)
    window.addEventListener('keydown', save)
    return () => {
      unsubscribe()
      window.removeEventListener('focus', focus)
      window.removeEventListener('pointerdown', click)
      window.removeEventListener('keydown', save)
    }
  }, [])

  window.finishSession = async () => {
    if (moving.current) return false
    if (transcript.current && !window.confirm('Close and discard the unsaved source text?'))
      return false
    if (dirtyReview.current && !window.confirm('Close and discard your unsaved response?'))
      return false
    if (practice && !window.confirm('Close Reconsider and discard any unsaved practice responses?'))
      return false
    if (
      dialog.current?.open &&
      Object.values(draft).some(Boolean) &&
      !window.confirm('Discard your unsaved position?')
    )
      return false
    return (
      (await flush()) ||
      window.confirm('Your note has unsaved edits. Close and discard those edits?')
    )
  }

  async function move(action) {
    if (moving.current) return
    moving.current = true
    setBusy(true)
    setMenu(false)
    try {
      if (!(await flush())) return
      await action()
    } catch (e) {
      report(e)
    } finally {
      setBusy(false)
      moving.current = false
    }
  }

  function connect(method) {
    move(async () => {
      readingSafe()
      const info = await api[method]()
      if (!info) return
      setShared(null)
      setUpdated(false)
      setWiki({ pages: [], history: [] })
      await openReading(
        info,
        info.demo && info.sources.includes(info.sample) ? info.sample : info.sources[0],
      )
    })
  }
  function addSource() {
    if (transcript.current) return setError('Save or cancel your pasted source text first.')
    if (!moving.current) setAdding(true)
  }
  async function importItem(method, item) {
    if (!(await flush())) throw Error('Resolve your unsaved note before switching sources.')
    const result = await api[method](item)
    if (!result) return
    setQuery('')
    await openReading(result.info, result.name)
    setAdding(false)
  }
  async function reload() {
    if (!(await api.discard())) return
    clearTimeout(timer.current)
    bindNote(vault, noteId, await api.readNote(vault.folder, noteId))
    setError('')
  }
  function reference() {
    if (moving.current) return
    const input = writer.current
    const current = noteId.split('/').slice(0, -1)
    const dest = ['Reconsider', 'Sources']
    while (current.length && current[0] === dest[0]) {
      current.shift()
      dest.shift()
    }
    const relative = '../'.repeat(current.length) + (dest.length ? dest.join('/') + '/' : '')
    const pageLink = source.pdf ? '#page=' + page : ''
    const ref = source.web
      ? '[Original](<' + source.web.url + '>)'
      : '[Source' +
        (source.pdf ? ', p. ' + page : '') +
        '](' +
        relative +
        encodeURIComponent(source.name).replaceAll('(', '%28').replaceAll(')', '%29') +
        pageLink +
        ')'
    const prefix = input.selectionEnd && !/\s/.test(input.value[input.selectionEnd - 1]) ? ' ' : ''
    input.setRangeText(prefix + ref, input.selectionEnd, input.selectionEnd, 'end')
    changeNote(input.value)
    input.focus()
  }
  async function startPosition() {
    if (moving.current) return
    if (!(await flush())) return
    const input = writer.current
    const claim = input ? note.slice(input.selectionStart, input.selectionEnd) : ''
    setPositionError('')
    setDraft({ ...blank, claim })
    dialog.current.showModal()
  }
  async function savePosition(e) {
    e.preventDefault()
    if (moving.current) return
    moving.current = true
    setBusy(true)
    try {
      await api.position(vault.folder, source.name, draft)
      setDraft(blank)
      dialog.current.close()
      place({ mode: 'all' })
      bindNote(vault, null, null)
      setVault(await api.list())
    } catch (e) {
      if (dialog.current.open) setPositionError(e.message)
      else report(e)
    } finally {
      setBusy(false)
      moving.current = false
    }
  }
  function resize(e) {
    if (!drag.current) return
    const bounds = layout.current.getBoundingClientRect()
    const share = ((e.clientX - bounds.left) / bounds.width) * 100
    layout.current.style.setProperty('--left', Math.max(33, Math.min(67, share)) + '%')
  }

  const positions =
    vault?.positions.filter(
      (p) => mode === 'all' || p.body.split(/\r?\n/)[4] === 'Reading: ' + source?.name,
    ) || []
  const folderName = vault?.demo ? 'Sample vault' : nameOf(vault?.folder || '')
  const files = vault?.sources.filter((n) => n.toLowerCase().includes(query.toLowerCase())) || []
  const cards = (
    <div className="positionList">
      {positions.map((item) => {
        const lines = item.body
          .split(/\r?\n/)
          .filter((line) => !line.startsWith('[Open source](../Sources/'))
        const linked = lines[4]?.slice(9)
        return (
          <section key={item.file} className="positionCard">
            <div className="row">
              <Bookmark />
              <span>{lines[2]?.slice(0, 10)}</span>
            </div>
            {lines
              .slice(6)
              .filter(Boolean)
              .map((line, i) =>
                line.startsWith('## ') ? <h4 key={i}>{line.slice(3)}</h4> : <p key={i}>{line}</p>,
              )}
            {vault.reviews
              .filter((r) => r.position === item.file)
              .map((r) => (
                <details key={r.file} className="reviewRecord">
                  <summary>
                    {r.label} · {r.date.slice(0, 10)}
                  </summary>
                  <p>{r.text}</p>
                </details>
              ))}
            {mode === 'all' && vault.sources.includes(linked) && (
              <button onClick={() => read(linked)}>
                <BookOpen />
                {title(linked)}
                <ArrowRight />
              </button>
            )}
          </section>
        )
      })}
      {!positions.length && (
        <div className="empty">
          <Bookmark />
          <h2>What do you think?</h2>
          <p>
            Save an idea from a reading, the reasoning behind it and what might change your mind.
          </p>
        </div>
      )}
    </div>
  )

  return (
    <div
      className={
        'shell ' +
        (api.mac ? 'mac ' : '') +
        (paired ? 'collapsed paired' : showSidebar ? '' : 'collapsed')
      }
    >
      <div className="titlebar">
        {paired ? (
          <button
            onClick={() =>
              api
                .unpair()
                .then(() => {
                  setPaired(false)
                  refreshOnFocus().catch(report)
                })
                .catch(report)
            }
          >
            <ArrowLeft />
            Return to notes
          </button>
        ) : (
          <button title="Toggle library" onClick={() => setSidebar(!showSidebar)}>
            <PanelLeft />
          </button>
        )}
        <span>{source ? title(source.name) : 'Reading room'}</span>
        <button title="Refresh vault" onClick={refresh}>
          <RefreshCw />
        </button>
      </div>
      <aside hidden={paired || !showSidebar}>
        <div className="brand">
          <span className="brandMark">
            <i />
            <i />
            <i />
          </span>
          Reconsider
        </div>
        <button className="primary add" onClick={addSource}>
          <Plus />
          Add source
        </button>

        <button
          className={'nav ' + (mode === 'note' || mode === 'new' ? 'active' : '')}
          onClick={library}
        >
          <Library />
          Library<span>{vault?.sources.length}</span>
        </button>
        <button
          className={'nav graphNav ' + (mode === 'graph' ? 'active' : '')}
          onClick={() => go('graph')}
        >
          <Share2 />
          Graph<span>{vault?.graph.nodes.length}</span>
        </button>
        <button
          className={'nav wikiNav ' + (mode === 'wiki' ? 'active' : '')}
          onClick={() => go('wiki')}
        >
          <Network />
          Wiki<span>{shared ? 'Sharing…' : updated ? 'Updated' : null}</span>
        </button>
        <button className={'nav ' + (mode === 'all' ? 'active' : '')} onClick={() => go('all')}>
          <Bookmark />
          Positions<span>{vault?.positions.length}</span>
        </button>
        <div className="search">
          <Search />
          <input
            type="search"
            placeholder="Find a source"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && files.length) read(files[0])
            }}
          />
        </div>
        <div className="files">
          {files.map((name) => (
            <button
              key={name}
              title={name}
              className={source?.name === name ? 'chosen' : ''}
              onClick={() => read(name)}
            >
              <FileText />
              <span>{title(name)}</span>
            </button>
          ))}
          {query && !files.length && <small>No matching sources</small>}
        </div>
        <button className="nav agentNav" onClick={() => setSettings(true)}>
          <Plug />
          Agent connection
        </button>
        <div ref={connection} className="vault">
          {menu && (
            <div className="menu">
              <button onClick={() => connect('connect')}>
                <FolderSync />
                Choose vault folder
              </button>
              <button
                onClick={() => {
                  setMenu(false)
                  api
                    .folder()
                    .then((msg) => msg && setError(msg))
                    .catch(report)
                }}
              >
                <FolderOpen />
                Show notes folder
              </button>
              {!vault?.demo && (
                <button onClick={() => connect('demo')}>
                  <Library />
                  Open sample vault
                </button>
              )}
            </div>
          )}
          <button
            className="nav"
            title={vault?.folder}
            aria-expanded={menu}
            onClick={() => setMenu(!menu)}
          >
            <FolderOpen />
            <span>{folderName || 'Vault'}</span>
            <ChevronDown />
          </button>
        </div>
      </aside>
      <main>
        {error && (
          <div role="alert" className="error">
            {error}
            {session.current?.failed ? (
              <>
                <button onClick={() => reload().catch(report)}>Reload disk version</button>
                <button
                  onClick={async () => {
                    if (await flush()) setError('')
                  }}
                >
                  Retry
                </button>
              </>
            ) : (
              <button onClick={() => setError('')}>
                <X />
              </button>
            )}
          </div>
        )}
        {vault && (
          <div ref={layout} className="layout">
            <section className="left" aria-label="Source">
              {source ? (
                <>
                  <div className="toolbar readingTools">
                    <div className="row">
                      <BookOpen />
                      <span>
                        {source.web
                          ? source.web.kind
                          : source.pdf
                            ? 'PDF'
                            : source.name.toLowerCase().endsWith('.md')
                              ? 'Markdown'
                              : 'Text'}
                      </span>
                    </div>
                    <button
                      className="findConnections"
                      title="Find related readings and notes. Select article text to narrow the search."
                      aria-label="Connections"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={explore}
                    >
                      <Waypoints />
                      <span>Connections</span>
                      {matches > 0 && <b>{matches}</b>}
                    </button>
                    <button className="wikiAction" onClick={build}>
                      <Network />
                      {shared ? 'Sharing…' : 'Update wiki'}
                    </button>
                  </div>
                  {paired && (
                    <small className="pairedHint">
                      Move the Obsidian note window to the right. Saved edits reload here.
                    </small>
                  )}
                  <Reader
                    key={vault.folder + '|' + source.name}
                    transcript={transcript}
                    jump={jump}
                    source={source}
                    update={(data) =>
                      setSource((old) => (old?.name === source.name ? { ...old, ...data } : old))
                    }
                    sample={vault.demo && source.name === vault.sample}
                    page={page}
                    setPage={setPage}
                  />
                </>
              ) : (
                <div className="empty bringIn">
                  <BookOpen />
                  <h2>Bring in a reading</h2>
                  <p>Read a paper, open an article or watch a video. Keep your notes beside it.</p>
                  <button className="primary" onClick={addSource}>
                    <Plus />
                    Add source
                  </button>
                  <button className="findConnections" onClick={explore}>
                    <Waypoints />
                    Explore your knowledge
                  </button>
                </div>
              )}
            </section>
            <div
              className="grip"
              title="Drag to resize"
              onDoubleClick={() => layout.current.style.removeProperty('--left')}
              onPointerDown={(e) => {
                drag.current = true
                e.currentTarget.setPointerCapture(e.pointerId)
              }}
              onPointerMove={resize}
              onLostPointerCapture={() => {
                drag.current = false
              }}
            />

            <section className="right" aria-label="Notes and tools">
              <div className="toolbar tabs">
                <button
                  title={source ? 'Return to reading note' : 'Open a vault note'}
                  className={mode === 'note' ? 'selected' : ''}
                  onClick={() => (source ? library() : open('switch'))}
                >
                  <PenLine />
                  Vault notes
                </button>
                {source && (
                  <button className="practiceButton" onClick={() => study(false)}>
                    <GraduationCap />
                    Practice
                  </button>
                )}
                <button
                  title="Positions"
                  className={mode === 'all' ? 'selected' : ''}
                  onClick={() => go('all')}
                >
                  <Bookmark />
                  <span>Positions</span>
                </button>
                <button
                  className="switchNote"
                  title={mod + 'O · Open note'}
                  aria-label="Open note"
                  onClick={() => open('switch')}
                >
                  <Search />
                </button>
              </div>
              <div className="paneTabs">
                <Tabs
                  tabs={tabs}
                  index={index}
                  change={changeTab}
                  reorder={reorder}
                  add={() => addTab()}
                  close={closeTab}
                  previous={trail.length ? () => openNote(trail.at(-1), true) : undefined}
                  next={forward.length ? () => openNote(forward.at(-1), 'next') : undefined}
                />
              </div>
              {mode === 'note' && (
                <NoteEditor
                  key={vault.folder + '|' + noteId}
                  data={vault.graph}
                  id={noteId}
                  readingId={source?.noteId}
                  notesSource={source?.name}
                  open={openNote}
                  create={createNote}
                  text={note}
                  change={changeNote}
                  writer={writer}
                  actions={editorActions}
                  busy={busy}
                  status={status}
                  cite={{ action: reference, label: source?.pdf ? 'Cite p. ' + page : 'Cite' }}
                  position={startPosition}
                  initialPreview={!!noteId && noteId !== source?.noteId && !!note}
                  native={vault.obsidian ? native : null}
                  pick={() => open('switch')}
                />
              )}
              {mode === 'new' && (
                <div className="empty newTab">
                  <h2>Your notes</h2>
                  {commands
                    .filter((c) => ['o', 'n', 'g', 'shift+f', 'p'].includes(c.key))
                    .map((c) => (
                      <button key={c.title} onClick={c.run}>
                        {c.title.replace('Quick switcher: ', '')}
                        <small>{c.hot}</small>
                      </button>
                    ))}
                  {source && (
                    <button onClick={library}>
                      Return to reading note <ArrowRight />
                    </button>
                  )}
                </div>
              )}
              {mode === 'search' && (
                <div className="noteSearch">
                  <SearchPane vault={vault} visit={visit} report={report} />
                </div>
              )}
              {mode === 'graph' && (
                <Graph
                  data={vault.graph}
                  pages={wiki.pages}
                  note={lastNote.current}
                  select={visit}
                  create={createNote}
                  settings={graphSettings}
                  setSettings={setGraphSettings}
                  kind={kind}
                  setKind={setKind}
                  openWiki={(id) => go('wiki', id)}
                />
              )}
              {mode === 'wiki' && (
                <WikiView
                  ask={() => study(true)}
                  initialTitle={wikiTitle}
                  onTab={setWikiTitle}
                  data={wiki}
                  refresh={showWiki}
                  source={source}
                  build={build}
                  shared={shared}
                  report={report}
                  open={(entry) => read(entry.name, entry.page, entry.quote)}
                />
              )}
              {mode === 'all' && (
                <div className="panel positionsPane">
                  <div className="row">
                    <h2>Positions</h2>
                    {source && (
                      <button className="soft" onClick={startPosition}>
                        <Plus />
                        New position
                      </button>
                    )}
                  </div>
                  {cards}
                </div>
              )}
              {tabs.some((t) => t.mode === 'insights') && (
                <div hidden={mode !== 'insights'} className="insightsHost">
                  <Insights
                    key={vault.folder + '|' + (source?.name || '') + '|' + revision}
                    vault={vault}
                    source={source}
                    active={mode === 'insights'}
                    focusText={focusText}
                    openNote={visit}
                    read={read}
                    openWiki={(id) => go('wiki', id)}
                    review={() => setConnections(true)}
                    shared={shared}
                    onCount={setMatches}
                    dirty={dirtyReview}
                  />
                </div>
              )}
            </section>
          </div>
        )}
      </main>
      {palette && (
        <Palette
          key={palette.kind}
          {...palette}
          folder={selected}
          vault={vault}
          commands={commands}
          recents={recents}
          visit={visit}
          create={createEntry}
          open={open}
          close={() => setPalette(null)}
        />
      )}
      {connections && (
        <Connections
          root={vault.folder}
          source={source}
          dirty={dirtyReview}
          close={() => setConnections(false)}
          topic={(title) => {
            setConnections(false)
            go('wiki', title)
          }}
          visit={(entry) => {
            setConnections(false)
            read(entry.name, entry.page, entry.quote)
          }}
          saved={() => api.list().then(setVault).catch(report)}
        />
      )}
      {settings && <AgentDialog close={() => setSettings(false)} />}
      {practice && (
        <Practice
          root={vault.folder}
          source={source}
          ask={practice.ask}
          close={() => setPractice(null)}
          visit={(item) => {
            setPractice(null)
            read(item.name, item.page, item.quote)
          }}
        />
      )}
      {building && (
        <WikiDialog
          vault={vault}
          source={source}
          close={() => setBuilding(false)}
          refresh={showWiki}
          shared={shared}
          setShared={setShared}
        />
      )}
      {adding && <AddSource close={() => setAdding(false)} open={importItem} />}
      <dialog ref={dialog}>
        <form onSubmit={savePosition}>
          <div className="row">
            <Bookmark />
            <strong>New position</strong>
            <button type="button" aria-label="Cancel" onClick={() => dialog.current.close()}>
              <X />
            </button>
          </div>
          <p>{source && title(source.name)}</p>
          {positionError && <p className="error">{positionError}</p>}
          {Object.entries({
            claim: 'What do you think?',
            reason: 'Why do you think so?',
            test: 'What would change your mind?',
          }).map(([key, label]) => (
            <label key={key}>
              {label}
              <textarea
                required={key === 'claim'}
                rows="3"
                value={draft[key]}
                onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
              />
            </label>
          ))}
          <div className="row">
            <small>Saved in Reconsider/Positions</small>
            <button className="primary" disabled={!draft.claim.trim() || busy}>
              <Check />
              Save position
            </button>
          </div>
        </form>
      </dialog>
    </div>
  )
}

createRoot(document.getElementById('root')).render(<App />)
