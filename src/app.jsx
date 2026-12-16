import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  Check,
  ChevronDown,
  Share2,
  GraduationCap,
  Plug,
  FileText,
  FolderOpen,
  FolderSync,
  Library,
  Network,
  Link2,
  PanelLeft,
  PenLine,
  Plus,
  RefreshCw,
  Search,
  X,
} from 'lucide-react'
import { Graph } from './Graph.jsx'
import { NoteEditor } from './Notes.jsx'
import Practice from './Practice.jsx'
import { AgentDialog, WikiView, WikiDialog } from './Wiki.jsx'
import AddSource from './AddSource.jsx'
import Reader from './Reader.jsx'
import './style.css'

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
  const [query, setQuery] = useState('')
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
  const dialog = useRef(null)
  const connection = useRef(null)
  const session = useRef(null)
  const timer = useRef()
  const moving = useRef(false)
  const drag = useRef(null)
  const layout = useRef(null)

  function report(e) {
    setError(e.message || String(e))
  }

  async function openReading(info, name) {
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
    setPanel('notes')
    setNote(text)
    setStatus(body == null ? 'New note' : 'Saved')
  }
  function openNote(id, back = false) {
    move(async () => {
      const body = await api.readNote(vault.folder, id)
      if (body === null && id !== source?.noteId) throw Error('Note has moved. Refresh the vault.')
      if (back) setTrail(trail.slice(0, -1))
      else if (noteId && noteId !== id) setTrail([...trail.slice(-20), noteId])
      bindNote(vault, id, body)
    })
  }
  function createNote(title) {
    move(async () => {
      const id = await api.createNote(vault.folder, title)
      setVault(await api.list())
      if (noteId) setTrail([...trail.slice(-20), noteId])
      bindNote(vault, id, '')
    })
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
    if (!active || moving.current || active.failed || active.saving) return
    await refreshGraph(active.root)
    const value = await api.readNote(active.root, active.name)
    if (active !== session.current || active.saving || active.text !== (active.previous ?? ''))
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
    const focus = () => {
      if (!session.current && !moving.current) api.list().then(setVault).catch(report)
      else refreshOnFocus().catch(report)
    }
    const click = (e) => {
      if (!connection.current?.contains(e.target)) setMenu(false)
    }
    const save = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        flush()
      }
    }
    window.addEventListener('focus', focus)
    window.addEventListener('pointerdown', click)
    window.addEventListener('keydown', save)
    return () => {
      window.removeEventListener('focus', focus)
      window.removeEventListener('pointerdown', click)
      window.removeEventListener('keydown', save)
    }
  }, [])

  window.finishSession = async () => {
    if (moving.current) return false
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
      const info = await api[method]()
      if (!info) return
      setShared(null)
      setUpdated(false)
      setWiki({ pages: [], history: [] })
      setQuery('')
      await openReading(
        info,
        info.demo && info.sources.includes(info.sample) ? info.sample : info.sources[0],
      )
    })
  }
  function addSource() {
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

  const files =
    vault?.sources.filter((name) => name.toLowerCase().includes(query.toLowerCase())) || []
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
        <span>
          {mode === 'graph'
            ? 'Knowledge graph'
            : mode === 'wiki'
              ? 'Wiki'
              : mode === 'all'
                ? 'Positions'
                : source
                  ? title(source.name)
                  : 'Library'}
        </span>
        <button
          title="Refresh library"
          onClick={() =>
            move(async () => {
              if (mode === 'graph') {
                setVault(await api.list())
                setWiki(await api.wiki())
                return
              }
              if (mode === 'wiki') return showWiki(await api.wiki())
              const updated = await api.list()
              await openReading(
                updated,
                updated.sources.includes(source?.name) ? source.name : updated.sources[0],
              )
            })
          }
        >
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
          className={'nav ' + (mode === 'read' ? 'active' : '')}
          onClick={() => setMode('read')}
        >
          <Library />
          Library<span>{vault?.sources.length}</span>
        </button>
        <button
          className={'nav graphNav ' + (mode === 'graph' ? 'active' : '')}
          onClick={() =>
            move(async () => {
              setVault(await api.list())
              setWiki(await api.wiki())
              setPanel('notes')
              setMode('graph')
            })
          }
        >
          <Share2 />
          Graph<span>{vault?.graph.nodes.length}</span>
        </button>
        <button
          className={'nav wikiNav ' + (mode === 'wiki' ? 'active' : '')}
          onClick={() => move(async () => showWiki(await api.wiki()))}
        >
          <Network />
          Wiki<span>{shared ? 'Sharing…' : updated ? 'Updated' : null}</span>
        </button>
        <button
          className={'nav ' + (mode === 'all' ? 'active' : '')}
          onClick={() =>
            move(async () => {
              setVault(await api.list())
              setMode('all')
            })
          }
        >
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
          />
        </div>
        <div className="files">
          {files.map((name) => (
            <button
              key={name}
              title={name}
              className={mode === 'read' && name === source?.name ? 'chosen' : ''}
              onClick={() => move(() => openReading(vault, name))}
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
        {mode === 'wiki' ? (
          <WikiView
            ask={() => study(true)}
            initialTitle={wikiTitle}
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
        ) : !source && mode !== 'graph' ? (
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
          <div ref={layout} className="layout">
            <section className="left">
              {mode === 'graph' ? (
                <Graph
                  data={vault.graph}
                  pages={wiki.pages}
                  note={noteId}
                  select={openNote}
                  openWiki={(id) => move(() => showWiki(wiki, id))}
                />
              ) : (
                <>
                  <div className="toolbar">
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
                    <button className="wikiAction" onClick={build}>
                      <Network />
                      {shared ? 'Sharing…' : 'Update wiki'}
                    </button>
                  </div>
                  {paired && (
                    <small className="pairedHint">
                      Move the Obsidian note window to the right. Edits sync when you return.
                    </small>
                  )}
                  <Reader
                    key={vault.folder + source.name}
                    source={source}
                    update={(data) =>
                      setSource((old) => (old?.name === source.name ? { ...old, ...data } : old))
                    }
                    sample={vault.demo && source.name === vault.sample}
                    page={page}
                    setPage={setPage}
                  />
                </>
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
