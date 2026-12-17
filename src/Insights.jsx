import React, { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Search,
  Waypoints,
  X,
} from 'lucide-react'
import { CopyButton, Handoff } from './Wiki.jsx'
import { extractPdf } from './Reader.jsx'
import './insights.css'

const api = window.workspace
const prompts = [
  [
    'Compare findings',
    'What does each passage establish? Compare the evidence and explain what remains uncertain.',
  ],
  [
    'Look for disagreement',
    'Do these passages disagree, or could different methods, definitions or circumstances explain the difference?',
  ],
  [
    'Revisit my thinking',
    'Which of my earlier assumptions still hold? What evidence would change the conclusion?',
  ],
]
const label = (item) =>
  item.type === 'note'
    ? 'Personal note'
    : /\.pdf$/i.test(item.name)
      ? 'PDF · p. ' + item.page
      : 'Reading'
function Compare({ root, batch, items, close, dirty, visit, reportReply, initial }) {
  const dialog = useRef()
  const [question, setQuestion] = useState(initial?.question || prompts[0][1])
  const [provider, setProvider] = useState('MCP')
  const [model, setModel] = useState('')
  const [key, setKey] = useState('')
  const [info, setInfo] = useState()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [waiting, setWaiting] = useState(false)
  const [reply, setReply] = useState(initial?.reply)
  const request = useRef(null)
  function finish(reply) {
    setWaiting(false)
    setReply(reply)
    reportReply({ reply, question: request.current })
    dialog.current.scrollTo(0, 0)
  }
  useEffect(() => {
    dialog.current.showModal()
    api
      .connection()
      .then(setInfo)
      .catch((e) => setError(e.message))
    return api.onStudy((event) => {
      if (event === 'expired') {
        setError('Sharing expired. Review the passages and try again.')
        setWaiting(false)
      } else finish(event.reply)
    })
  }, [])
  useEffect(() => {
    dirty.current = waiting || busy || (!reply && !prompts.some(([, text]) => text === question))
    return () => {
      dirty.current = false
    }
  }, [dirty, waiting, busy, reply, question])
  async function dismiss() {
    if (busy) return
    try {
      if (waiting) await api.stopSharing()
      close()
    } catch (e) {
      setError(e.message)
    }
  }
  async function send() {
    setBusy(true)
    setError('')
    request.current = question.trim()
    try {
      const result = await api.study(
        root,
        { mode: 'Compare', batch, keys: items.map((i) => i.key), input: request.current },
        provider === 'MCP' ? { provider } : { provider, key, model: model.trim() },
      )
      if (result.sharing) setWaiting(true)
      else finish(result.reply)
      dialog.current.scrollTo(0, 0)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
      setKey('')
    }
  }
  return (
    <dialog
      className="comparison"
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault()
        dismiss()
      }}
    >
      <div className="row">
        <Waypoints />
        <strong>
          {reply ? 'Agent interpretation' : waiting ? 'Waiting for your agent' : 'Compare passages'}
        </strong>
        <button
          disabled={busy}
          aria-label={waiting ? 'Stop sharing and close' : 'Close comparison'}
          onClick={dismiss}
        >
          <X />
        </button>
      </div>
      {reply ? (
        <div className="agentAnswer">
          <p>{question}</p>
          {reply.insufficient && <strong>Insufficient evidence</strong>}
          <div className="answerBody">{reply.message}</div>
          {reply.citations.length > 0 && (
            <small>These quotes match the selected text. Check the reasoning against them.</small>
          )}
          {reply.citations.map((c, i) => (
            <section key={i}>
              <strong>
                [{c.ref}] {label(c)}
              </strong>
              <blockquote>{c.quote}</blockquote>
              <button
                className="soft"
                onClick={() => {
                  close()
                  visit(c)
                }}
              >
                {c.name}
                <ArrowRight />
              </button>
            </section>
          ))}
          <div className="row">
            <button onClick={() => setReply(null)}>Ask another question</button>
            <CopyButton
              value={[
                question,
                reply.message,
                ...reply.citations.map((c) => '[' + c.ref + '] ' + c.name + ' · ' + c.quote),
              ].join('\n\n')}
            />
          </div>
        </div>
      ) : waiting ? (
        <>
          <p>
            Your agent can read the selected passages for this turn. Sharing ends after one accepted
            response or 30 minutes.
          </p>
          <Handoff info={info} study />
          <button onClick={dismiss} className="soft">
            Stop sharing
          </button>
        </>
      ) : (
        <>
          <p>
            Only the question and these labeled excerpts go to your agent. File names stay local.
            Review the text for personal details before sharing.
          </p>
          <div className="outgoing">
            {items.map((item, i) => (
              <section key={item.key}>
                <strong>
                  [e{i + 1}] {item.type === 'note' ? 'Personal note' : 'Reading'}
                </strong>
                <blockquote>{item.text}</blockquote>
              </section>
            ))}
          </div>
          <div className="promptChoices">
            {prompts.map(([title, text]) => (
              <button
                disabled={busy}
                key={title}
                className={text === question ? 'selected' : ''}
                onClick={() => setQuestion(text)}
              >
                {title}
              </button>
            ))}
          </div>
          <label className="question">
            Question
            <textarea
              rows={3}
              disabled={busy}
              value={question}
              maxLength={1200}
              onChange={(e) => setQuestion(e.target.value)}
            />
          </label>
          <select
            aria-label="Connection"
            value={provider}
            disabled={busy}
            onChange={(e) => {
              setProvider(e.target.value)
              setKey('')
              setModel('')
            }}
          >
            <option value="MCP">Existing agent · MCP</option>
            {['OpenAI', 'Anthropic', 'Gemini'].map((p) => (
              <option key={p} value={p}>
                {p} API
              </option>
            ))}
          </select>
          {provider === 'MCP' ? (
            info &&
            info.status !== 'configured' && (
              <small>
                Connect your agent under Agent connection in the sidebar before sharing.
              </small>
            )
          ) : (
            <>
              <input
                aria-label="Model"
                disabled={busy}
                placeholder="Model ID"
                value={model}
                onChange={(e) => setModel(e.target.value)}
              />
              <input
                type="password"
                aria-label="API key"
                disabled={busy}
                autoComplete="off"
                placeholder="API key for this request"
                value={key}
                onChange={(e) => setKey(e.target.value)}
              />
              <small>Your provider may charge for this request.</small>
            </>
          )}
          <button
            className="primary sendComparison"
            disabled={busy || !question.trim() || (provider !== 'MCP' && (!key || !model.trim()))}
            onClick={send}
          >
            {busy ? 'Preparing…' : provider === 'MCP' ? 'Share with agent' : 'Send to ' + provider}
            <ArrowRight />
          </button>
        </>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </dialog>
  )
}

