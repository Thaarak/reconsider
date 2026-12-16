import React, { useEffect, useRef, useState } from 'react'
import { ExternalLink, Play, ChevronLeft, ChevronRight, Minus, Plus } from 'lucide-react'
import * as pdfjs from 'pdfjs-dist'
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
pdfjs.GlobalWorkerOptions.workerSrc = worker

function PdfPage({ body, page, setPage }) {
  const host = useRef(null)
  const [doc, setDoc] = useState(null)
  const [error, setError] = useState('')
  const [width, setWidth] = useState(0)
  const [zoom, setZoom] = useState(1)
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(host.current)
    const task = pdfjs.getDocument({ data: new Uint8Array(body), isEvalSupported: false })
    task.promise.then(setDoc).catch((e) => setError(e.message))
    return () => {
      observer.disconnect()
      task.destroy()
    }
  }, [body])
  useEffect(() => {
    if (!doc || !width) return
    let active = true
    let render
    const frame = host.current
    frame.replaceChildren()
    setError('')
    doc
      .getPage(page)
      .then((pdfPage) => {
        if (!active) return
        const scale = Math.min((width * zoom) / pdfPage.getViewport({ scale: 1 }).width, 5)
        const viewport = pdfPage.getViewport({ scale })
        const ratio = Math.min(2, window.devicePixelRatio)
        const canvas = document.createElement('canvas')
        canvas.width = Math.ceil(viewport.width * ratio)
        canvas.height = Math.ceil(viewport.height * ratio)
        canvas.style.width = viewport.width + 'px'
        canvas.setAttribute('aria-label', 'Page ' + page)
        frame.append(canvas)
        frame.scrollTo(0, 0)
        render = pdfPage.render({ canvas, viewport, transform: [ratio, 0, 0, ratio, 0, 0] })
        return render.promise
      })
      .catch((e) => {
        if (active) setError(e.message)
      })
    return () => {
      active = false
      render?.cancel()
    }
  }, [doc, page, width, zoom])
  return (
    <div className="pdf">
      <div className="pageBar">
        <button aria-label="Previous page" disabled={page <= 1} onClick={() => setPage(page - 1)}>
          <ChevronLeft />
        </button>
        {doc ? page + ' / ' + doc.numPages : 'PDF'}
        <button
          aria-label="Next page"
          disabled={!doc || page >= doc.numPages}
          onClick={() => setPage(page + 1)}
        >
          <ChevronRight />
        </button>
        <button aria-label="Zoom out" disabled={zoom <= 1} onClick={() => setZoom(zoom - 0.25)}>
          <Minus />
        </button>
        {Math.round(zoom * 100)}%
        <button aria-label="Zoom in" disabled={zoom >= 3} onClick={() => setZoom(zoom + 0.25)}>
          <Plus />
        </button>
      </div>
      {error && <p className="error">PDF viewer · {error}</p>}
      <div ref={host} className="canvasBox" />
    </div>
  )
}

function StudyFigure({ lines }) {
  const values = lines.split('\n').map((line) => line.split(/\s{2,}/))
  return (
    <figure>
      <figcaption>First song before sunrise</figcaption>
      {values.map(([area, time]) => (
        <div className="bar" key={area}>
          <span>{area}</span>
          <i style={{ width: Math.min(100, parseInt(time) * 2.3) + '%' }} />
          <b>{time}</b>
        </div>
      ))}
      <small>18 recording sites · 21 mornings</small>
    </figure>
  )
}

export default function Reader({ source, sample, page, setPage }) {
  const [playing, setPlaying] = useState(false)
  const [error, setError] = useState('')
  const web = source.web
  const media = web && (web.embed || web.kind === 'Audio')
  if (source.pdf) return <PdfPage body={source.body} page={page} setPage={setPage} />
  const blocks = (web ? web.text : source.body).trim().split(/\r?\n\s*\r?\n/)
  return (
    <div className="paperScroll">
      {web && (
        <div className="siteLine">
          <span>{new URL(web.url).hostname}</span>
          <button
            title={web.url}
            onClick={() => window.workspace.original(source.name).catch((e) => setError(e.message))}
          >
            Open original <ExternalLink />
          </button>
        </div>
      )}
      {error && <p className="error">{error}</p>}
      {media && (
        <div className="player">
          {!playing ? (
            <button onClick={() => setPlaying(true)}>
              <Play />
              Load {web.kind === 'Audio' ? 'audio' : web.kind} player
            </button>
          ) : web.embed ? (
            <iframe
              title={web.title}
              sandbox="allow-scripts allow-same-origin allow-presentation"
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              className={web.kind === 'Spotify' ? 'podcast' : ''}
              src={web.embed}
            />
          ) : (
            <audio
              controls
              preload="metadata"
              src={web.url}
              onError={() => setError('Unable to play audio here. Try Open original.')}
            />
          )}
        </div>
      )}
      <article>
        {web && <h1>{web.title}</h1>}
        {media && web.text && <h2>Transcript</h2>}
        {web && !web.text && (
          <p>
            {media
              ? 'No transcript saved.'
              : 'No readable text saved. Use Open original to view the page.'}
          </p>
        )}
        {blocks.map((block, index) => {
          if (sample && /^Woodland  12 min/.test(block))
            return <StudyFigure lines={block} key={index} />
          if (sample && block.startsWith('A fictional'))
            return (
              <div className="byline" key={index}>
                {block}
              </div>
            )
          if (/^# [^\n]+$/.test(block)) return <h1 key={index}>{block.slice(2)}</h1>
          if (/^## [^\n]+$/.test(block)) return <h2 key={index}>{block.slice(3)}</h2>
          return <p key={index}>{block}</p>
        })}
        {!source.body.trim() && <p>This document is empty.</p>}
      </article>
    </div>
  )
}
