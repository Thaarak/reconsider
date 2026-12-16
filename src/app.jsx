import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  Check,
  ChevronDown,
  CircleCheck,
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
import { WikiView, WikiDialog } from './Wiki.jsx'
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
  const [building, setBuilding] = useState(false)
  const [shared, setShared] = useState(null)
  const [updated, setUpdated] = useState(false)
  function showWiki(data) {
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
    const text = data?.note ?? ''
    session.current = data && { root: info.folder, name, text, previous: data.note }
    setVault(info)
    setSource(data)
    setPage(1)
    setPanel('notes')
    setNote(text)
    setStatus(data?.note == null ? 'New note' : 'Saved')
    setMode('read')
    setError(issue)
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
      setStatus('Saved')
      return true
    }
    const written = active.text
    setStatus('Saving…')
    active.saving = api
      .save(active.root, active.name, written, active.previous)
      .then(() => {
        active.previous = written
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
    const value = await api.check(active.name)
    if (active !== session.current || active.saving || active.text !== (active.previous ?? ''))
      return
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
    await openReading(vault, source.name)
  }
  function reference() {
    if (moving.current) return
    const input = writer.current
    const pageLink = source.pdf ? '#page=' + page : ''
    const ref = source.web
      ? '[Original](<' + source.web.url + '>)'
      : '[Source' +
        (source.pdf ? ', p. ' + page : '') +
        '](../Sources/' +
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
  const count = note.trim() ? note.trim().split(/\s+/).length : 0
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
    <div className={'shell ' + (api.mac ? 'mac ' : '') + (showSidebar ? '' : 'collapsed')}>
      <div className="titlebar">
        <button title="Toggle library" onClick={() => setSidebar(!showSidebar)}>
          <PanelLeft />
        </button>
        <span>
          {mode === 'wiki'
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
      <aside hidden={!showSidebar}>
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
        <button
          className={'nav wikiNav ' + (mode === 'wiki' ? 'active' : '')}
          onClick={() => move(async () => showWiki(await api.wiki()))}
        >
          <Network />
          Wiki<span>{shared ? 'Sharing…' : updated ? 'Updated' : null}</span>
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
        ) : !source ? (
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
                  My notes
                </button>
                <button
                  className={panel === 'positions' ? 'selected' : ''}
                  onClick={() => setPanel('positions')}
                >
                  <Bookmark />
                  Positions{positions.length ? ' (' + positions.length + ')' : ''}
                </button>
              </div>
              {panel === 'notes' ? (
                <div className="editor">
                  <div className="row noteMeta">
                    <span>{vault.demo ? 'Sample vault' : folderName}</span>
                    <span role="status">
                      {status === 'Saved' && <CircleCheck />}
                      {status}
                    </span>
                  </div>
                  <h2>{title(source.name)}</h2>
                  <textarea
                    aria-label="My notes"
                    ref={writer}
                    value={note}
                    readOnly={busy}
                    onChange={(e) => changeNote(e.target.value)}
                    placeholder="Write your understanding here…"
                    spellCheck="true"
                  />
                  <div className="row foot">
                    <span>
                      {count} {count === 1 ? 'word' : 'words'}
                    </span>
                    <button title="Insert a Markdown link at the cursor" onClick={reference}>
                      <Link2 />
                      Cite {source.pdf ? 'p. ' + page : 'source'}
                    </button>
                    <button className="soft" onClick={startPosition}>
                      <Bookmark />
                      Save position
                    </button>
                  </div>
                </div>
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
