import React, { useEffect, useRef, useState } from 'react'
import { Link2, FileUp, ArrowRight, ArrowLeft, X, Plus } from 'lucide-react'

export default function AddSource({ close, open }) {
  const ref = useRef(null)
  const [link, setLink] = useState('')
  const [item, setItem] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    ref.current.showModal()
    ref.current.querySelector('input')?.focus()
  }, [])
  const media = item && (item.embed || item.kind === 'Audio')
  async function run(fn) {
    setBusy(true)
    setError('')
    try {
      await fn()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  function submit(e) {
    e.preventDefault()
    run(async () => {
      if (!item) {
        setItem(await window.workspace.preview(link.trim()))
        return
      }
      await open('saveWeb', item)
    })
  }
  return (
    <dialog
      ref={ref}
      className="importDialog"
      onCancel={(e) => (busy ? e.preventDefault() : close())}
    >
      <form onSubmit={submit}>
        <div className="row">
          <Plus />
          <strong>{item ? 'Review source' : 'Add source'}</strong>
          <button type="button" aria-label="Close" disabled={busy} onClick={close}>
            <X />
          </button>
        </div>
        {!item ? (
          <>
            <p>Read or watch on the left. Your notes stay on the right.</p>
            <label>
              Paste a link
              <input
                type="url"
                placeholder="https://…"
                required
                autoFocus
                value={link}
                disabled={busy}
                onChange={(e) => setLink(e.target.value)}
              />
            </label>
            <small>
              Articles, blogs, X posts, YouTube, Spotify episodes and direct audio links
            </small>
            <button className="primary wide" disabled={!link.trim() || busy}>
              <Link2 />
              {busy ? 'Opening…' : 'Preview link'}
              <ArrowRight />
            </button>
            <div className="or">or</div>
            <button
              type="button"
              className="upload"
              disabled={busy}
              onClick={() => run(() => open('import'))}
            >
              <FileUp />
              <span>
                Choose a file<small>PDF, Markdown or plain text · up to 50 MB</small>
              </span>
            </button>
            <small className="privacy">
              Link previews contact the source site. Nothing goes to an AI when you add a source.
            </small>
          </>
        ) : (
          <>
            <small className="origin">
              {item.kind} · {new URL(item.url).hostname}
            </small>
            <label>
              Library title
              <input
                required
                value={item.title}
                onChange={(e) => setItem({ ...item, title: e.target.value })}
              />
            </label>
            <label>
              {media ? 'Transcript (optional)' : 'Source text'}
              <textarea
                rows={media ? 5 : 9}
                maxLength={500000}
                value={item.text}
                placeholder={
                  media
                    ? 'Paste a transcript to use this source in the wiki.'
                    : 'Paste the original text here if the site blocks previews.'
                }
                onChange={(e) => setItem({ ...item, text: e.target.value })}
              />
            </label>
            <p>
              {media
                ? 'Load the player in the reading pane. Some publishers restrict playback.'
                : item.text.trim()
                  ? item.kind === 'X post'
                    ? 'X may shorten long posts or omit threads. Check the text against the original.'
                    : 'Check the excerpt for omissions. Only this text and the link will be saved.'
                  : 'No text captured. Paste the source above or save the link for notes.'}
            </p>
            <div className="row">
              <button
                type="button"
                onClick={() => {
                  setItem(null)
                  setError('')
                }}
                disabled={busy}
              >
                <ArrowLeft />
                Back
              </button>
              <button className="primary" disabled={busy || !item.title.trim()}>
                {item.text.trim() || media ? 'Add to library' : 'Save link'}
                <ArrowRight />
              </button>
            </div>
          </>
        )}
        {error && (
          <div className="error" role="alert">
            {error}
          </div>
        )}
      </form>
    </dialog>
  )
}
