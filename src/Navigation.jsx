import React, { useState, useMemo, useEffect, useRef } from 'react'
import {
  FileSearch,
  Share2,
  Terminal,
  Library,
  FolderClosed,
  Search,
  Network,
  Bookmark,
  ChevronRight,
  Plus,
  SquarePen,
  FolderPlus,
  ArrowDownAZ,
  LocateFixed,
  FoldVertical,
  UnfoldVertical,
  X,
  FileText,
  BookOpen,
  ArrowLeft,
  ArrowRight,
} from 'lucide-react'
const api = window.workspace
const mod = api.mac ? '⌘' : 'Ctrl+'
const title = (name) => name.replace(/\.[^.]+$/, '')
const newTab = (e) => e.metaKey || e.ctrlKey
export function Ribbon({ view, mode, go, show, open, updated }) {
  return (
    <div className="ribbon">
      {[
        ['Quick switcher · ' + mod + 'O', FileSearch, () => open('switch'), '', false],
        ['Open graph view · ' + mod + 'G', Share2, () => go('graph'), 'graphNav', mode === 'graph'],
        ['Command palette · ' + mod + 'P', Terminal, () => open('command'), '', false],
        ['Source library', Library, () => show('sources'), '', view === 'sources'],
        [
          'Wiki' + (updated ? ' · Updated' : ''),
          Network,
          () => go('wiki'),
          'wikiNav' + (updated ? ' hasUpdate' : ''),
          mode === 'wiki',
        ],
        ['Positions', Bookmark, () => go('all'), '', mode === 'all'],
      ].map(([label, Icon, action, cls, active]) => (
        <button
          key={label}
          aria-label={label}
          title={label}
          className={cls + (active ? ' current' : '')}
          onClick={action}
        >
          <Icon />
        </button>
      ))}
    </div>
  )
}
export function Sections({ view, show }) {
  return (
    <div className="sections">
      {[
        [FolderClosed, 'files', 'Files'],
        [Search, 'search', 'Search vault · ' + mod + '⇧F'],
        [Library, 'sources', 'Sources'],
      ].map(([Icon, key, label]) => (
        <button
          className={view === key ? 'current' : ''}
          key={key}
          title={label}
          aria-label={label}
          onClick={() => show(key)}
        >
          <Icon />
        </button>
      ))}
    </div>
  )
}

