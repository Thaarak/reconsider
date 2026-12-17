import React, { useState, useEffect, useRef } from 'react'
import Markdown from 'react-markdown'
import gfm from 'remark-gfm'
import {
  ArrowLeft,
  BookOpen,
  ChevronDown,
  ExternalLink,
  Eye,
  Link2,
  PenLine,
  Plus,
  Search,
  Bookmark,
} from 'lucide-react'
const stem = (name) => name.replace(/\.md$/i, '')
const nameOf = (name) => stem(name.split('/').at(-1))
function resolve(text, nodes) {
  const target = stem(text.split(/[|#]/)[0]).toLowerCase()
  const matches = nodes.filter((n) => n.title.toLowerCase() === target)
  return (
    nodes.find((n) => stem(n.id).toLowerCase() === target)?.id ||
    (matches.length === 1 ? matches[0].id : null)
  )
}
function Preview({ id, value, data, select, create }) {
  const text = value.replace(
    /\[\[([^\]\n]+)\]\]/g,
    (_, link) =>
      '[' +
      (link.split('|')[1] || link.split('#')[0]) +
      '](vault:' +
      encodeURIComponent(link).replaceAll(')', '%29').replaceAll('(', '%28') +
      ')',
  )
  return (
    <div className="notePreview">
      <Markdown
        remarkPlugins={[gfm]}
        urlTransform={(s) =>
          s.startsWith('vault:') || (!s.includes(':') && /\.md(#|$)/i.test(s)) ? s : ''
        }
        components={{
          img: ({ alt }) => <span>{alt}</span>,
          a: ({ href, children }) => {
            if (!href) return <span>{children}</span>
            let link
            const wiki = href.startsWith('vault:')
            try {
              link = decodeURIComponent(wiki ? href.slice(6) : href)
            } catch {
              return <span>{children}</span>
            }
            const direct = resolve(link, data.nodes)
            const parts = id.split('/').slice(0, -1)
            for (const segment of link.split('/')) {
              if (segment === '..') parts.pop()
              else if (segment !== '.') parts.push(segment)
            }
            const nearby = resolve(parts.join('/'), data.nodes)
            const target = wiki ? direct || nearby : nearby || direct
            if (!target && !wiki) return <span>{children}</span>
            return (
              <button
                className="internal"
                title={target || 'Create linked note'}
                onClick={(e) =>
                  target ? select(target, e.metaKey || e.ctrlKey) : create(link.split(/[|#]/)[0])
                }
              >
                {children}
              </button>
            )
          },
        }}
      >
        {text || 'This note is empty.'}
      </Markdown>
    </div>
  )
}

export function NoteEditor({
  data,
  id,
  readingId,
  notesSource,
  open,
  create,
  text,
  change,
  writer,
  actions,
  busy,
  status,
  cite,
  position,
  initialPreview,
  native,
  goBack,
}) {
  const [preview, setPreview] = useState(initialPreview)
  const [find, setFind] = useState(null)
  const findInput = useRef()
  const [list, setList] = useState(!id)
  const [query, setQuery] = useState('')
  const [links, setLinks] = useState(false)
  const [needle, setNeedle] = useState(null)
  const [index, setIndex] = useState(0)
  const [start, setStart] = useState(0)
  const picker = useRef(null)
  const incoming = data.edges.filter((e) => e.to === id)
  const outgoing = data.edges.filter((e) => e.from === id)
  const refs = data.unresolved.filter((e) => e.from === id)
  const suggestions = data.nodes
    .filter((n) => n.id !== id && n.id.toLowerCase().includes((needle || '').toLowerCase()))
    .slice(0, 7)
  const files = data.nodes.filter((n) => n.id.toLowerCase().includes(query.toLowerCase()))
  const label =
    id === readingId && notesSource
      ? notesSource.replace(/\.[^.]+$/, '')
      : id
        ? nameOf(id)
        : 'Choose a note'
  const choices = needle !== null && suggestions.length > 0
  function detect(input) {
    const token = input.value.slice(0, input.selectionStart).match(/\[\[([^\]\[\n|#]*)$/)
    setNeedle(token ? token[1] : null)
    setIndex(0)
    if (token) setStart(input.selectionStart - token[0].length)
  }
  function insert(n) {
    const input = writer.current
    const unique =
      data.nodes.filter((x) => x.title.toLowerCase() === n.title.toLowerCase()).length === 1
    const ref = unique ? n.title : stem(n.id) + '|' + n.title
    const end = input.selectionEnd
    input.setRangeText(
      '[[' + ref + ']]',
      start,
      end + (input.value.slice(end, end + 2) === ']]' ? 2 : 0),
      'end',
    )
    setNeedle(null)
    change(input.value)
    input.focus()
  }
  function key(e) {
    if (find !== null && e.key === 'Escape') setFind(null)
    if (choices && ['Enter', 'Tab', 'ArrowDown', 'ArrowUp', 'Escape'].includes(e.key)) {
      e.preventDefault()
      if (e.key === 'Escape') setNeedle(null)
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp')
        setIndex(
          (index + (e.key === 'ArrowDown' ? 1 : -1) + suggestions.length) % suggestions.length,
        )
      else insert(suggestions[index] || suggestions[0])
    }
    if ((e.metaKey || e.ctrlKey) && ['b', 'i', 'k'].includes(e.key.toLowerCase())) {
      e.preventDefault()
      const input = writer.current
      const mark = { b: '**', i: '*', k: '[[' }[e.key.toLowerCase()]
      const { selectionStart: a, selectionEnd: b } = input
      input.setRangeText(mark + input.value.slice(a, b) + (mark === '[[' ? ']]' : mark), a, b)
      input.setSelectionRange(a + mark.length, b + mark.length)
      change(input.value)
      detect(input)
    }
  }
  useEffect(() => {
    if (list) picker.current?.focus()
  }, [list])
  function toggle() {
    setList(false)
    setFind(null)
    setPreview(!preview)
    setNeedle(null)
    if (preview) requestAnimationFrame(() => writer.current?.focus())
  }
  React.useImperativeHandle(actions, () => ({
    toggle,
    find: () => {
      setList(false)
      setPreview(false)
      setNeedle(null)
      setFind(find || '')
      requestAnimationFrame(() => {
        findInput.current?.focus()
        findInput.current?.select()
      })
    },
  }))
  function locate(reverse) {
    const input = writer.current
    if (!input || !find) return
    const body = input.value.toLowerCase(),
      q = find.toLowerCase()
    let at = reverse
      ? body.lastIndexOf(q, input.selectionStart - 1)
      : body.indexOf(q, input.selectionEnd)
    if (at < 0 || (reverse && input.selectionStart === 0))
      at = reverse ? body.lastIndexOf(q) : body.indexOf(q)
    if (at < 0) return
    input.focus()
    input.setSelectionRange(at, at + q.length)
    input.scrollTop = Math.max(
      0,
      (input.scrollHeight * at) / input.value.length - input.clientHeight / 2,
    )
  }
  function choose(path, other = false) {
    setList(false)
    setLinks(false)
    if (id !== path || other) open(path, false, other)
  }
  return (
    <div className="editor">
      <div className="row noteMeta">
        {goBack && (
          <button title="Previous note" onClick={goBack}>
            <ArrowLeft />
          </button>
        )}
        <button className="pickerButton" title={id || 'Vault notes'} onClick={() => setList(!list)}>
          {id?.includes('/') ? id.slice(0, id.lastIndexOf('/')) : 'Browse notes'}
          <ChevronDown />
        </button>
        <span
          role="status"
          title={id ? (status === 'Saved' ? 'Saved to ' : 'Vault file · ') + id : undefined}
        >
          {id ? status : ''}
        </span>
        {id && !list && (
          <button title={preview ? 'Edit Markdown' : 'Preview Markdown'} onClick={toggle}>
            {preview ? <PenLine /> : <Eye />}
          </button>
        )}
        {id && native && (
          <button className="native" title="Open this file in Obsidian" onClick={native}>
            <ExternalLink />
            Obsidian
          </button>
        )}
      </div>
      {list || !id ? (
        <div className="notePicker">
          <h2>Find a note</h2>
          <div className="search">
            <Search />
            <input
              ref={picker}
              aria-label="Find a note"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Find a note or enter a new title"
              onKeyDown={(e) => {
                if (e.key === 'Escape') setList(false)
                if (e.key === 'Enter' && files.length) choose(files[0].id)
              }}
            />
          </div>
          {query.trim() && (
            <button className="soft" onClick={() => create(query.trim())}>
              <Plus />
              Create “{query}”
            </button>
          )}
          {readingId && (
            <button className="returnNote" onClick={() => choose(readingId)}>
              <BookOpen />
              Reading note
            </button>
          )}
          {files.map((n) => (
            <button key={n.id} onClick={(e) => choose(n.id, e.metaKey || e.ctrlKey)}>
              <strong>{n.title}</strong>
              <small>{n.id}</small>
            </button>
          ))}
        </div>
      ) : (
        <>
          <h2 title={id}>{label}</h2>
          <div className="noteLinks row">
            {readingId && id !== readingId && (
              <button onClick={() => choose(readingId)}>
                <ArrowLeft />
                Reading note
              </button>
            )}
            <button onClick={() => setLinks(!links)} className={links ? 'selected' : ''}>
              <Link2 />
              {incoming.length} backlinks · {outgoing.length} outgoing
              {refs.length ? ' · ' + refs.length + ' missing' : ''}
            </button>
          </div>
          {links && (
            <div className="linkShelf">
              {!incoming.length && !outgoing.length && !refs.length && (
                <small>Type [[ to connect this note with another one.</small>
              )}
              {[...incoming, ...outgoing].map((e) => {
                const dest = e.from === id ? e.to : e.from
                return (
                  <button
                    key={JSON.stringify(e)}
                    onClick={(e) => choose(dest, e.metaKey || e.ctrlKey)}
                    title={dest}
                  >
                    {e.from === id ? '→' : '←'} {nameOf(dest)}
                  </button>
                )
              })}
              {refs.map((e, i) => (
                <button key={i} onClick={() => create(e.target)}>
                  <Plus />
                  Create {e.target}
                </button>
              ))}
            </div>
          )}
          {find !== null && (
            <div className="findNote row">
              <input
                ref={findInput}
                type="search"
                aria-label="Find in current note"
                placeholder="Find in note"
                value={find}
                onChange={(e) => setFind(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') locate(e.shiftKey)
                  if (e.key === 'Escape') {
                    setFind(null)
                    writer.current?.focus()
                  }
                }}
              />
              <small>{find ? text.toLowerCase().split(find.toLowerCase()).length - 1 : 0}</small>
              <button title="Previous match" onClick={() => locate(true)}>
                ↑
              </button>
              <button title="Next match" onClick={() => locate(false)}>
                ↓
              </button>
              <button title="Close find" onClick={() => setFind(null)}>
                ×
              </button>
            </div>
          )}
          {preview ? (
            <Preview id={id} value={text} data={data} select={choose} create={create} />
          ) : (
            <textarea
              ref={writer}
              aria-label="My notes"
              placeholder="Write your understanding here…  Type [[ to link a note."
              value={text}
              readOnly={busy}
              onChange={(e) => {
                change(e.target.value)
                detect(e.target)
              }}
              onKeyDown={key}
              onClick={(e) => detect(e.target)}
              onBlur={() => setNeedle(null)}
              spellCheck="true"
            />
          )}
          {choices && (
            <div className="completions">
              <small>LINK TO A NOTE</small>
              {suggestions.map((n, i) => (
                <button
                  key={n.id}
                  title={n.id}
                  className={i === index ? 'selected' : ''}
                  onMouseDown={(e) => {
                    e.preventDefault()
                    insert(n)
                  }}
                >
                  {n.title}
                  {data.nodes.filter((m) => m.title === n.title).length > 1 && (
                    <small> · {n.id}</small>
                  )}
                </button>
              ))}
            </div>
          )}
          <div className="row foot">
            <span>{text.trim() ? text.trim().split(/\s+/).length : 0} words</span>
            {notesSource && !preview && (
              <button onClick={cite.action}>
                <Link2 />
                {cite.label}
              </button>
            )}
            {!preview && (
              <button
                title="Insert link (⌘K)"
                onClick={() => {
                  const input = writer.current
                  input.focus()
                  input.setRangeText('[[', input.selectionEnd, input.selectionEnd, 'end')
                  change(input.value)
                  detect(input)
                }}
              >
                [[ Link ]]
              </button>
            )}
            {notesSource && (
              <button title="Save position" onClick={position}>
                <Bookmark />
              </button>
            )}
          </div>
        </>
      )}
    </div>
  )
}
