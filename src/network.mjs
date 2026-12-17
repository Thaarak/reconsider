import { forceSimulation, forceLink, forceManyBody, forceCollide, forceX, forceY } from 'd3-force'

export const defaults = {
  orphans: true,
  unresolved: true,
  arrows: false,
  size: 1,
  line: 1,
  labels: 1,
  length: 250,
  repel: 10,
  attraction: 1,
  center: 0.52,
  filter: '',
  groups: [],
}
export function network(data, { orphans, unresolved, filter }, local, depth = 1) {
  const nodes = new Map(data.nodes.map((n) => [n.id, n]))
  const edges = data.edges.slice()
  if (unresolved) {
    for (const { from, target } of data.unresolved || []) {
      const id = '?/' + target.toLowerCase()
      nodes.set(id, { id, title: target, missing: true })
      edges.push({ from, to: id })
    }
  }
  const include = filter
    .toLowerCase()
    .trim()
    .replace(/^path:/, '')
  for (const id of nodes.keys()) if (!id.toLowerCase().includes(include)) nodes.delete(id)
  const visible = edges.filter((e) => nodes.has(e.from) && nodes.has(e.to))
  if (local) {
    let seen = new Set([local])
    for (let i = 0; i < depth; i++) {
      const near = visible.filter((e) => seen.has(e.from) || seen.has(e.to))
      seen = new Set([...seen, ...near.flatMap((e) => [e.from, e.to])])
    }
    for (const id of nodes.keys()) if (!seen.has(id)) nodes.delete(id)
  }
  const links = new Map()
  const incoming = new Map(),
    neighbors = new Map()
  for (const { from, to } of visible) {
    if (!nodes.has(from) || !nodes.has(to) || from === to) continue
    for (const [a, b] of [
      [from, to],
      [to, from],
    ]) {
      if (!neighbors.has(a)) neighbors.set(a, new Set())
      neighbors.get(a).add(b)
    }
    if (!incoming.has(to)) incoming.set(to, new Set())
    incoming.get(to).add(from)
    const other = links.get(JSON.stringify([to, from]))
    if (other) other.both = true
    else links.set(JSON.stringify([from, to]), { from, to })
  }
  const result = []
  for (const node of nodes.values()) {
    const count = neighbors.get(node.id)?.size || 0
    if (!orphans && !count && node.id !== local) continue
    const cites = incoming.get(node.id)?.size || 0
    result.push({ ...node, count, cites, r: 3.2 + 1.04 * Math.sqrt(cites) })
  }
  return { nodes: result, edges: [...links.values()], neighbors }
}

export function layout(data, { length, repel, center, attraction }, width, height) {
  const nodes = data.nodes.map((n) => ({ ...n }))
  if (!nodes.length) return { nodes, edges: [] }
  const edges = data.edges.map((e) => ({ source: e.from, target: e.to, both: e.both }))
  const sim = forceSimulation(nodes)
    .stop()
    .force(
      'links',
      forceLink(edges)
        .id((n) => n.id)
        .distance(length * 0.36)
        .strength((e) => (0.44 * attraction) / Math.min(e.source.count, e.target.count)),
    )
    .force('x', forceX(0).strength(0.066 * center))
    .force('y', forceY(0).strength((0.066 * center * width) / height))
    .force('charge', forceManyBody().strength(-27 * repel))
    .force(
      'collisions',
      forceCollide((n) => n.r + 8),
    )
  sim.tick(nodes.length > 500 ? 65 : 145)
  const bounds = (key) => [
    Math.min(...nodes.map((n) => n[key])),
    Math.max(...nodes.map((n) => n[key])),
  ]
  const [x0, x1] = bounds('x'),
    [y0, y1] = bounds('y')
  const scale = Math.max(
    0.05,
    Math.min(2.1, (width - 105) / Math.max(1, x1 - x0), (height - 100) / Math.max(1, y1 - y0)),
  )
  for (const n of nodes) {
    n.x = (n.x - (x0 + x1) / 2) * scale
    n.y = (n.y - (y0 + y1) / 2) * scale
  }
  return { nodes, edges }
}