function Tree({ graph, active, visit, open, selected, setSelected }) {
  const [unfold, setUnfold] = useState([])
  const [order, setOrder] = useState('name')
  const [sort, setSort] = useState(false)
  const [follow, setFollow] = useState(true)
  const ref = useRef()
  const { folders, nodes } = graph
  const tree = useMemo(() => {
    const entries = new Map()
    function put(dir, item) {
      if (!entries.has(dir)) entries.set(dir, [])
      entries.get(dir).push(item)
    }
    const paths = new Set()
    for (const folder of folders) {
      const parts = folder.split('/')
      let parent = ''
      for (const part of parts) {
        const id = parent ? parent + '/' + part : part
        if (!paths.has(id)) put(parent, { title: part, id, dir: true })
        paths.add(id)
        parent = id
      }
    }
    for (const node of nodes) put(node.id.split('/').slice(0, -1).join('/'), node)
    for (const row of entries.values())
      row.sort((a, b) => {
        if (!!a.dir !== !!b.dir) return a.dir ? -1 : 1
        if (order === 'recent' && !a.dir) return b.modified - a.modified
        return (
          (order === 'desc' ? -1 : 1) * a.title.localeCompare(b.title, undefined, { numeric: true })
        )
      })
    return { entries, paths }
  }, [folders, nodes, order])
  useEffect(() => {
    if (!follow || !active) return
    setUnfold((old) => [
      ...new Set([...old, ...Array.from(tree.paths).filter((p) => active.startsWith(p + '/'))]),
    ])
    const id = requestAnimationFrame(() =>
      ref.current?.querySelector('.isActive')?.scrollIntoView({ block: 'nearest' }),
    )
    return () => cancelAnimationFrame(id)
  }, [active, follow])
  useEffect(() => {
    if (!selected) return
    setUnfold((old) => [
      ...new Set([
        ...old,
        ...Array.from(tree.paths).filter((p) => selected === p || selected.startsWith(p + '/')),
      ]),
    ])
  }, [selected])
  function branch(path) {
    return tree.entries.get(path)?.map((n) => {
      const expanded = unfold.includes(n.id)
      if (!n.dir)
        return (
          <button
            className={'treeNote ' + (n.id === active ? 'isActive' : '')}
            title={n.id}
            key={n.id}
            onClick={(e) => {
              setSelected('')
              visit(n.id, newTab(e))
            }}
          >
            <span>{n.title}</span>
          </button>
        )
      return (
        <div key={n.id}>
          <button
            aria-expanded={expanded}
            className={n.id === selected ? 'folderChosen' : ''}
            title={n.id}
            onClick={() => {
              setSelected(!expanded && folders.includes(n.id) ? n.id : '')
              setUnfold(expanded ? unfold.filter((p) => p !== n.id) : [...unfold, n.id])
            }}
          >
            <ChevronRight />
            <span>{n.title}</span>
          </button>
          {expanded && <div className="subtree">{branch(n.id)}</div>}
        </div>
      )
    })
  }
  return (
    <>
      <div className="explorerTools">
        <button title={'New note · ' + mod + 'N'} onClick={() => open('note')}>
          <SquarePen />
        </button>
        <button title="New folder" onClick={() => open('folder')}>
          <FolderPlus />
        </button>
        <button title="Change sort order" onClick={() => setSort(!sort)}>
          <ArrowDownAZ />
        </button>
        <button
          title="Auto-reveal current file"
          className={follow ? 'current' : ''}
          aria-pressed={follow}
          onClick={() => setFollow(!follow)}
        >
          <LocateFixed />
        </button>
        <button
          title={unfold.length ? 'Collapse all' : 'Expand all'}
          onClick={() => {
            setUnfold(unfold.length ? [] : [...tree.paths])
            setSelected('')
          }}
        >
          {unfold.length ? <FoldVertical /> : <UnfoldVertical />}
        </button>
      </div>
      {sort && (
        <div className="sortList">
          {[
            ['name', 'File name (A to Z)'],
            ['desc', 'File name (Z to A)'],
            ['recent', 'Last modified'],
          ].map(([key, label]) => (
            <button
              className={order === key ? 'current' : ''}
              key={key}
              onClick={() => {
                setOrder(key)
                setSort(false)
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      <div className="fileTree" ref={ref}>
        {branch('')}
        {!nodes.length && <small>No notes yet. Use the pencil above to create one.</small>}
      </div>
    </>
  )
}

function SearchPane({ vault, visit, report }) {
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
            if (e.key === 'Enter' && results.length) visit(results[0].id, newTab(e))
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
          <button key={n.id} title={n.id} onClick={(e) => visit(n.id, newTab(e))}>
            <strong>{n.title}</strong>
            <small>{n.id}</small>
            {n.snippet && <span>{n.snippet}</span>}
          </button>
        ))}
      </div>
    </>
  )
}
export function Explorer({
  vault,
  active,
  view,
  visit,
  open,
  report,
  selected,
  setSelected,
  source,
  read,
  add,
}) {
  const [query, setQuery] = useState('')
  const files = vault.sources.filter((name) => name.toLowerCase().includes(query.toLowerCase()))
  return (
    <div className="explorer">
      <div hidden={view !== 'files'} className="treeWrap">
        <Tree graph={vault.graph} {...{ active, open, visit, selected, setSelected }} />
      </div>
      {view === 'search' && <SearchPane {...{ vault, visit, report }} />}
      {view === 'sources' && (
        <>
          <div className="search">
            <Search />
            <input
              type="search"
              placeholder="Find a source"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && files.length) read(files[0], newTab(e))
              }}
            />
          </div>
          <div className="files">
            {files.map((name) => (
              <button
                key={name}
                title={name}
                className={source === name ? 'chosen' : ''}
                onClick={(e) => read(name, newTab(e))}
              >
                <FileText />
                <span>{title(name)}</span>
              </button>
            ))}
            {!files.length && (
              <small>
                {query ? 'No matching sources' : 'Paste a link or bring in a PDF to start reading.'}
              </small>
            )}
          </div>
        </>
      )}
      <button className="primary add" onClick={add}>
        <Plus />
        Add source
      </button>
    </div>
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
    dialog.current.showModal()
  }, [])
  useEffect(() => {
    dialog.current.querySelector('.highlight')?.scrollIntoView({ block: 'nearest' })
  }, [selected, text])
  async function choose(n, other) {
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
    else visit(n.id, other)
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
                choose(e.shiftKey && !command ? null : choices[selected], newTab(e))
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
                  onClick={(e) => choose(n, newTab(e))}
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
            <div className="hints">
              ↑↓ Navigate　 ↵ Select　{!command && mod + '↵ New tab　⇧↵ Create　'} Esc Close
            </div>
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
          const label =
            t.mode === 'graph'
              ? 'Graph view'
              : t.mode === 'wiki'
                ? 'Wiki'
                : t.mode === 'all'
                  ? 'Positions'
                  : t.id && t.id !== t.reading
                    ? title(t.id.split('/').at(-1))
                    : t.name
                      ? title(t.name)
                      : 'New tab'
          const Icon =
            t.mode === 'graph'
              ? Share2
              : t.mode === 'wiki'
                ? Network
                : t.mode === 'all'
                  ? Bookmark
                  : t.name && t.id === t.reading
                    ? BookOpen
                    : FileText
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
