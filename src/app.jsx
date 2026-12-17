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
import { Ribbon, Sections, Explorer, Palette, Tabs } from './Navigation.jsx'
import { defaults } from './network.mjs'
import Connections from './Connections.jsx'
import './style.css'
import './workspace.css'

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
    setMode('wiki')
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
  const [panel, setPanel] = useState('notes')
  const [mode, setMode] = useState('read')
  const [menu, setMenu] = useState(false)
  const [busy, setBusy] = useState(false)
  const [noteId, setNoteId] = useState(null)
  const [trail, setTrail] = useState([])
  const [wikiTitle, setWikiTitle] = useState('')
  const [note, setNote] = useState('')
  const [draft, setDraft] = useState(blank)
  const writer = useRef(null)
  const editorActions = useRef(null)
  const shell = useRef(null)
  const dialog = useRef(null)
  const connection = useRef(null)
  const session = useRef(null)
  const timer = useRef()
  const moving = useRef(false)
  const drag = useRef(null)
  const layout = useRef(null)

  const [side, setSide] = useState('files')
  const [selected, setSelected] = useState('')
  const [palette, setPalette] = useState(null)
  const [expanded, setExpanded] = useState(true)
  const [graphSettings, setGraphSettings] = useState(defaults)
  const [kind, setKind] = useState('Notes')
  const [forward, setForward] = useState([])
  const [tabs, setTabs] = useState([{}])
  const [index, setIndex] = useState(0)
  const [recents, setRecents] = useState([])
  const [connections, setConnections] = useState(false)
  const [matches, setMatches] = useState(0)
  const transcript = useRef('')
  // A quiet hint for text readings. Leave PDF extraction until the reader asks.
  useEffect(() => {
    setMatches(0)
    if (
      !source ||
      mode !== 'read' ||
      source.pdf ||
      !vault ||
      (!vault.positions.length && vault.sources.length < 2)
    )
      return
    let live = true
    const handle = setTimeout(
      () =>
        api
          .connections(vault.folder, source.name, null)
          .then((result) => {
            if (live) setMatches(result.topics.length + result.positions.length)
          })
          .catch(() => {
            /* The full dialog explains unsupported or missing text. */
          }),
      350,
    )
    return () => {
      live = false
      clearTimeout(handle)
    }
  }, [source, mode, updated, vault?.folder, vault?.positions.length, wiki.history.length])

  const dirtyReview = useRef(false)
  const closed = useRef([])
  const activeRoot = useRef()
  const keyHandler = useRef()
  const tab = {
    mode,
    id: noteId,
    name: source?.name,
    reading: source?.noteId,
    page,
    trail,
    forward,
    expanded,
    wikiTitle,
    kind,
    panel,
  }
  const currentTabs = tabs.map((item, i) => (i === index ? tab : item))
  function snapshot() {
    const scroll = document.querySelector('.paperScroll')?.scrollTop || 0
    return currentTabs.map((item, i) => (i === index ? { ...item, scroll } : item))
  }
  function newSlot() {
    setTabs([...snapshot(), {}])
    setIndex(tabs.length)
  }
  function show(view) {
    setSidebar(true)
    setSide(view)
    if (view === 'search')
      requestAnimationFrame(() => document.querySelector('.explorer .search input')?.focus())
  }
  function open(kind, seed = '') {
    setPalette({ kind, seed })
  }
  function visit(id, other = false, fromGraph = false) {
    openNote(id, false, other, fromGraph)
  }
  function read(name, other = false, page = 1) {
    move(async () => {
      if (other) newSlot()
      await openReading(vault, name)
      setPage(page)
    })
  }
  async function restore(t) {
    const data = t.name ? await api.open(t.name) : null
    const body = t.id ? await api.readNote(vault.folder, t.id) : null
    if (t.id && t.id !== data?.noteId && body === null)
      throw Error('This note moved. Close its tab or reopen it from Files.')
    if (t.mode === 'wiki' || t.mode === 'graph') setWiki(await api.wiki())
    setSource(data)
    bindNote(vault, t.id || null, body)
    setPage(t.page || 1)
    setTrail(t.trail || [])
    setForward(t.forward || [])
    setExpanded(t.expanded ?? true)
    setWikiTitle(t.wikiTitle || '')
    setKind(t.kind || 'Notes')
    setMode(t.mode || 'new')
    setPanel(t.panel || 'notes')
    if (t.scroll)
      requestAnimationFrame(() => {
        const pane = document.querySelector('.paperScroll')
        if (pane) pane.scrollTop = t.scroll
      })
  }
  function reorder(from, to) {
    if (from === to || moving.current) return
    const list = snapshot()
    const selected = list[index]
    const [item] = list.splice(from, 1)
    list.splice(to, 0, item)
    setIndex(list.indexOf(selected))
    setTabs(list)
  }
  function changeTab(i) {
    if (i === index || !tabs[i]) return
    move(async () => {
      const list = snapshot()
      await restore(list[i])
      setTabs(list)
      setIndex(i)
    })
  }
  function addTab(undo = false) {
    move(async () => {
      const t = undo ? closed.current.at(-1) : {}
      if (!t) return
      const list = snapshot()
      await restore(t)
      if (undo) closed.current.pop()
      setTabs([...list, t])
      setIndex(list.length)
    })
  }
  function closeTab(i) {
    move(async () => {
      const list = snapshot()
      const [removed] = list.splice(i, 1)
      if (!list.length) list.push({})
      const next = Math.min(list.length - 1, index - (i < index ? 1 : 0))
      if (i === index) await restore(list[next])
      closed.current = [...closed.current.slice(-9), removed]
      setTabs(list)
      setIndex(next)
    })
  }
  function go(next, topic = '') {
    const existing = currentTabs.findIndex((t) => t.mode === next)
    if (existing >= 0 && !topic && existing !== index) return changeTab(existing)
    move(async () => {
      const info = await api.list()
      const data = next === 'all' ? null : await api.wiki()
      if (mode !== next && mode !== 'new') newSlot()
      setVault(info)
      if (next === 'wiki') return showWiki(data, topic)
      if (data) setWiki(data)
      setExpanded(true)
      setKind('Notes')
      setPanel('notes')
      setMode(next)
    })
  }
  async function createEntry(title, parent, folder) {
    if (moving.current) throw Error('Wait for the current save to finish.')
    if (transcript.current) throw Error('Save or cancel your pasted source text first.')
    if (!(await flush())) throw Error('Resolve your unsaved note before creating a file.')
    const id = await api.createNote(vault.folder, title, parent, folder)
    setVault(await api.list())
    show('files')
    if (folder) {
      setSelected(id)
      return
    }
    setSelected('')
    if (noteId) setTrail([...trail.slice(-20), noteId])
    setForward([])
    if (mode !== 'read' || !source) {
      setMode('note')
      setSource(null)
      setTrail([])
    }
    bindNote(vault, id, '')
    requestAnimationFrame(() => writer.current?.focus())
  }
  function refresh() {
    move(async () => {
      const info = await api.list()
      setVault(info)
      await restore(tab)
    })
  }
  const mod = api.mac ? '⌘' : 'Ctrl+'
  const commands = [
    { title: 'Quick switcher: Find or create a note', key: 'o', run: () => open('switch') },
    { title: 'Create new note', key: 'n', run: () => open('note') },
    { title: 'Create new folder', run: () => open('folder') },
    { title: 'Search all notes', key: 'shift+f', run: () => show('search') },
    { title: 'Show file explorer', run: () => show('files') },
    { title: 'Show source library', run: () => show('sources') },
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
    ...(noteId &&
    panel === 'notes' &&
    (mode === 'note' || mode === 'read' || (mode === 'graph' && !expanded))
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
    ...(source && mode === 'read'
      ? [
          {
            title: 'Find connections to this reading',
            run: () => move(async () => setConnections(true)),
          },
          { title: 'Update wiki from this reading', run: build },
          { title: 'Practice this reading', run: () => study(false) },
        ]
      : []),
    ...(trail.length && ['graph', 'read', 'note'].includes(mode)
      ? [{ title: 'Navigate back', key: '[', run: () => openNote(trail.at(-1), true) }]
      : []),
    ...(forward.length && ['graph', 'read', 'note'].includes(mode)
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
    if (info.folder !== activeRoot.current) {
      activeRoot.current = info.folder
      setTabs([{}])
      setIndex(0)
      closed.current = []
      setRecents([])
      setSelected('')
      setExpanded(true)
      setGraphSettings(defaults)
      setKind('Notes')
      setSide(name ? 'sources' : 'files')
    }
    setForward([])
    let data = null
    let issue = ''
    if (name) {
      try {
        data = await api.open(name)
      } catch (e) {
        issue = e.message
      }
    }
    setVault(info)
    setSource(data)
    setPage(1)
    setTrail([])
    bindNote(info, data?.noteId, data?.note ?? null)
    setMode(!data && info.graph.nodes.length ? 'graph' : 'read')
    if (!data && info.graph.nodes.length) setWiki(await api.wiki())
    setError(issue)
  }
  function bindNote(info, id, body) {
    const text = body ?? ''
    session.current = id ? { root: info.folder, name: id, text, previous: body } : null
    setNoteId(id)
    if (id) setRecents((old) => [id, ...old.filter((p) => p !== id)].slice(0, 40))
    setPanel('notes')
    setNote(text)
    setStatus(body == null ? 'New note' : 'Saved')
  }
  function openNote(id, back = false, other = false, fromGraph = mode === 'graph') {
    move(async () => {
      const body = await api.readNote(vault.folder, id)
      if (body === null && id !== source?.noteId) throw Error('Note has moved. Refresh the vault.')
      if (other) newSlot()
      if (back === true) {
        setTrail(trail.slice(0, -1))
        setForward([...forward, noteId])
      } else if (back === 'next') {
        setForward(forward.slice(0, -1))
        setTrail([...trail, noteId])
      } else {
        setForward([])
        if (other) setTrail([])
        else if (noteId && noteId !== id) setTrail([...trail.slice(-20), noteId])
      }
      if (fromGraph && !other) {
        setExpanded(false)
        setMode('graph')
      } else if (mode !== 'read' || !source) {
        if (source && !fromGraph && !other && mode !== 'note') setTrail([])
        setSource(null)
        setMode('note')
      }
      bindNote(vault, id, body)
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
      if (await api.native(vault.folder, noteId, mode === 'read' && !!source)) setPaired(true)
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
    if (transcript.current) {
      setError('Save or cancel your pasted source text before switching views.')
      return
    }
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
    show('sources')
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
  function startPosition() {
    if (moving.current) return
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
      setPanel('positions')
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
  const reading = mode === 'read' && source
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
              <button onClick={() => move(() => openReading(vault, linked))}>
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
          {reading && (
            <button className="primary" onClick={startPosition}>
              Record a position
            </button>
          )}
        </div>
      )}
    </div>
  )

  return (
    <div
      ref={shell}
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
            <ArrowLeft /> Return to notes
          </button>
        ) : (
          <>
            <div className="sideHeader">
              {showSidebar && <Sections view={side} show={show} />}
              <button title="Toggle sidebar" onClick={() => setSidebar(!showSidebar)}>
                <PanelLeft />
              </button>
            </div>
            <Tabs
              tabs={currentTabs}
              index={index}
              change={changeTab}
              reorder={reorder}
              add={() => addTab()}
              close={closeTab}
              previous={
                trail.length && ['graph', 'read', 'note'].includes(mode)
                  ? () => openNote(trail.at(-1), true, false, mode === 'graph')
                  : undefined
              }
              next={
                forward.length && ['graph', 'read', 'note'].includes(mode)
                  ? () => openNote(forward.at(-1), 'next', false, mode === 'graph')
                  : undefined
              }
            />
          </>
        )}
        <button title="Refresh vault" onClick={refresh}>
          <RefreshCw />
        </button>
      </div>
      <aside hidden={paired || !showSidebar}>
        <Ribbon
          view={side}
          mode={mode}
          go={go}
          show={show}
          open={open}
          updated={updated || shared}
        />
        <div className="sideBody">
          {vault && (
            <Explorer
              key={vault.folder}
              vault={vault}
              active={noteId}
              view={side}
              visit={visit}
              open={open}
              report={report}
              selected={selected}
              setSelected={setSelected}
              source={source?.name}
              read={read}
              add={addSource}
            />
          )}
          <button className="nav agentNav" onClick={() => setSettings(true)}>
            <Plug />
            Agent connection{shared && <small>Sharing</small>}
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
        </div>
        <div
          className="resizeSidebar"
          role="separator"
          aria-label="Resize sidebar"
          aria-orientation="vertical"
          title="Drag to resize · Double-click to reset"
          onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId))
              shell.current.style.setProperty(
                '--chosenWidth',
                Math.max(213, Math.min(460, e.clientX)) + 'px',
              )
          }}
          onDoubleClick={() => shell.current.style.removeProperty('--chosenWidth')}
        />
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
        {mode === 'wiki' ? (
          <WikiView
            ask={() => study(true)}
            initialTitle={wikiTitle}
            onTab={setWikiTitle}
            data={wiki}
            refresh={showWiki}
            report={report}
            source={source}
            build={build}
            shared={shared}
            open={(entry) =>
              move(async () => {
                const info = await api.list()
                await openReading(info, entry.name)
                setPage(entry.page)
              })
            }
          />
        ) : mode === 'all' ? (
          <div className="all">
            <div className="overview">
              <button onClick={() => setMode('read')}>
                <ArrowLeft />
                Back to reading
              </button>
              <h1>Positions</h1>
              {cards}
            </div>
          </div>
        ) : mode === 'new' ? (
          <div className="empty newTab">
            <div className="brand">
              <span className="brandMark">
                <i />
                <i />
                <i />
              </span>
              Reconsider
            </div>
            <h2>New tab</h2>
            {commands
              .filter((c) => ['o', 'n', 'g', 'shift+f'].includes(c.key))
              .map((c) => (
                <button key={c.title} onClick={c.run}>
                  {c.title.replace('Quick switcher: ', '')}
                  <small>{c.hot}</small>
                </button>
              ))}
            <button onClick={addSource}>
              Add source <Plus />
            </button>
          </div>
        ) : !source && mode !== 'graph' && mode !== 'note' ? (
          <div className="empty">
            <BookOpen />
            <h2>Bring in a reading</h2>
            <p>
              Paste a link or choose a PDF, Markdown or text file. Your source stays in this vault.
            </p>
            <button className="primary" onClick={addSource}>
              Add source
            </button>
          </div>
        ) : (
          <div
            ref={layout}
            className={
              'layout ' +
              (mode === 'graph' && expanded ? 'fullGraph' : mode === 'note' ? 'onlyNote' : '')
            }
          >
            <section className="left">
              {mode === 'graph' ? (
                <Graph
                  data={vault.graph}
                  pages={wiki.pages}
                  note={noteId}
                  select={(id, other) => visit(id, other, true)}
                  create={createNote}
                  settings={graphSettings}
                  setSettings={setGraphSettings}
                  kind={kind}
                  setKind={setKind}
                  expanded={expanded}
                  toggle={() => setExpanded(!expanded)}
                  openWiki={(id) => move(() => showWiki(wiki, id))}
                />
              ) : source ? (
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
                      title="Connections to earlier readings"
                      onClick={() => move(async () => setConnections(true))}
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
                    key={vault.folder + source.name}
                    transcript={transcript}
                    source={source}
                    update={(data) =>
                      setSource((old) => (old?.name === source.name ? { ...old, ...data } : old))
                    }
                    sample={vault.demo && source.name === vault.sample}
                    page={page}
                    setPage={setPage}
                  />
                </>
              ) : null}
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
            <section className="right">
              <div className="toolbar tabs">
                <button
                  className={panel === 'notes' ? 'selected' : ''}
                  onClick={() => setPanel('notes')}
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
                {source && (
                  <button
                    title="Positions"
                    className={panel === 'positions' ? 'selected' : ''}
                    onClick={() => setPanel('positions')}
                  >
                    <Bookmark />
                    <span>Positions</span>
                    {positions.length ? ' (' + positions.length + ')' : ''}
                  </button>
                )}
              </div>
              {panel === 'notes' ? (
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
                  goBack={trail.length ? () => openNote(trail.at(-1), true) : null}
                />
              ) : (
                <div className="panel">
                  {positions.length > 0 && (
                    <button className="soft" onClick={startPosition}>
                      <Plus />
                      New position
                    </button>
                  )}
                  {cards}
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
            read(entry.name, true, entry.page)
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
            move(async () => {
              await openReading(await api.list(), item.name)
              setPage(item.page)
            })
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
