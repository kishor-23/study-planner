import { aiConnectorGuideUrl } from './siteUrls'
import { useEffect, useState } from 'react'
import { draftId, parseInterviewPlan, planSections, type InterviewPlan } from '../shared/interviewPlan'
import { useAccountSettings } from './AccountShell'
import { draftDevice, importInterviewPlan } from './importInterviewPlan'
import { useStudyDb } from './StudyStorage'
import type { Workspace } from './data'

const labels = {
  topics: 'Topics', notes: 'Notes', materials: 'Study materials', tasks: 'Study tasks',
  events: 'Calendar events', todoCards: 'To-do cards', quizzes: 'Quizzes', decks: 'Flashcard decks',
}
type Connection = { id: string; workspace_id: string | null; all_workspaces: 0 | 1; client_name: string; created_at: number }
type DraftResponse = { status: 'pending' | 'claimed' | 'applied'; plan: unknown; expiresAt: number }

async function request<T>(owner: string, path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers)
  headers.set('X-StudyPilot-Account', owner)
  const response = await fetch('/api/interview-drafts' + path, { ...init, headers, cache: 'no-store' })
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { error?: string } | null
    throw new Error(body?.error ?? 'The connector is unavailable.')
  }
  return response.status === 204 ? undefined as T : response.json()
}

