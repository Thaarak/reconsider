import React, { useMemo, useRef, useState } from 'react'
import { forceSimulation, forceLink, forceManyBody, forceCollide, forceX, forceY } from 'd3-force'
import { Minus, Plus, Scan, Search } from 'lucide-react'

function wikiData(pages) {
  const nodes = pages.map((p) => ({ id: p.title, title: p.title }))
  const edges = pages.flatMap((p) =>
    p.related.filter((t) => t > p.title).map((to) => ({ from: p.title, to })),
  )
  return { nodes, edges }
}
function compute(data) {
  if (!data.nodes.length) return { nodes: [], edges: [], labels: new Set() }
  const degree = new Map()
  for (const { from, to } of data.edges)
    for (const id of [from, to]) degree.set(id, (degree.get(id) || 0) + 1)
  const nodes = data.nodes.map((n) => ({
    ...n,
    count: degree.get(n.id) || 0,
    r: 5 + Math.min(12, Math.sqrt(degree.get(n.id) || 0) * 1.8),
  }))
  const edges = data.edges.map(({ from, to }) => ({ source: from, target: to }))
  const sim = forceSimulation(nodes)
    .stop()
    .force(
      'links',
      forceLink(edges)
        .id((n) => n.id)
        .distance(nodes.length < 10 ? 175 : 78)
        .strength(0.14),
    )
    .force('x', forceX(0).strength(0.065))
    .force('y', forceY(0).strength(0.08))
    .force('charge', forceManyBody().strength(-220))
    .force(
      'collisions',
      forceCollide((n) => n.r + 9),
    )
  sim.tick(nodes.length > 500 ? 54 : 138)
  const range = (key) => [
    Math.min(...nodes.map((n) => n[key])),
    Math.max(...nodes.map((n) => n[key])),
  ]
  const [x0, x1] = range('x'),
    [y0, y1] = range('y')
  const scale = Math.min(1.65, 650 / Math.max(x1 - x0, 1), 575 / Math.max(y1 - y0, 1))
  for (const n of nodes) {
    n.x = (n.x - (x0 + x1) / 2) * scale
    n.y = (n.y - (y0 + y1) / 2) * scale
  }
  const labels = new Set(),
    placed = []
  for (const n of [...nodes].sort((a, b) => b.count - a.count)) {
    if (!placed.some((m) => Math.abs(m.x - n.x) < 185 && Math.abs(m.y - n.y) < 70)) {
      labels.add(n.id)
      placed.push(n)
    }
    if (placed.length >= 12) break
  }
  return { nodes, edges, labels }
}