export default function Insights({
  vault,
  source,
  focusText,
  active,
  openNote,
  read,
  openWiki,
  review,
  shared,
  onCount,
  dirty,
}) {
  const root = vault.folder
  const [input, setInput] = useState(focusText)
  const [search, setSearch] = useState({ query: focusText, personal: true })
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [chosen, setChosen] = useState([])
  const [anchor, setAnchor] = useState(0)
  const [loading, setLoading] = useState('')
  const [compare, setCompare] = useState(false)
  const [answer, setAnswer] = useState(null)
  const scroll = useRef()
  const cachedPdf = useRef(null)
  // A new reading can mount under a background tab. Defer PDF extraction until opened.
  const [opened, setOpened] = useState(active)
  useEffect(() => {
    if (active) setOpened(true)
  }, [active])
  const pending = data?.pending.filter((n) => n !== source?.name) || []
  useEffect(() => {
    if (!opened) return
    let live = true
    async function load() {
      const { query, personal, pdfs = [] } = search
      setLoading('Looking for related passages…')
      setError('')
      setData(null)
      setAnswer(null)
      let failed = 0
      for (const name of [
        ...(source?.pdf && source !== cachedPdf.current ? [source.name] : []),
        ...pdfs,
      ]) {
        if (!live) return
        setLoading('Reading ' + name + '…')
        try {
          const body = name === source?.name ? source.body : await api.pdfBody(root, name)
          const result = await extractPdf(body)
          if (!live) return
          await api.indexPdf(root, name, result)
          if (name === source?.name) cachedPdf.current = source
        } catch (e) {
          failed++
          if (live) setError(e.message)
        }
      }
      if (!live) return
      const result = await api.discover(root, {
        name: source?.name,
        query,
        personal,
        selection: !!focusText && focusText === query,
      })
      if (!live) return
      if (failed > 1)
        setError(failed + ' PDFs could not be read. Try shorter PDFs with selectable text.')
      setData(result)
      setAnchor(0)
      setChosen(result.anchors.length ? [result.anchors[0].key] : [])
      if (!query) onCount(result.results.length)
      scroll.current?.scrollTo(0, 0)
    }
    load()
      .catch((e) => {
        if (live) setError(e.message)
      })
      .finally(() => {
        if (live) setLoading('')
      })
    return () => {
      live = false
    }
  }, [root, source, search, opened])
  const items = data ? [...data.anchors, ...data.results].filter((r) => chosen.includes(r.key)) : []
  function visit(item) {
    if (item.type === 'note') openNote(item.name)
    else read(item.name, item.page, item.text || item.quote)
  }
  function advance(step) {
    const i = anchor + step
    const key = data.anchors[anchor].key
    setChosen(chosen.map((k) => (k === key ? data.anchors[i].key : k)))
    setAnchor(i)
    setAnswer(null)
  }
  function excerpt(item, current = false) {
    const checked = chosen.includes(item.key)
    return (
      <div className={'excerpt ' + (checked ? 'included' : '')} key={item.key}>
        <label title={item.name}>
          <input
            type="checkbox"
            checked={checked}
            disabled={!checked && items.length >= 5}
            onChange={() => {
              setAnswer(null)
              setChosen(checked ? chosen.filter((k) => k !== item.key) : [...chosen, item.key])
            }}
          />
          <strong>{item.title}</strong>
        </label>
        <p>{item.text}</p>
        {!current && (
          <small>
            {item.linked ? 'Linked note · ' : ''}
            {item.matched?.join(' · ')}
            {item.modified ? ' · Edited ' + new Date(item.modified).toLocaleDateString() : ''}
          </small>
        )}
        <div className="evidenceLinks">
          {current ? (
            data.anchors.length > 1 && (
              <>
                <button title="Previous passage" disabled={!anchor} onClick={() => advance(-1)}>
                  <ChevronLeft />
                </button>
                <small>
                  {anchor + 1} / {data.anchors.length}
                </small>
                <button
                  title="Next passage"
                  disabled={anchor === data.anchors.length - 1}
                  onClick={() => advance(1)}
                >
                  <ChevronRight />
                </button>
              </>
            )
          ) : (
            <button onClick={() => visit(item)}>
              {item.type === 'note' ? 'Open note' : 'Open source'}
              <ArrowRight />
            </button>
          )}
          {item.topic && <button onClick={() => openWiki(item.topic)}>Wiki · {item.topic}</button>}
          {/\.pdf$/i.test(item.name) && <small>Page {item.page}</small>}
        </div>
      </div>
    )
  }
  function run(query = input, personal = search.personal, pdfs = []) {
    setSearch({ query: query.trim(), personal, pdfs })
  }
  return (
    <section className="insights">
      <div ref={scroll} className="insightScroll">
        <div className="row">
          <h2>Connections</h2>
          <button aria-label="Refresh connections" disabled={!!loading} onClick={() => run()}>
            <RefreshCw />
          </button>
        </div>
        <form
          className="search"
          onSubmit={(e) => {
            e.preventDefault()
            run()
          }}
        >
          <Search />
          <input
            aria-label="Search your knowledge"
            value={input}
            maxLength={500}
            placeholder={source ? 'Narrow by topic or phrase' : 'Search for a topic or phrase'}
            onChange={(e) => setInput(e.target.value)}
          />
          {input && (
            <button
              type="button"
              title="Clear search"
              onClick={() => {
                setInput('')
                run('')
              }}
            >
              <X />
            </button>
          )}
          <button disabled={!!loading} title="Search connections">
            <ArrowRight />
          </button>
        </form>
        <div className="scope">
          <label>
            <input
              type="checkbox"
              checked={search.personal}
              onChange={(e) => run(input, e.target.checked)}
            />{' '}
            Include my notes
          </label>
          {data && (
            <small>
              Local · {data.readings} {data.readings === 1 ? 'reading' : 'readings'}
              {search.personal ? ' · ' + data.notes + (data.notes === 1 ? ' note' : ' notes') : ''}
            </small>
          )}
        </div>
        {loading && <p role="status">{loading}</p>}
        {error && (
          <div role="alert" className="error">
            {error}
          </div>
        )}
        {data && (
          <>
            {data.missing.length + data.stale + pending.length + data.skipped > 0 && (
              <details className="coverage">
                <summary>Some material needs attention</summary>
                {data.missing.length > 0 && (
                  <p>
                    Missing or unreadable text · {data.missing.join(', ')}. Add a transcript for a
                    video.
                  </p>
                )}
                {data.skipped > 0 && <p>Could not read {data.skipped} notes or folders.</p>}
                {data.stale > 0 && (
                  <p>
                    Skipped {data.stale} wiki citations to changed or missing files. Refresh the
                    corresponding wiki entries.
                  </p>
                )}
                {pending.length > 0 && (
                  <button className="soft" onClick={() => run(input, search.personal, pending)}>
                    Search {pending.length} more PDFs on this device
                  </button>
                )}
              </details>
            )}
            {source && vault.positions.length > 0 && (
              <button className="soft reviewPositions" onClick={review}>
                Revisit earlier positions <ArrowRight />
              </button>
            )}
            {!data.results.length && (
              <p className="noMatch">
                {!search.query && !data.anchors.length
                  ? 'Try a topic you’ve written about. Choose two passages to compare them.'
                  : 'No related passages found. Try a shorter phrase or add another reading.'}
              </p>
            )}
            {data.anchors.length > 0 && (
              <>
                <h4>Current reading</h4>
                {excerpt(data.anchors[anchor], true)}
              </>
            )}
            {['reading', 'note'].map((type) => {
              const group = data.results.filter((i) => i.type === type)
              return (
                !!group.length && (
                  <React.Fragment key={type}>
                    <h4>
                      {type === 'note' ? 'My notes' : 'Other readings'} · {group.length}
                    </h4>
                    {group.map((item) => excerpt(item))}
                  </React.Fragment>
                )
              )
            })}
          </>
        )}
      </div>
      <div className="compareBar">
        <small>
          {shared
            ? 'Finish the wiki share first.'
            : items.length >= 2
              ? items.some((i) => i.type === 'note')
                ? 'Includes personal writing'
                : 'Readings only'
              : 'Select 2–5 passages to review before sharing.'}
        </small>
        <button
          className="primary startCompare"
          disabled={!!shared || items.length < 2}
          onClick={() => setCompare(true)}
        >
          {answer ? 'View comparison' : 'Compare'} · {items.length}
        </button>
      </div>
      {compare && (
        <Compare
          root={root}
          items={items}
          batch={data.batch}
          close={() => setCompare(false)}
          visit={visit}
          dirty={dirty}
          initial={answer}
          reportReply={setAnswer}
        />
      )}
    </section>
  )
}
