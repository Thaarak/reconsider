import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  Minus,
  Plus,
  Scan,
  Search,
  Settings,
  X,
  Maximize2,
  PanelRightOpen,
  Focus,
} from 'lucide-react'
import { defaults, network, layout } from './network.mjs'

function wikiData(pages) {
  const nodes = pages.map((p) => ({ id: p.title, title: p.title }))
  const edges = pages.flatMap((p) => p.related.map((to) => ({ from: p.title, to })))
  return { nodes, edges }
}

function Controls({ settings: s, change, reset, close }) {
  function range(key, title, min, max, step) {
    return (
      <label key={key}>
        {title}
        <input
          type="range"
          value={s[key]}
          min={min}
          max={max}
          step={step}
          onChange={(e) => change({ [key]: Number(e.target.value) })}
        />
      </label>
    )
  }
  const toggle = (key, title) => (
    <label>
      {title}
      <input type="checkbox" checked={s[key]} onChange={() => change({ [key]: !s[key] })} />
    </label>
  )
  return (
    <section
      className="graphOptions"
      aria-label="Graph settings"
      onKeyDown={(e) => {
        if (e.key === 'Escape') close()
      }}
    >
      <div className="row">
        <strong>Graph settings</strong>
        <button onClick={reset}>Reset</button>
        <button title="Close graph settings" onClick={close}>
          <X />
        </button>
      </div>
      <details open>
        <summary>Filters</summary>
        <input
          type="search"
          placeholder="Filter by name or path…"
          aria-label="Filter by name or path"
          value={s.filter}
          onChange={(e) => change({ filter: e.target.value })}
        />
        {toggle('unresolved', 'Unresolved links')}
        {toggle('orphans', 'Orphans')}
      </details>
      <details>
        <summary>Groups</summary>
        {s.groups.map((group, i) => {
          const set = (update) =>
            change({ groups: s.groups.map((g, j) => (i === j ? { ...g, ...update } : g)) })
          return (
            <div key={i} className="row">
              <input
                type="search"
                aria-label="Group path"
                placeholder="Folder or name"
                value={group.term}
                onChange={(e) => set({ term: e.target.value })}
              />
              <input
                aria-label="Group color"
                type="color"
                value={group.color}
                onChange={(e) => set({ color: e.target.value })}
              />
              <button
                title="Remove group"
                onClick={() => change({ groups: s.groups.filter((g) => g !== group) })}
              >
                <X />
              </button>
            </div>
          )
        })}
        <button onClick={() => change({ groups: [...s.groups, { term: '', color: '#8464cf' }] })}>
          <Plus />
          New group
        </button>
      </details>
      <details>
        <summary>Display</summary>
        {toggle('arrows', 'Arrows')}
        {range('labels', 'Text visibility', 0, 2, 0.1)}
        {range('size', 'Node size', 0.5, 3, 0.1)}
        {range('line', 'Link thickness', 0.25, 4, 0.25)}
      </details>
      <details>
        <summary>Forces</summary>
        {range('center', 'Center force', 0.05, 1, 0.05)}
        {range('repel', 'Repel force', 1, 25, 1)}
        {range('attraction', 'Link force', 0.1, 1, 0.1)}
        {range('length', 'Link distance', 40, 400, 10)}
      </details>
    </section>
  )
}

function splitLabel(title) {
  if (title.length < 26) return [title]
  let end = title.lastIndexOf(' ', 26)
  if (end < 10) end = 25
  const rest = title.slice(end).trim()
  return [title.slice(0, end), rest.length > 27 ? rest.slice(0, 26) + '…' : rest]
}