export function Graph({ data, pages, note, select, openWiki }) {
  const [kind, setKind] = useState('Notes')
  const [query, setQuery] = useState('')
  const [zoom, setZoom] = useState(1)
  const [offset, setOffset] = useState([0, 0])
  const [hover, setHover] = useState('')
  const [local, setLocal] = useState(false)
  const drag = useRef(null)
  const isWiki = kind === 'Wiki'
  const all = useMemo(() => (isWiki ? wikiData(pages) : data), [data, isWiki, pages])
  const around = useMemo(() => {
    if (!local || !note || isWiki) return all
    const edges = all.edges.filter((e) => e.from === note || e.to === note)
    const ids = new Set([note, ...edges.flatMap((e) => [e.from, e.to])])
    return { edges, nodes: all.nodes.filter((n) => ids.has(n.id)) }
  }, [all, note, local, isWiki])
  const graph = useMemo(() => compute(around), [around])
  const matches = query
    ? graph.nodes.filter((n) => n.id.toLowerCase().includes(query.toLowerCase()))
    : []
  const focus = hover || matches[0]?.id || (!isWiki && !query ? note : '')
  const linked = new Set(
    around.edges.filter((e) => e.from === focus || e.to === focus).flatMap((e) => [e.from, e.to]),
  )
  const reset = () => {
    setZoom(1)
    setOffset([0, 0])
  }
  function pick(id) {
    setQuery('')
    setHover('')
    if (isWiki) openWiki(id)
    else select(id)
  }
  function changeZoom(delta) {
    setZoom((z) => Math.min(5, Math.max(0.5, z + delta)))
  }
  return (
    <div className="graph">
      <div className="graphHead">
        <div className="row">
          {['Notes', 'Wiki'].map((t) => (
            <button
              className={kind === t ? 'selected' : ''}
              key={t}
              onClick={() => {
                reset()
                setKind(t)
                setQuery('')
              }}
            >
              {t}
            </button>
          ))}
        </div>
        <small>
          {around.nodes.length} {isWiki ? 'topics' : 'notes'} · {around.edges.length} links
        </small>
      </div>
      <div className="graphStage">
        <div className="graphFind">
          <div className="search">
            <Search />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Find in graph"
              onKeyDown={(e) => {
                if (e.key === 'Enter' && matches.length) pick(matches[0].id)
                if (e.key === 'Escape') setQuery('')
              }}
            />
          </div>
          {query && (
            <div className="results">
              {matches.slice(0, 7).map((n) => (
                <button key={n.id} title={n.id} onClick={() => pick(n.id)}>
                  {n.title}
                </button>
              ))}
              {!matches.length && <small>No matches</small>}
            </div>
          )}
        </div>
        {note && !isWiki && (
          <button
            className={'localGraph ' + (local ? 'selected' : '')}
            onClick={() => {
              setLocal(!local)
              reset()
            }}
          >
            {local ? 'Show all' : 'Nearby only'}
          </button>
        )}
        {!graph.nodes.length ? (
          <div className="empty">
            <h2>{isWiki ? 'No wiki topics yet' : 'No notes yet'}</h2>
            <p>
              {isWiki
                ? 'Update the wiki from a reading to see its topics here.'
                : 'Create a note or choose your Obsidian vault.'}
            </p>
          </div>
        ) : (
          <svg
            className="map"
            viewBox="-420 -370 840 740"
            aria-label="Interactive knowledge graph"
            onWheel={(e) => changeZoom(e.deltaY < 0 ? 0.12 : -0.12)}
            onPointerDown={(e) => {
              if (e.target.closest('g[data-node]')) return
              drag.current = { x: e.clientX, y: e.clientY, offset }
              e.currentTarget.setPointerCapture(e.pointerId)
            }}
            onPointerMove={(e) => {
              if (!drag.current) return
              const d = drag.current,
                k = e.currentTarget.getScreenCTM().a
              setOffset([d.offset[0] + (e.clientX - d.x) / k, d.offset[1] + (e.clientY - d.y) / k])
            }}
            onLostPointerCapture={() => {
              drag.current = null
            }}
          >
            <g transform={'translate(' + offset.join(' ') + ') scale(' + zoom + ')'}>
              {graph.edges.map(({ source: s, target: t }, i) => (
                <line
                  key={i}
                  x1={s.x}
                  y1={s.y}
                  x2={t.x}
                  y2={t.y}
                  className={s.id === focus || t.id === focus ? 'active' : ''}
                />
              ))}
              {graph.nodes.map((n) => {
                const active = n.id === focus,
                  neighbor = linked.has(n.id)
                return (
                  <g
                    data-node={n.id}
                    key={n.id}
                    transform={'translate(' + n.x + ' ' + n.y + ')'}
                    role="button"
                    tabIndex={0}
                    aria-label={n.title}
                    className={active ? 'focused' : neighbor ? 'near' : ''}
                    onMouseEnter={() => setHover(n.id)}
                    onMouseLeave={() => setHover('')}
                    onClick={() => pick(n.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') pick(n.id)
                    }}
                  >
                    <title>
                      {n.title} · {n.count} links
                    </title>
                    <circle r={n.r + (active ? 4 : 0)} />
                  </g>
                )
              })}
              <g className="nodeLabels">
                {graph.nodes
                  .filter(
                    (n) =>
                      n.id === focus ||
                      graph.labels.has(n.id) ||
                      zoom > 2.4 ||
                      (linked.has(n.id) && linked.size < 8),
                  )
                  .sort((a, b) => Number(a.id === focus) - Number(b.id === focus))
                  .map((n) => {
                    const label = n.title.length > 20 ? n.title.slice(0, 19) + '…' : n.title
                    const x = Math.min(320, Math.max(-320, n.x))
                    return (
                      <text
                        key={n.id}
                        x={x}
                        y={n.y + n.r + 21}
                        className={n.id === focus ? 'currentLabel' : ''}
                        textAnchor="middle"
                        style={{ fontSize: Math.max(9, 16 / Math.sqrt(zoom)) }}
                      >
                        {label}
                      </text>
                    )
                  })}
              </g>
            </g>
          </svg>
        )}
        <div className="mapTools">
          {[
            ['Zoom out', Minus, () => changeZoom(-0.25)],
            ['Fit graph', Scan, reset],
            ['Zoom in', Plus, () => changeZoom(0.25)],
          ].map(([label, Icon, action]) => (
            <button title={label} key={label} onClick={action}>
              <Icon />
            </button>
          ))}
        </div>
      </div>
      <div className="graphFoot">
        {hover
          ? graph.nodes.find((n) => n.id === hover)?.title
          : 'Select a node to open it · Drag to pan · Scroll to zoom'}
        {!isWiki && data.skipped > 0 ? ' · ' + data.skipped + ' skipped' : ''}
      </div>
    </div>
  )
}
