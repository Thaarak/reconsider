import React, { useEffect, useRef, useState } from 'react'
import {
  BookOpen,
  Network,
  ChevronRight,
  FolderOpen,
  History,
  Undo2,
  ArrowUpRight,
  Plug,
  Copy,
  Check,
  X,
} from 'lucide-react'
import { extractPdf } from './Reader.jsx'
const api = window.workspace

export function CopyButton({ value }) {
  const [done, setDone] = useState(false)
  return (
    <button
      type="button"
      className="soft"
      onClick={async () => {
        await api.copy(value)
        setDone(true)
        setTimeout(() => setDone(false), 1800)
      }}
    >
      {done ? <Check /> : <Copy />}
      {done ? 'Copied' : 'Copy'}
    </button>
  )
}

function ManualSetup({ config }) {
  const [format, setFormat] = useState('Codex')
  if (!config) return null
  const command =
    format === 'Codex'
      ? [
          '[mcp_servers.reconsider]',
          'command = ' + JSON.stringify(config.command),
          'args = ' + JSON.stringify(config.args),
          'env = { ELECTRON_RUN_AS_NODE = "1" }',
        ].join('\n')
      : JSON.stringify({ mcpServers: { reconsider: config } }, null, 2)
  return (
    <details className="setup">
      <summary>Manual setup for other clients</summary>
      <div className="row">
        {['Codex', 'JSON'].map((label) => (
          <button
            key={label}
            className={format === label ? 'selected' : ''}
            type="button"
            onClick={() => setFormat(label)}
          >
            {label}
          </button>
        ))}
        <CopyButton value={command} />
      </div>
      <small>
        {format === 'Codex'
          ? 'Add this section to your Codex config.toml.'
          : 'Merge this entry into your MCP client configuration, keeping existing servers.'}{' '}
        Restart your agent.
      </small>
      <pre>{command}</pre>
    </details>
  )
}