export default function InterviewDraft({ workspaces, select }: { workspaces: Workspace[]; select: (id: string) => void }) {
  const account = useAccountSettings()
  const owner = account?.account?.id
  const db = useStudyDb()
  const [route, setRoute] = useState(() => location.hash.split('/')[1] ?? '')
  const [plan, setPlan] = useState<InterviewPlan>()
  const [original, setOriginal] = useState<InterviewPlan>()
  const [connections, setConnections] = useState<Connection[]>()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [edited, setEdited] = useState('')
  const [editing, setEditing] = useState(false)
  const [confirmRevoke, setConfirmRevoke] = useState('')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    const update = () => setRoute(location.hash.split('/')[1] ?? '')
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [])
  useEffect(() => {
    setPlan(undefined)
    setOriginal(undefined)
    setConnections(undefined)
    setEditing(false)
    setError('')
    setMessage('')
    setPending(false)
    if (!owner) return
    if (route && !draftId.safeParse(route).success) {
      setError('This draft link is invalid.')
      return
    }
    const controller = new AbortController()
    setPending(true)
    const load = route
      ? request<DraftResponse>(owner, '/' + route, { signal: controller.signal }).then(response => {
        if (controller.signal.aborted) return
        if (response.status === 'applied') {
          setMessage('This draft has already been applied.')
          return
        }
        const value = parseInterviewPlan(response.plan)
        setOriginal(value)
        setPlan(value)
      })
      : request<{ connections: Connection[] }>(owner, '/connections', { signal: controller.signal }).then(response => {
        if (!controller.signal.aborted) setConnections(response.connections)
      })
    void load.catch(error => {
      if (!controller.signal.aborted) setError(error instanceof Error ? error.message : 'Could not open the connector.')
    }).finally(() => { if (!controller.signal.aborted) setPending(false) })
    return () => controller.abort()
  }, [owner, route])

  async function apply() {
    if (!owner || !plan || pending || editing) return
    const target = plan.workspace
    if (target.kind === 'existing' && !workspaces.some(row => row.id === target.id)) {
      setError('Sync the target workspace before applying this draft.')
      return
    }
    setPending(true)
    setError('')
    setMessage('')
    try {
      const device = await draftDevice(db)
      const prior = await db.syncMeta.get('interview-draft:' + route)
      const options = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ device }) }
      if (!prior) await request<void>(owner, '/' + route + '/claim', options)
      const workspaceId = await importInterviewPlan(db, route, plan)
      try { await request<void>(owner, '/' + route + '/finish', options) }
      catch {
        setMessage('The plan is saved on this device. Press Apply again to confirm it with the connector.')
        return
      }
      select(workspaceId)
      account?.syncNow()
      location.hash = 'dashboard'
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not apply the draft.')
    } finally { setPending(false) }
  }

  function removeSection(section: typeof planSections[number]) {
    if (!plan) return
    try {
      setPlan(parseInterviewPlan({ ...plan, [section]: [] }))
      setError('')
    } catch {
      setError(section === 'topics'
        ? 'Remove topic references before removing this section.'
        : 'Keep at least one section in the draft.')
    }
  }

  function saveEdits() {
    try {
      const next = parseInterviewPlan(JSON.parse(edited))
      const target = original?.workspace
      if (next.workspace.kind !== target?.kind || (next.workspace.kind === 'existing' && target.kind === 'existing' && next.workspace.id !== target.id)) {
        throw new Error('Keep the original workspace target.')
      }
      setPlan(next)
      setEditing(false)
      setError('')
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Invalid study plan.')
    }
  }

  async function disconnect(id: string) {
    if (!owner || pending) return
    if (confirmRevoke !== id) { setConfirmRevoke(id); return }
    setPending(true)
    setError('')
    try {
      await request<void>(owner, '/connections/' + id, { method: 'DELETE' })
      setConnections(current => current?.filter(row => row.id !== id))
      setConfirmRevoke('')
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not disconnect.')
    } finally { setPending(false) }
  }

  const workspaceLabel = plan?.workspace.kind === 'new' ? plan.workspace.name
    : workspaces.find(row => row.id === (plan?.workspace.kind === 'existing' ? plan.workspace.id : ''))?.name
  const connectorUrl = location.origin + '/api/mcp'

  return <>
    <div className="page-heading"><h1>{route ? 'Review interview plan' : 'AI connector'}</h1></div>
    {!owner && <button className="button primary" disabled={!account?.enabled || account.busy}
      onClick={() => void account?.signin()}>Sign in with Google</button>}
    {!owner && account?.status && <p className="muted" role="status">{account.status}</p>}
    {error && <p className="panel error" role="alert">{error}</p>}
    {message && <p className="notice" role="status">{message}</p>}
    {pending && <p className="muted" role="status">Working…</p>}
    {!route && <section className="panel interview-preview">
      <h2>Connect an assistant</h2>
      <a className="text-button" href={aiConnectorGuideUrl}
        target="_blank" rel="noopener">Read the AI connector guide <span aria-hidden="true">↗</span></a>
      {owner && connections ? <div className="study-toolbar"><code>{connectorUrl}</code>
        <button className="button secondary" onClick={async () => {
          try { await navigator.clipboard.writeText(connectorUrl); setCopied(true) }
          catch { setError('Select and copy the connector URL above.') }
        }}>{copied ? 'Copied' : 'Copy URL'}</button></div>
        : !owner && <p>Sign in with Google to get the connector URL when MCP is available.</p>}
      <details className="connector-guide">
        <summary>Connect ChatGPT</summary>
        <ol>
          <li>Open <a href="https://chatgpt.com/plugins" target="_blank" rel="noopener noreferrer">ChatGPT Plugins</a>.
            Select <strong>+</strong>, then <strong>Add custom MCP server</strong>. Your ChatGPT workspace needs custom MCP write access.</li>
          <li>Name it <strong>StudyPilot</strong>. Choose <strong>Server URL</strong>, paste the full URL ending in <code>/api/mcp</code>,
            and select <strong>OAuth</strong>. Keep the discovered client registration settings.</li>
          <li>Review the warning and select <strong>Create as a plugin</strong>. Complete StudyPilot approval when prompted.
            Install the plugin if prompted, then type <strong>@</strong> in a new chat and select <strong>StudyPilot</strong>.</li>
        </ol>
      </details>
      <details className="connector-guide">
        <summary>Connect Claude</summary>
        <ol>
          <li>Open <a href="https://claude.ai/customize/connectors" target="_blank" rel="noopener noreferrer">Claude Connectors</a>.
            Select <strong>+ Add</strong>, then <strong>Add custom connector</strong>. On Team or Enterprise, an authorized admin adds it from <strong>Organization settings → Connectors</strong>.</li>
          <li>Paste the full URL ending in <code>/api/mcp</code>, name it <strong>StudyPilot</strong>, and use <strong>OAuth</strong>.
            Select <strong>Add</strong>, then <strong>Connect</strong> to approve access.</li>
          <li>In a chat, open <strong>+ → Connectors</strong> and enable <strong>StudyPilot</strong>.</li>
        </ol>
      </details>
      <details className="connector-guide">
        <summary>Choose access and try a prompt</summary>
        <ol>
          <li>In the StudyPilot approval window, sign in with Google and choose <strong>All workspaces</strong>,
            a specific workspace, or <strong>New workspace drafts only</strong>. Select <strong>Allow connector</strong>.</li>
          <li>Try this Java interview preparation prompt.
            <blockquote>Use StudyPilot to draft a new workspace called Full Stack Java Interview Prep. Cover core Java, collections and concurrency, Spring Boot and REST APIs, SQL, and React. Add concise notes, a multiple-choice quiz, flashcards for common interview questions, a practice checklist, and links to official study resources. Leave tasks undated. Send me the StudyPilot review link so I can check the draft before applying it.</blockquote>
          </li>
          <li>Open the review link, check the destination and draft, then select <strong>Apply study plan</strong>.</li>
        </ol>
        <p>Device-only notes stay private. To revoke access or change its scope, disconnect the assistant under <strong>Connections</strong> and reconnect if needed.</p>
      </details>
    </section>}
    {!route && connections && <section className="panel interview-preview connector-connections">
      <h2>Connections</h2>
      {connections.length ? <ul className="item-list">{connections.map(row => <li key={row.id}>
        <span className="item-main"><strong>{row.client_name}</strong>{row.all_workspaces === 1 ? 'All workspaces' : row.workspace_id
          ? workspaces.find(workspace => workspace.id === row.workspace_id)?.name ?? 'Workspace'
          : 'New workspace drafts'} · {new Date(row.created_at).toLocaleDateString()}</span>
        <button className="danger" disabled={pending} onClick={() => void disconnect(row.id)}>
          {confirmRevoke === row.id ? 'Confirm disconnect' : 'Disconnect'}
        </button>
      </li>)}</ul> : <p className="muted">No active connections.</p>}
    </section>}
    {plan && <section className="panel interview-preview">
      <h2>{workspaceLabel ?? 'Existing workspace'}</h2>
      <p className="muted">{plan.workspace.kind === 'new' ? 'Creates a new workspace.' : 'Adds records to this workspace.'} Note bodies are saved on this device.</p>
      {editing ? <>
        <label>Draft JSON<textarea value={edited} onChange={event => setEdited(event.target.value)} rows={18} /></label>
        <div className="study-toolbar">
          <button className="button secondary" onClick={() => { setEditing(false); setError('') }}>Cancel edit</button>
          <button className="button primary" onClick={saveEdits}>Save preview edits</button>
        </div>
      </> : <>
        {planSections.filter(section => plan[section].length).map(section => <details key={section}>
          <summary>{labels[section]} ({plan[section].length})</summary>
          <button className="text-button" disabled={pending} onClick={() => removeSection(section)}>Remove {labels[section].toLowerCase()}</button>
          <ul className="item-list">{plan[section].map((row, index) => <li key={index} className="interview-record">
            <strong>{'name' in row ? row.name : row.title}</strong>
            {'url' in row && <code>{row.url}</code>}
            {'markdown' in row && <pre>{row.markdown}</pre>}
            {'due' in row && row.due && <span>{row.due}</span>}
            {'date' in row && <span>{row.date} {row.start && row.start + '–' + row.end}</span>}
            {'items' in row && <ul>{row.items.map((item, i) => <li key={i}>{item}</li>)}</ul>}
            {'questions' in row && <ol>{row.questions.map((question, i) => <li key={i}>{question.prompt}<ul>
              {question.options.map((option, j) => <li key={j}>{option}{j === question.answer ? ' (answer)' : ''}</li>)}
            </ul>{question.explanation && <p>{question.explanation}</p>}</li>)}</ol>}
            {'cards' in row && <dl>{row.cards.map((card, i) => <div key={i}><dt>{card.front}</dt><dd>{card.back}</dd></div>)}</dl>}
          </li>)}</ul>
        </details>)}
        <div className="study-toolbar">
          <button className="button secondary" disabled={pending} onClick={() => { setEdited(JSON.stringify(plan, null, 2)); setEditing(true) }}>Edit draft</button>
          <button className="button primary" disabled={pending} onClick={() => void apply()}>Apply study plan</button>
        </div>
      </>}
    </section>}
  </>
}
