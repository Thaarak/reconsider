import React, { useEffect, useState, useRef } from 'react'
import { GraduationCap, ArrowRight, Eye, Save, X, Check, MessagesSquare } from 'lucide-react'
import { AgentSetup, Handoff } from './Wiki.jsx'
import { extractPdf } from './Reader.jsx'
const api = window.workspace
const questions = [
  'Explain the main idea in your own words. What evidence supports it?',
  'What is one alternative explanation? What would distinguish the two?',
  'Where could you apply this idea in a new situation? Give an example.',
]
const modes = ['Devil’s advocate', 'Socratic questions', 'Peer review']

export default function Practice({ source, root, ask, close, visit }) {
  const ref = useRef(null),
    pdf = useRef(null),
    end = useRef(null)
  const [mode, setMode] = useState(ask ? 'Ask wiki' : 'Recall')
  const [recall, setRecall] = useState('')
  const [q, setQ] = useState(0)
  const [pages, setPages] = useState([])
  const [search, setSearch] = useState('')
  const [rating, setRating] = useState('')
  const [input, setInput] = useState('')
  const [turns, setTurns] = useState([])
  const [includeWiki, setInclude] = useState(false)
  const [provider, setProvider] = useState('MCP')
  const [info, setInfo] = useState(null)
  const [model, setModel] = useState('')
  const [key, setKey] = useState('')
  const [error, setError] = useState('')
  const [waiting, setWaiting] = useState(false)
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)

  const remembering = mode === 'Recall'
  const hasDraft = (recall || turns.length) && !saved
  const name = ask ? null : source.name
  const evidence = pages.flatMap((p) =>
    p.text.split(/(?<=\.)\s+(?=[A-Z])/).map((text) => ({ text, page: p.page })),
  )
  const matched = search
    ? evidence.filter((p) => p.text.toLowerCase().includes(search.toLowerCase()))
    : pages
  function finish(reply) {
    setTurns((old) => [
      ...old,
      { speaker: 'Reader', text: input },
      {
        speaker: 'Tutor',
        text: reply.message,
        citations: reply.citations,
        insufficient: reply.insufficient,
      },
    ])
    setInput('')
    setWaiting(false)
    setSaved(false)
  }
  useEffect(() => {
    ref.current.showModal()
    api
      .connection()
      .then(setInfo)
      .catch((e) => setError(e.message))
  }, [])
  useEffect(
    () =>
      api.onStudy((event) => {
        if (event === 'expired') {
          setError('Sharing expired. Send again to retry.')
          setWaiting(false)
        } else finish(event.reply)
      }),
    [input],
  )
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest' })
  }, [turns, waiting])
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
  async function material() {
    if (!ask && source.pdf && !pdf.current) pdf.current = await extractPdf(source.body)
    return pdf.current
  }
  async function dismiss(action = close) {
    if (busy) return
    if (
      (hasDraft || input || waiting) &&
      !window.confirm(
        'Leave this session? Unsaved responses will be lost and any active study share will stop.',
      )
    )
      return
    if (waiting) await api.stopSharing()
    action()
  }
  async function submit() {
    const result = await api.study(
      root,
      { mode, name, pdf: await material(), input, history: turns.slice(-6), includeWiki },
      provider === 'MCP' ? { provider } : { provider, key, model },
    )
    if (result.sharing) setWaiting(true)
    else finish(result.reply)
  }
  function save() {
    run(async () => {
      await api.savePractice(root, {
        name,
        mode,
        recall: recall ? questions[q] + '\n\n' + recall : '',
        rating,
        turns,
      })
      setSaved(true)
    })
  }
  return (
    <dialog
      ref={ref}
      className={'practice ' + (remembering && !pages.length ? 'hiddenReading' : '')}
      onCancel={(e) => {
        e.preventDefault()
        dismiss()
      }}
    >
      <div className="row practiceTitle">
        <GraduationCap />
        <strong>{ask ? 'Ask wiki' : 'Practice'}</strong>
        <button aria-label="Close practice" onClick={() => dismiss()} disabled={busy}>
          <X />
        </button>
      </div>
      <small>{name || 'Use evidence across your wiki'}</small>
      {!ask && (
        <div className="row practiceModes">
          {['Recall', ...modes].map((m) => (
            <button
              key={m}
              disabled={busy || waiting}
              onClick={() => {
                setMode(m)
                setError('')
              }}
              className={mode === m ? 'selected' : ''}
            >
              {m}
            </button>
          ))}
        </div>
      )}
      {remembering ? (
        <section>
          <h2>{questions[q]}</h2>
          <textarea
            aria-label="Recall answer"
            maxLength={8000}
            placeholder="Try it from memory before revealing the reading…"
            rows="5"
            value={recall}
            onChange={(e) => {
              setRecall(e.target.value)
              setSaved(false)
            }}
          />
          {!pages.length ? (
            <div className="row actions">
              <button onClick={() => setQ((q + 1) % questions.length)} disabled={!!recall}>
                Another question
              </button>
              <button
                className="primary reveal"
                disabled={!recall.trim() || busy}
                onClick={() =>
                  run(async () => setPages(await api.recall(root, name, await material())))
                }
              >
                <Eye />
                Reveal source
              </button>
            </div>
          ) : (
            <>
              <div className="row compare">
                <strong>Check your explanation</strong>
                <input
                  type="search"
                  placeholder="Find a passage"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <div className="recallText">
                {matched.map((p, i) => (
                  <p key={i}>
                    {source.pdf && <b>p. {p.page} · </b>}
                    {p.text}
                  </p>
                ))}
                {!matched.length && <small>No matching passages</small>}
              </div>
              <div className="row rate">
                {['Missed it', 'Partly there', 'Got it'].map((r) => (
                  <button
                    className={rating === r ? 'selected' : ''}
                    key={r}
                    onClick={() => {
                      setRating(r)
                      setSaved(false)
                    }}
                  >
                    {r}
                  </button>
                ))}
                <button
                  className="soft"
                  onClick={() => {
                    setMode(modes[0])
                    setInput(recall.slice(0, 8000))
                  }}
                >
                  Challenge this <ArrowRight />
                </button>
              </div>
            </>
          )}
        </section>
      ) : (
        <>
          {!turns.length && (
            <h2>
              {ask
                ? 'What do you want to understand?'
                : mode === modes[0]
                  ? 'What claim are you willing to defend?'
                  : mode === modes[1]
                    ? 'Which idea do you want to think through?'
                    : 'How did you reach your conclusion?'}
            </h2>
          )}
          {!!turns.length && (
            <div className="discussion">
              {turns.map((t, i) => (
                <div className="turn" key={i}>
                  <small>{t.speaker}</small>
                  <p>{t.text}</p>
                  {t.insufficient && <small>Limited evidence</small>}
                  {t.citations?.map((c, j) => (
                    <blockquote key={j}>
                      “{c.quote}”
                      <button onClick={() => dismiss(() => visit(c))}>
                        {c.topic ? c.topic + ' · ' : ''}
                        {c.name}
                        {c.name.toLowerCase().endsWith('.pdf') ? ' · p. ' + c.page : ''}
                        <ArrowRight />
                      </button>
                    </blockquote>
                  ))}
                </div>
              ))}
              <div ref={end} />
            </div>
          )}
          {waiting ? (
            <>
              <p>Sharing ends after one reply, 30 minutes, or when you stop.</p>
              <Handoff info={info} study />
              <button
                onClick={async () => {
                  await api.stopSharing()
                  setWaiting(false)
                }}
              >
                Stop sharing
              </button>
            </>
          ) : (
            <>
              <textarea
                readOnly={busy}
                rows={turns.length ? 2 : 4}
                aria-label="Your turn"
                value={input}
                maxLength={8000}
                onChange={(e) => setInput(e.target.value)}
                placeholder={
                  turns.length
                    ? 'Respond, request evidence or revise your view…'
                    : ask
                      ? 'What do my sources agree on? Where do they disagree?'
                      : 'State your view and the reasons behind it…'
                }
              />
              <div className="row route">
                <select
                  aria-label="Connection"
                  value={provider}
                  onChange={(e) => {
                    setProvider(e.target.value)
                    setModel('')
                    setKey('')
                  }}
                >
                  <option value="MCP">Existing agent · MCP</option>
                  {['OpenAI', 'Anthropic', 'Gemini'].map((p) => (
                    <option key={p} value={p}>
                      {p} API
                    </option>
                  ))}
                </select>
                {!ask && (
                  <label>
                    <input
                      type="checkbox"
                      checked={includeWiki}
                      onChange={(e) => setInclude(e.target.checked)}
                    />{' '}
                    Include wiki
                  </label>
                )}
                <button
                  className="primary sendTurn"
                  disabled={busy || !input.trim() || (provider !== 'MCP' && (!key || !model))}
                  onClick={() => run(submit)}
                >
                  <MessagesSquare />
                  {busy ? 'Preparing…' : provider === 'MCP' ? 'Share turn' : 'Send'}
                </button>
              </div>
              {provider === 'MCP' && info && info.status !== 'configured' && (
                <AgentSetup onStatus={setInfo} />
              )}
              {provider !== 'MCP' && (
                <div className="row">
                  <input
                    placeholder="Model ID"
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                  />
                  <input
                    type="password"
                    placeholder="API key for this session"
                    value={key}
                    onChange={(e) => setKey(e.target.value)}
                  />
                </div>
              )}
              <small className="scope">
                Shares your message, up to six recent turns and{' '}
                {ask
                  ? 'wiki evidence'
                  : includeWiki
                    ? 'reading and wiki excerpts'
                    : 'excerpts from this reading'}
                .{' '}
                {provider === 'MCP' && (ask || includeWiki)
                  ? 'Your agent can search all cited wiki excerpts during this turn. '
                  : ''}
                Personal notes stay out of the request.
              </small>
            </>
          )}
        </>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="row practiceFoot">
        <small>{saved ? 'Saved in Reconsider/Practice' : 'Only saved when you choose.'}</small>
        <button className="soft" disabled={busy || !hasDraft || waiting} onClick={save}>
          {saved ? <Check /> : <Save />}
          {saved ? 'Saved' : 'Save session'}
        </button>
      </div>
    </dialog>
  )
}
