import React, { useState, useRef, useEffect } from 'react'
import {
  Search,
  Plus,
  X,
  BookOpen,
  FileText,
  ArrowLeft,
  ArrowRight,
  Share2,
  Network,
  Bookmark,
  Waypoints,
} from 'lucide-react'
const api = window.workspace
const mod = api.mac ? '⌘' : 'Ctrl+'
const title = (name) => name.replace(/\.[^.]+$/, '')

export function SearchPane({ vault, visit, report }) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  useEffect(() => {
    let alive = true
    const delay = setTimeout(
      () =>
        api
          .searchNotes(vault.folder, query)
          .then((items) => {
            if (alive) setResults(items)
          })
          .catch(report),
      135,
    )
    return () => {
      alive = false
      clearTimeout(delay)
    }
  }, [query, vault.graph])
  return (
    <>
      <div className="search">
        <Search />
        <input
          autoFocus
          type="search"
          placeholder="Search notes…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && results.length) visit(results[0].id, true)
          }}
        />
      </div>
      <div className="searchResults">
        {!query ? (
          <small>
            Search note titles and text. Use "quotes" for a phrase or narrow results with path:,
            file: and tag:.
          </small>
        ) : (
          <small>{results.length} matching notes</small>
        )}
        {results.map((n) => (
          <button key={n.id} title={n.id} onClick={(e) => visit(n.id, true)}>
            <strong>{n.title}</strong>
            <small>{n.id}</small>
            {n.snippet && <span>{n.snippet}</span>}
          </button>
        ))}
      </div>
    </>
  )
}
function score(candidate, query) {
  const label = candidate.toLowerCase()
  if (!query) return 0
  const index = label.indexOf(query)
  if (index >= 0) return index + label.length * 0.01
  let i = -1
  for (const char of query) {
    i = label.indexOf(char, i + 1)
    if (i === -1) return Infinity
  }
  return 100 + i
}
export function Palette({
  kind,
  seed,
  folder,
  vault,
  commands,
  recents,
  visit,
  create,
  open,
  close,
}) {
  const dialog = useRef()
  const [text, setText] = useState(seed || '')
  const [selected, setSelected] = useState(0)
  const [dir, setDir] = useState(vault.graph.folders.includes(folder) ? folder : '')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const creating = ['note', 'folder'].includes(kind),
    command = kind === 'command'
  const q = text.toLowerCase().trim()
  const choices = creating
    ? []
    : (command ? commands : vault.graph.nodes)
        .map((n) => {
          const recent = recents.indexOf(n.id)
          return {
            ...n,
            score: q
              ? Math.min(score(n.title, q), !command ? score(n.id, q) + 5 : Infinity)
              : command
                ? 0
                : recent < 0
                  ? 100 - n.modified / 1e12
                  : recent,
          }
        })
        .filter((n) => isFinite(n.score))
        .sort((a, b) => a.score - b.score)
        .slice(0, 50)
  useEffect(() => {
    const pane = document.querySelector('.right').getBoundingClientRect()
    const width = Math.max(300, pane.width - 18)
    Object.assign(dialog.current.style, { width: width + 'px', marginRight: '9px' })
    dialog.current.showModal()
  }, [])
  useEffect(() => {
    dialog.current.querySelector('.highlight')?.scrollIntoView({ block: 'nearest' })
  }, [selected, text])
  async function choose(n) {
    if (creating) {
      if (pending || !q) return
      setPending(true)
      try {
        await create(text.trim(), dir, kind === 'folder')
        close()
      } catch (e) {
        setError(e.message)
        setPending(false)
      }
      return
    }
    if (!n) {
      if (!command && q) open('note', text.trim())
      return
    }
    close()
    if (command) n.run()
    else visit(n.id)
  }
  const heading = command
    ? 'Find a command…'
    : creating
      ? kind === 'folder'
        ? 'New folder'
        : 'New note'
      : 'Find or create a note…'
  return (
    <dialog
      ref={dialog}
      className="palette"
      aria-label={heading}
      onCancel={close}
      onClick={(e) => {
        if (e.target === dialog.current) close()
      }}
    >
      <div>
        <div className="paletteSearch">
          <Search />
          <input
            autoFocus
            placeholder={heading}
            aria-label={heading}
            value={text}
            onChange={(e) => {
              setText(e.target.value)
              setSelected(0)
              setError('')
            }}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return
              if (e.key === 'Enter') {
                e.preventDefault()
                choose(e.shiftKey && !command ? null : choices[selected])
              }
              if (!creating && ['ArrowDown', 'ArrowUp'].includes(e.key) && choices.length) {
                e.preventDefault()
                setSelected(
                  (selected + (e.key === 'ArrowDown' ? 1 : -1) + choices.length) % choices.length,
                )
              }
            }}
          />
          <button title="Close" onClick={close}>
            <X />
          </button>
        </div>
        {creating ? (
          <div className="createForm">
            <label>
              Save in
              <select value={dir} onChange={(e) => setDir(e.target.value)}>
                <option value="">Vault root</option>
                {vault.graph.folders.map((path) => (
                  <option key={path}>{path}</option>
                ))}
              </select>
            </label>
            {error && <p role="alert">{error}</p>}
            <button className="primary" disabled={!q || pending} onClick={() => choose()}>
              Create {kind}
            </button>
          </div>
        ) : (
          <>
            <div className="choices">
              {choices.map((n, i) => (
                <button
                  className={selected === i ? 'highlight' : ''}
                  key={n.id || n.title}
                  onClick={() => choose(n)}
                >
                  <span>{n.title}</span>
                  <small>{command ? n.hot : n.id.split('/').slice(0, -1).join('/')}</small>
                </button>
              ))}
              {!choices.length &&
                (!command && q ? (
                  <button onClick={() => choose()}>
                    <Plus />
                    Create “{text}”
                  </button>
                ) : (
                  <small>{command ? 'No matching commands' : 'Type a new note title'}</small>
                ))}
            </div>
            <div className="hints">↑↓ Navigate　 ↵ Open　{!command && '⇧↵ Create　'} Esc Close</div>
          </>
        )}
      </div>
    </dialog>
  )
}
export function Tabs({ tabs, index, change, close, add, previous, next, reorder }) {
  const dragging = useRef(null)
  const ref = useRef()
  useEffect(() => {
    ref.current?.querySelector('.currentTab')?.scrollIntoView({ inline: 'nearest' })
  }, [index, tabs.length])
  return (
    <>
      <div className="navArrows">
        <button title="Previous note" disabled={!previous} onClick={previous}>
          <ArrowLeft />
        </button>
        <button title="Next note" disabled={!next} onClick={next}>
          <ArrowRight />
        </button>
      </div>
      <div ref={ref} className="tabStrip" role="tablist" aria-label="Workspace">
        {tabs.map((t, i) => {
          const [label, Icon] = {
            note: [t.id ? title(t.id.split('/').at(-1)) : 'Note', FileText],
            insights: ['Connections', Waypoints],
            graph: ['Graph', Share2],
            all: ['Positions', Bookmark],
            search: ['Search', Search],
            wiki: ['Wiki', Network],
          }[t.mode] || ['New tab', BookOpen]
          return (
            <div
              key={i}
              draggable
              onDragStart={(event) => {
                dragging.current = i
                event.dataTransfer.effectAllowed = 'move'
                event.dataTransfer.setData('application/x-reconsider-tab', String(i))
              }}
              onDragOver={(event) => {
                if (dragging.current !== null) event.preventDefault()
              }}
              onDrop={(event) => {
                event.preventDefault()
                if (dragging.current !== null) reorder(dragging.current, i)
                dragging.current = null
              }}
              onDragEnd={() => {
                dragging.current = null
              }}
              className={index === i ? 'currentTab' : ''}
              onAuxClick={(e) => {
                if (e.button === 1) close(i)
              }}
            >
              <button
                role="tab"
                aria-selected={index === i}
                title={t.id && t.mode !== 'graph' ? t.id : label}
                onClick={() => change(i)}
              >
                <Icon />
                <span>{label}</span>
              </button>
              <button title="Close tab" onClick={() => close(i)}>
                <X />
              </button>
            </div>
          )
        })}
      </div>
      <button title={'New tab · ' + mod + 'T'} onClick={add}>
        <Plus />
      </button>
    </>
  )
}