export function AgentSetup({ onStatus }) {
  const [connection, setConnection] = useState(null)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState('')
  const status = connection?.status
  async function load() {
    const info = await api.connection()
    setConnection(info)
    onStatus?.(info)
  }
  useEffect(() => {
    load().catch((e) => setResult(e.message))
  }, [])
  async function check(connect) {
    setBusy(true)
    setResult('')
    try {
      if (connect) await api.connectAgent()
      await load()
      const count = await api.verifyAgent()
      setResult(
        count +
          ' local tools passed. ' +
          (connect ? 'Restart Codex once after setup.' : 'No model request was made.'),
      )
    } catch (e) {
      setResult(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="agentBox">
      <div className="row">
        <Plug />
        <strong>
          {{
            configured: 'Codex configured',
            missing: 'Codex detected',
            conflict: 'Existing Codex entry differs',
            error: 'Could not check Codex',
            unavailable: 'Codex CLI unavailable',
          }[status] || 'Checking Codex…'}
        </strong>
        {status === 'missing' && (
          <button
            type="button"
            className="soft connectCodex"
            disabled={busy}
            onClick={() => check(true)}
          >
            Connect Codex
          </button>
        )}
        {status !== 'missing' && (
          <button
            type="button"
            className="soft verifyAgent"
            disabled={busy}
            onClick={() => check(false)}
          >
            Test tools
          </button>
        )}
      </div>
      {result && <small role="status">{result}</small>}
      <ManualSetup config={connection?.config} />
    </div>
  )
}
export function AgentDialog({ close }) {
  const ref = useRef(null)
  useEffect(() => {
    ref.current.showModal()
  }, [])
  return (
    <dialog ref={ref} className="wikiDialog" onCancel={close}>
      <div className="row">
        <Plug />
        <strong>Connect an agent</strong>
        <button onClick={close}>
          <X />
        </button>
      </div>
      <p>
        MCP lets your agent exchange a reading or a question with Reconsider. Your existing account
        limits apply.
      </p>
      <AgentSetup />
      <ol className="how">
        <li>Connect Codex once, then restart it to load the tools.</li>
        <li>Choose Update wiki, Practice or Ask wiki. Start sharing.</li>
        <li>Open Codex and press Send on the prepared request. The result comes back here.</li>
      </ol>
      <small>
        Tools can only access an active share. To disconnect, remove the reconsider entry in Codex
        MCP settings.
      </small>
    </dialog>
  )
}
export function Handoff({ info, study = false }) {
  const [error, setError] = useState('')
  const prompt = study ? info?.studyPrompt : info?.prompt
  return (
    <div className="promptBox">
      {info?.status === 'configured' && (
        <button
          type="button"
          className="primary openCodex"
          onClick={() => api.openAgent().catch((e) => setError(e.message))}
        >
          Open Codex <ArrowUpRight />
        </button>
      )}
      {info?.status === 'configured' && (
        <p>Press Send in the new chat. The result will appear here.</p>
      )}
      {error && <p role="alert">{error}</p>}
      {prompt && (
        <>
          <small>Or paste this request into any connected agent</small>
          <div className="agentPrompt">{prompt}</div>
          <CopyButton value={prompt} />
        </>
      )}
    </div>
  )
}

export function WikiDialog({ source, vault, close, refresh, shared, setShared }) {
  const ref = useRef(null)
  const [info, setInfo] = useState(null)
  const [method, setMethod] = useState('MCP')
  const [provider, setProvider] = useState('OpenAI')
  const [model, setModel] = useState('')
  const [key, setKey] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    ref.current.showModal()
    if (shared)
      api
        .connection()
        .then(setInfo)
        .catch((e) => setError(e.message))
  }, [])
  async function start(choice) {
    setError('')
    setBusy(true)
    try {
      const pdf = source.pdf ? await extractPdf(source.body) : null
      const result = await api.updateWiki(
        vault.folder,
        source.name,
        pdf,
        choice === 'API' ? { provider, key, model: model.trim() } : { provider: choice },
      )
      if (result.sharing) setShared(source.name)
      else refresh(result)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <dialog
      ref={ref}
      className="wikiDialog"
      onCancel={(e) => (busy ? e.preventDefault() : close())}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault()
          start(method)
        }}
      >
        <div className="row">
          <Network />
          <strong>{shared ? 'Waiting for your agent' : 'Update wiki'}</strong>
          <button type="button" aria-label="Close" disabled={busy} onClick={close}>
            <X />
          </button>
        </div>
        <p>{shared || source?.name}</p>
        {shared ? (
          <>
            <p>
              Ask your connected agent to run this request. Sharing ends after one successful
              update, after 30 minutes, or when you switch vaults or quit.
            </p>
            <Handoff info={info} />
            {info?.status !== 'configured' && <AgentSetup onStatus={setInfo} />}
            <div className="row">
              <button type="button" onClick={() => api.stopSharing().then(() => setShared(null))}>
                Stop sharing
              </button>
              <button className="primary" type="button" onClick={close}>
                Keep reading
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="methods">
              {['MCP', 'API'].map((id) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={method === id}
                  className={method === id ? 'selected' : ''}
                  disabled={busy}
                  onClick={() => {
                    setMethod(id)
                    setError('')
                  }}
                >
                  <Plug />
                  {id === 'MCP' ? 'Existing agent · MCP' : 'Provider API'}
                </button>
              ))}
            </div>
            {method === 'MCP' ? (
              <>
                <p>
                  Use a connected coding agent. No API key in Reconsider. You’ll send the request in
                  your agent.
                </p>
                <AgentSetup onStatus={setInfo} />
              </>
            ) : (
              <>
                <div className="connectForm">
                  <label>
                    Provider
                    <select
                      value={provider}
                      onChange={(e) => {
                        setProvider(e.target.value)
                        setModel('')
                        setKey('')
                      }}
                    >
                      {['OpenAI', 'Anthropic', 'Gemini'].map((p) => (
                        <option key={p}>{p}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Model ID
                    <input
                      required
                      placeholder="Enter the exact provider model ID"
                      value={model}
                      onChange={(e) => setModel(e.target.value)}
                    />
                  </label>
                  <label>
                    API key
                    <input
                      required
                      autoComplete="off"
                      type="password"
                      value={key}
                      onChange={(e) => setKey(e.target.value)}
                    />
                  </label>
                  <small>Used for this request only. Provider charges may apply.</small>
                </div>
              </>
            )}
            <p className="notice">
              Shares this source’s text and existing wiki topic titles. Your notes and positions
              stay private. Cited updates save automatically in Reconsider/Wiki.
            </p>
            {error && (
              <p role="alert" className="error">
                {error}
              </p>
            )}
            <button className="primary wide" disabled={busy}>
              {busy
                ? 'Preparing wiki update…'
                : method === 'MCP'
                  ? 'Share with agent'
                  : 'Generate with ' + provider}
              <ChevronRight />
            </button>
            {vault.demo && source?.name === vault.sample && (
              <button
                type="button"
                className="sampleButton"
                disabled={busy}
                onClick={() => start('Sample')}
              >
                Try a prewritten example offline
              </button>
            )}
          </>
        )}
      </form>
    </dialog>
  )
}

export function WikiView({
  ask,
  initialTitle = '',
  onTab,
  data,
  refresh,
  source,
  open,
  build,
  report,
  shared,
}) {
  const tab = initialTitle,
    setTab = onTab
  const pages = data.pages
  const current = tab === null ? null : pages.find((p) => p.title === tab) || pages[0]
  const latest = data.history[0]
  async function undo() {
    if (
      !window.confirm(
        'Undo the latest wiki update for ' +
          latest.name +
          '? Your notes and source will stay intact.',
      )
    )
      return
    refresh(await api.undo(latest.at))
    setTab('')
  }
  return (
    <div className="all wikiPage">
      <div className="wikiHeader">
        <div>
          <h1>Wiki</h1>
          <small>
            {pages.length} {pages.length === 1 ? 'topic' : 'topics'} · Reconsider/Wiki
          </small>
        </div>
        <button
          onClick={() =>
            api
              .wikiFolder()
              .then((msg) => msg && report(msg))
              .catch(report)
          }
          title="Show wiki folder"
        >
          <FolderOpen />
          Folder
        </button>
        {pages.length > 0 && (
          <button className="soft askWiki" onClick={ask}>
            Ask wiki
          </button>
        )}
        {(source || shared) && (
          <button className="primary" onClick={build}>
            <Network />
            {shared ? 'Sharing…' : 'Update wiki'}
          </button>
        )}
      </div>
      {!pages.length ? (
        <div className="empty wikiEmpty">
          <Network />
          <h2>Start with one source</h2>
          <p>
            {source
              ? 'Choose an agent or model to turn this reading into linked topic pages. Each point includes a passage you can check.'
              : 'Add a source to your library first.'}
          </p>
          {source && (
            <button className="soft" onClick={build}>
              <BookOpen />
              {source.name}
              <ChevronRight />
            </button>
          )}
        </div>
      ) : (
        <div className="wikiColumns">
          <section className="topicList">
            <small>TOPICS</small>
            {pages.map((page) => (
              <button
                key={page.title}
                className={current === page ? 'selected' : ''}
                onClick={() => setTab(page.title)}
              >
                {page.title}
              </button>
            ))}
            <button className={!current ? 'selected' : ''} onClick={() => setTab(null)}>
              <History />
              History · {data.history.length}
            </button>
          </section>
          {current ? (
            <article key={current.title}>
              <div className="byline">
                Wiki · {new Set(current.entries.map((e) => e.name)).size} source
                {new Set(current.entries.map((e) => e.name)).size === 1 ? '' : 's'}{' '}
                {current.entries.some((e) => e.example) && ' · Sample update'}
              </div>
              <h1>{current.title}</h1>
              {current.entries.map((entry, i) => (
                <section className="evidence" key={i}>
                  <p>{entry.summary}</p>
                  <blockquote>
                    “{entry.quote}”
                    <button disabled={entry.missing} onClick={() => open(entry)}>
                      {entry.missing ? 'Missing source · ' : ''}
                      {entry.name}
                      {/\.pdf$/i.test(entry.name) ? ' · p. ' + entry.page : ''}
                      <ArrowUpRight />
                    </button>
                  </blockquote>
                </section>
              ))}
              {current.related.length > 0 && (
                <div className="related">
                  <small>Also covered in these sources</small>
                  {current.related.map((t) => (
                    <button key={t} onClick={() => setTab(t)}>
                      {t}
                      <ChevronRight />
                    </button>
                  ))}
                </div>
              )}
            </article>
          ) : (
            <div className="history">
              <h2>Wiki history</h2>
              <button className="soft" onClick={() => undo().catch(report)} disabled={!!shared}>
                <Undo2 />
                Undo last update
              </button>
              {data.history.map((h) => (
                <section key={h.at}>
                  <small>
                    {new Date(h.at).toLocaleString()} · {h.by}
                  </small>
                  <h3>{h.name}</h3>
                  <p>{h.titles.join(' · ')}</p>
                </section>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
