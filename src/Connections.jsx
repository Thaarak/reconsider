import React, { useState, useEffect, useRef } from 'react'
import { X, ArrowUpRight, ArrowLeft, Check, Waypoints } from 'lucide-react'
import { extractPdf } from './Reader.jsx'
const api = window.workspace

export default function Connections({ root, source, visit, topic, close, saved, dirty }) {
  const ref = useRef()
  const [info, setInfo] = useState(null)
  const [error, setError] = useState('')
  const [skip, setSkip] = useState([])
  const [prior, setPrior] = useState(null)
  const [fresh, setFresh] = useState('')
  const [reveal, setReveal] = useState(false)
  const [decision, setDecision] = useState('')
  const [reason, setReason] = useState('')
  const [working, setWorking] = useState(false)
  const [done, setDone] = useState(false)
  const { name } = source
  useEffect(() => {
    ref.current.showModal()
    let live = true
    async function load() {
      const pdf = source.pdf ? await extractPdf(source.body) : null
      const data = await api.connections(root, name, pdf)
      if (live) setInfo({ ...data, pdf })
    }
    load().catch((e) => setError(e.message))
    return () => {
      live = false
      dirty.current = false
    }
  }, [])
  dirty.current = !!(fresh || reason) && !done
  function exit(action) {
    if (working || (dirty.current && !window.confirm('Discard your unsaved response?'))) return
    action()
  }
  async function save() {
    setWorking(true)
    setError('')
    try {
      await api.saveReview(root, {
        name,
        hash: info.hash,
        pdf: info.pdf,
        file: prior.file,
        version: prior.version,
        fresh,
        decision,
        reason,
      })
      setDone(true)
      saved()
    } catch (e) {
      setError(e.message)
    } finally {
      setWorking(false)
    }
  }
  function passage(match) {
    return (
      <div className="passage">
        <small>
          {name}
          {source.pdf ? ' · p. ' + match.page : ''}
        </small>
        <blockquote>{match.quote}</blockquote>
      </div>
    )
  }
  const topics = info?.topics.filter((t) => !skip.includes(t)) || []
  const positions = info?.positions.filter((p) => !skip.includes(p)) || []
  return (
    <dialog
      className="connections"
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        exit(close)
      }}
    >
      <div className="row">
        <Waypoints />
        <strong>{prior ? 'Revisit a position' : 'Connections'}</strong>
        <button title="Close connections" onClick={() => exit(close)}>
          <X />
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {!info && !error && <p>Checking earlier passages in this vault…</p>}
      {info && !prior && (
        <>
          <p>
            These passages use some of the same words. Decide whether they make the same point. This
            comparison stays on your device.
          </p>
          {!topics.length && !positions.length && (
            <div className="noConnections">
              <strong>No close matches</strong>
              <p>
                Try another reading after adding a source to your wiki or recording what could
                change your mind. A different wording can hide a connection.
              </p>
            </div>
          )}
          {!!topics.length && <h3>From your wiki</h3>}
          {topics.map((t) => (
            <section key={t.ref}>
              <div className="row">
                <button className="topicLink" onClick={() => topic(t.topic)}>
                  {t.topic}
                  <ArrowUpRight />
                </button>
                <button onClick={() => setSkip([...skip, t])}>Dismiss</button>
              </div>
              {passage(t.match)}
              <div className="earlier">
                <button onClick={() => visit(t)}>
                  {t.name}
                  {t.name.toLowerCase().endsWith('.pdf') ? ' · p. ' + t.page : ''}
                  <ArrowUpRight />
                </button>
                <blockquote>{t.text}</blockquote>
              </div>
              <small>Shared words · {t.match.shared.join(', ')}</small>
            </section>
          ))}
          {!!positions.length && <h3>Questions you left open</h3>}
          {positions.map((p) => (
            <section key={p.file}>
              <small>Position from {p.date.slice(0, 10)} · Earlier view hidden</small>
              {passage(p.match)}
              <div className="row">
                <button className="soft revisit" onClick={() => setPrior(p)}>
                  Try a fresh response
                </button>
                <button onClick={() => setSkip([...skip, p])}>Dismiss</button>
              </div>
            </section>
          ))}
          {!!skip.length && <button onClick={() => setSkip([])}>Restore dismissed matches</button>}
        </>
      )}
      {prior && (
        <>
          {passage(prior.match)}
          <label>
            What do you think this evidence tells you?
            <textarea
              rows={3}
              maxLength={12000}
              readOnly={reveal}
              value={fresh}
              onChange={(e) => setFresh(e.target.value)}
            />
          </label>
          {!reveal ? (
            <div className="row">
              <button
                onClick={() =>
                  exit(() => {
                    setFresh('')
                    setPrior(null)
                  })
                }
              >
                <ArrowLeft />
                Back
              </button>
              <button
                className="primary revealPrior"
                disabled={!fresh.trim()}
                onClick={() => setReveal(true)}
              >
                Reveal earlier view
              </button>
            </div>
          ) : (
            <>
              <div className="earlier">
                <small>
                  {prior.date.slice(0, 10)} · {prior.name}
                </small>
                <h4>What I thought</h4>
                <p>{prior.claim}</p>
                {prior.reason && <p>{prior.reason}</p>}
                <h4>What would change my mind</h4>
                <p>{prior.test}</p>
                <small>Shared words · {prior.match.shared.join(', ')}</small>
              </div>
              <div className="row decisions">
                {['Keep', 'Qualify', 'Revise'].map((t) => (
                  <button
                    key={t}
                    disabled={working || done}
                    className={decision === t ? 'selected' : ''}
                    onClick={() => setDecision(t)}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <label>
                Where do you stand now, and why?
                <textarea
                  rows={3}
                  maxLength={12000}
                  value={reason}
                  readOnly={working || done}
                  onChange={(e) => setReason(e.target.value)}
                />
              </label>
              {done ? (
                <div role="status" className="row">
                  <Check />
                  Saved in Positions. Your earlier view is unchanged.
                  <button className="soft" onClick={close}>
                    Done
                  </button>
                </div>
              ) : (
                <button
                  className="primary saveReview"
                  disabled={!decision || !reason.trim() || working}
                  onClick={save}
                >
                  Save dated review
                </button>
              )}
            </>
          )}
        </>
      )}
    </dialog>
  )
}