export function Graph({
  data,
  pages,
  note,
  select,
  create,
  openWiki,
  expanded,
  toggle,
  settings: s,
  setSettings,
  kind,
  setKind,
}) {
  const [query, setQuery] = useState('')
  const [zoom, setZoom] = useState(1)
  const [offset, setOffset] = useState([0, 0])
  const [hover, setHover] = useState('')
  const [local, setLocal] = useState(false)
  const [depth, setDepth] = useState(1)
  const [options, setOptions] = useState(false)
  const [size, setSize] = useState([800, 620])
  const [dragged, setDragged] = useState({})
  const drag = useRef(null),
    stage = useRef(),
    suppress = useRef(false)
  const [width, height] = size
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      setSize([Math.max(entry.contentRect.width, 1), Math.max(entry.contentRect.height, 1)]),
    )
    setSize([Math.max(stage.current.clientWidth, 1), Math.max(stage.current.clientHeight, 1)])
    observer.observe(stage.current)
    return () => observer.disconnect()
  }, [])
  const isWiki = kind === 'Wiki'
  const all = useMemo(() => (isWiki ? wikiData(pages) : data), [data, isWiki, pages])
  const around = useMemo(
    () => network(all, s, local && !isWiki ? note : null, depth),
    [all, note, local, depth, isWiki, s.orphans, s.unresolved, s.filter],
  )
  const graph = useMemo(
    () => layout(around, s, width, height),
    [around, s.length, s.center, s.repel, s.attraction, width, height],
  )
  const matches = query
    ? graph.nodes.filter((n) => n.id.toLowerCase().includes(query.toLowerCase()))
    : []
  const focus = hover || matches[0]?.id || (local && !isWiki ? note : '')
  const linked = around.neighbors.get(focus)
  const active = graph.nodes.find((n) => n.id === focus)
  function reset() {
    setZoom(1)
    setOffset([0, 0])
    setDragged({})
  }
  function pick(n, e) {
    if (suppress.current) return
    setQuery('')
    setHover('')
    if (n.missing) create(n.title)
    else if (isWiki) openWiki(n.id)
    else select(n.id, e.metaKey || e.ctrlKey)
  }
  function scale(factor, x = 0, y = 0) {
    const next = Math.min(8, Math.max(0.25, zoom * factor))
    setOffset([x + ((offset[0] - x) * next) / zoom, y + ((offset[1] - y) * next) / zoom])
    setZoom(next)
  }
  function point(n) {
    const { x, y } = Object.hasOwn(dragged, n.id) ? dragged[n.id] : n
    return [x * zoom + offset[0] + width / 2, y * zoom + offset[1] + height / 2]
  }
  const radius = (n) => n.r * s.size * Math.sqrt(zoom)
  const dense = graph.nodes.length > 35
  const font = Math.min(15, (dense ? 9.5 : 12) * Math.sqrt(zoom))
  const labels = []
  const occupied = []
  const priority = (n) => (n === active ? Infinity : linked?.has(n.id) ? 10000 + n.cites : n.cites)
  for (const n of [...graph.nodes].sort((a, b) => priority(b) - priority(a))) {
    const [x, y] = point(n)
    if (x < 0 || x > width || y < 0 || y > height) continue
    const highlight = active === n || linked?.has(n.id)
    if (!highlight && !s.labels) continue
    const lines = splitLabel(n.title)
    const w = Math.max(...lines.map((l) => l.length)) * font * 0.52 + 6
    const h = font * 1.2 * lines.length
    const left = Math.min(width - w - 2, Math.max(2, x - w / 2))
    const top = y + radius(n) + 4 + h > height ? y - radius(n) - h - 4 : y + radius(n) + 4
    if (
      occupied.some((b) => left < b.right && left + w > b.left && top < b.bottom && top + h > b.top)
    )
      continue
    occupied.push({ left, right: left + w, top, bottom: top + h })
    const opacity = highlight
      ? 1
      : active
        ? 0.15
        : Math.min(1, (dense ? 0.43 : 0.92) * zoom * s.labels)
    labels.push(
      <text
        key={n.id}
        textAnchor="middle"
        className={n === active ? 'currentLabel' : ''}
        style={{ fontSize: font, opacity }}
      >
        {lines.map((line, i) => (
          <tspan key={i} x={left + w / 2} y={top + font * (1 + i * 1.2)}>
            {line}
          </tspan>
        ))}
      </text>,
    )
  }
  return (
    <div className="graph">
      <div className="graphHead">
        <div className="row">
          {['Notes', 'Wiki'].map((t) => (
            <button
              key={t}
              className={kind === t ? 'selected' : ''}
              onClick={() => {
                setKind(t)
                setLocal(false)
                setHover('')
                reset()
                setQuery('')
              }}
            >
              {t}
            </button>
          ))}
        </div>
        <small>
          {around.nodes.length} {isWiki ? 'topics' : 'nodes'} · {around.edges.length} links
        </small>
        <button title={expanded ? 'Show note pane' : 'Expand graph'} onClick={toggle}>
          {expanded ? <PanelRightOpen /> : <Maximize2 />}
        </button>
      </div>
      <div className="graphStage" ref={stage}>
        <div className="graphFind">
          <div className="search">
            <Search />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Find in graph"
              onKeyDown={(e) => {
                if (e.key === 'Enter' && matches.length) pick(matches[0], e)
                if (e.key === 'Escape') setQuery('')
              }}
            />
          </div>
          {query && (
            <div className="results">
              {matches.slice(0, 7).map((n) => (
                <button key={n.id} title={n.id} onClick={(e) => pick(n, e)}>
                  {n.title}
                </button>
              ))}
              {!matches.length && <small>No matches</small>}
            </div>
          )}
        </div>
        <div className="graphActions">
          <button title="Graph settings" onClick={() => setOptions(!options)}>
            <Settings />
          </button>
          {note && !isWiki && (
            <button
              title={local ? 'Show all notes' : 'Show local graph'}
              className={'localGraph ' + (local ? 'selected' : '')}
              onClick={() => {
                setLocal(!local)
                reset()
              }}
            >
              <Focus />
            </button>
          )}
          {local && note && !isWiki && (
            <select
              aria-label="Local graph depth"
              value={depth}
              onChange={(e) => setDepth(Number(e.target.value))}
            >
              {[1, 2, 3].map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          )}
        </div>
        {options && (
          <Controls
            settings={s}
            change={(changes) => setSettings({ ...s, ...changes })}
            reset={() => {
              setSettings(defaults)
              reset()
            }}
            close={() => setOptions(false)}
          />
        )}
        {!graph.nodes.length ? (
          <div className="empty">
            <h2>
              {all.nodes.length
                ? 'No matching nodes'
                : isWiki
                  ? 'No wiki topics yet'
                  : 'No notes yet'}
            </h2>
            <p>
              {all.nodes.length
                ? 'Try clearing your graph filters.'
                : isWiki
                  ? 'Update the wiki from a reading to see its topics here.'
                  : 'Create a note or choose your Obsidian vault.'}
            </p>
          </div>
        ) : (
          <svg
            className="map"
            aria-label="Interactive knowledge graph"
            onWheel={(e) => {
              const rect = e.currentTarget.getBoundingClientRect()
              scale(
                Math.exp(-Math.max(-100, Math.min(100, e.deltaY)) * 0.003),
                e.clientX - rect.left - width / 2,
                e.clientY - rect.top - height / 2,
              )
            }}
            onPointerDown={(e) => {
              suppress.current = false
              const target = e.target.closest('g[data-node]')
              const n = graph.nodes.find((n) => n.id === target?.dataset.node)
              drag.current = {
                x: e.clientX,
                y: e.clientY,
                offset,
                n: n && (Object.hasOwn(dragged, n.id) ? dragged[n.id] : n),
              }
              ;(target || e.currentTarget).setPointerCapture(e.pointerId)
            }}
            onPointerMove={(e) => {
              const d = drag.current
              if (!d) return
              const x = e.clientX - d.x,
                y = e.clientY - d.y
              if (!suppress.current && Math.abs(x) + Math.abs(y) < 4) return
              suppress.current = true
              if (d.n)
                setDragged({
                  ...dragged,
                  [d.n.id]: { id: d.n.id, x: d.n.x + x / zoom, y: d.n.y + y / zoom },
                })
              else setOffset([d.offset[0] + x, d.offset[1] + y])
            }}
            onLostPointerCapture={() => {
              drag.current = null
              setTimeout(() => {
                suppress.current = false
              }, 0)
            }}
          >
            <defs>
              <marker
                id="tip"
                viewBox="0 0 8 8"
                refX="7"
                refY="4"
                markerUnits="userSpaceOnUse"
                markerWidth="7"
                markerHeight="7"
                orient="auto-start-reverse"
              >
                <path d="M0 0 L8 4 L0 8 Z" fill="#aaa" />
              </marker>
            </defs>
            {graph.edges.map(({ source: a, target: b, both }, i) => {
              const [x, y] = point(a),
                [u, v] = point(b)
              const len = Math.max(1, Math.hypot(u - x, v - y)),
                dx = (u - x) / len,
                dy = (v - y) / len
              const hot = a === active || b === active
              return (
                <line
                  key={i}
                  x1={x + dx * radius(a)}
                  y1={y + dy * radius(a)}
                  x2={u - dx * radius(b)}
                  y2={v - dy * radius(b)}
                  style={{
                    strokeWidth: s.line * (hot ? 1.55 : 0.78),
                    opacity: active && !hot ? 0.19 : 1,
                  }}
                  className={hot ? 'active' : ''}
                  markerEnd={s.arrows ? 'url(#tip)' : undefined}
                  markerStart={s.arrows && both ? 'url(#tip)' : undefined}
                />
              )
            })}
            {graph.nodes.map((n) => {
              const [x, y] = point(n)
              const group = s.groups.find(
                (g) => g.term.trim() && n.id.toLowerCase().includes(g.term.trim().toLowerCase()),
              )
              return (
                <g
                  data-node={n.id}
                  key={n.id}
                  transform={'translate(' + x + ' ' + y + ')'}
                  role="button"
                  tabIndex={0}
                  aria-label={n.title}
                  className={
                    active === n ? 'focused' : linked?.has(n.id) ? 'near' : active ? 'dim' : ''
                  }
                  onMouseEnter={() => setHover(n.id)}
                  onMouseLeave={() => setHover('')}
                  onFocus={() => setHover(n.id)}
                  onBlur={() => setHover('')}
                  onClick={(e) => pick(n, e)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') pick(n, e)
                  }}
                >
                  <title>
                    {n.title} · {n.cites} incoming · {n.count} connections
                  </title>
                  <circle
                    r={radius(n)}
                    style={{
                      fill: n === active ? '#8258e8' : n.missing ? '#c2c2c2' : group?.color,
                    }}
                  />
                </g>
              )
            })}
            <g className="nodeLabels">{labels}</g>
          </svg>
        )}
        <div className="mapTools">
          {[
            ['Zoom out', Minus, () => scale(0.8)],
            ['Fit graph', Scan, reset],
            ['Zoom in', Plus, () => scale(1.25)],
          ].map(([label, Icon, fn]) => (
            <button title={label} key={label} onClick={fn}>
              <Icon />
            </button>
          ))}
        </div>
      </div>
      <div className="graphFoot">
        {active
          ? active.title + ' · ' + active.cites + ' incoming · ' + active.count + ' connections'
          : 'Select a node to open it · Drag to rearrange · Scroll to zoom'}
        {!isWiki && data.skipped > 0 ? ' · ' + data.skipped + ' skipped' : ''}
      </div>
    </div>
  )
}
