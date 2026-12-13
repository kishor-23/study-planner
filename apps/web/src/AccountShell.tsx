import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Cloud, Download, LogIn, LogOut, RefreshCw, X } from 'lucide-react'
import { exportStudyData, importGuestWorkspaces, resolveConflict, SessionExpired, sync, type Account } from './cloudSync'
import { guestDb, openStudyDb, type PendingChange, type Workspace } from './data'
import PlannerLoading from './PlannerLoading'
import { StudyStorage, useStudyDb } from './StudyStorage'

const cachedAccountKey = 'studypilot-account'
const signOutKey = 'studypilot-pending-signout'

function read(key: string) {
  try { return localStorage.getItem(key) } catch { return null }
}

function store(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch { /* Guest mode continues with restricted browser storage. */ }
}

function cachedAccount(): Account | null {
  if (read(signOutKey)) return null
  try {
    const cached = JSON.parse(read(cachedAccountKey) ?? 'null') as Account | null
    return cached && typeof cached.id === 'string' && typeof cached.name === 'string' &&
      Date.parse(cached.expiresAt) > Date.now() ? cached : null
  } catch { return null }
}

async function revoke() {
  const response = await fetch('/api/auth/sign-out', { method: 'POST', cache: 'no-store' })
  if (!response.ok && response.status !== 401) throw new Error('Sign-out is pending')
  store(signOutKey, null)
}

interface AccountState {
  account: Account | null
  enabled: boolean
  status: string
  pending: PendingChange[]
  busy: boolean
  signin: () => Promise<void>
  signout: () => Promise<void>
  syncNow: () => void
}
const AccountSettings = createContext<AccountState | null>(null)

export default function AccountShell({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<Account | null>(() => navigator.onLine ? null : cachedAccount())
  const [enabled, setEnabled] = useState(false)
  const [checking, setChecking] = useState(() => navigator.onLine && !!read(cachedAccountKey))
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [requested, setRequested] = useState(0)
  const [online, setOnline] = useState(navigator.onLine)
  const verification = useRef<AbortController>(null)
  const locked = useRef(!!read(signOutKey))
  const activeId = account?.id
  const db = useMemo(() => activeId ? openStudyDb('StudyPilot-account-' + activeId) : guestDb, [activeId])
  const local = useLiveQuery(async () => ({
    id: activeId,
    pending: activeId ? await db.pending.toArray() : [],
    ready: !activeId || !!await db.workspaces.count(),
  }), [db, activeId])
  const pending = local && local.id === activeId ? local.pending : []
  const ready = local?.id === activeId && local?.ready
  const tokens = pending.map(change => change.token).sort().join(',')
  const activeRequest = useRef<AbortController>(null)
  const syncAgain = useRef(false)

  const refresh = useCallback(async () => {
    setOnline(navigator.onLine)
    verification.current?.abort()
    const controller = new AbortController()
    verification.current = controller
    if (!navigator.onLine) {
      setChecking(false)
      return
    }
    try {
      if (read(signOutKey) || locked.current) {
        await revoke()
        if (controller.signal.aborted) return
        locked.current = false
      }
      const response = await fetch('/api/account', { cache: 'no-store', signal: controller.signal, headers: { Accept: 'application/json' } })
      if (!response.ok) throw new Error('Account unavailable')
      // The static-only deployment may return the app shell for an unknown route.
      if (!response.headers.get('content-type')?.includes('application/json')) {
        setEnabled(false)
        return
      }
      const result = await response.json() as { enabled: boolean; account: Account | null }
      if (controller.signal.aborted || locked.current) return
      setEnabled(result.enabled)
      setAccount(result.account)
      store(cachedAccountKey, result.account ? JSON.stringify(result.account) : null)
      if (result.account) setRequested(value => value + 1)
    } catch {
      if (!controller.signal.aborted && !locked.current) {
        setAccount(cachedAccount())
      }
    } finally {
      if (!controller.signal.aborted) setChecking(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
    const onOffline = () => setOnline(false)
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void refresh()
    }
    const onStorage = (event: StorageEvent) => {
      if (event.key === signOutKey && event.newValue) {
        activeRequest.current?.abort()
        verification.current?.abort()
        setAccount(null)
        setChecking(false)
      }
      if (event.key === cachedAccountKey && !event.newValue) {
        activeRequest.current?.abort()
        verification.current?.abort()
        setAccount(null)
        setChecking(false)
      }
      if (event.key === cachedAccountKey && event.newValue && event.newValue !== event.oldValue &&
        cachedAccount()?.id !== activeId) {
        activeRequest.current?.abort()
        setAccount(null)
        setChecking(true)
        void refresh()
      }
    }
    window.addEventListener('online', refresh)
    window.addEventListener('offline', onOffline)
    window.addEventListener('focus', refresh)
    window.addEventListener('storage', onStorage)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      verification.current?.abort()
      window.removeEventListener('online', refresh)
      window.removeEventListener('offline', onOffline)
      window.removeEventListener('focus', refresh)
      window.removeEventListener('storage', onStorage)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [refresh, activeId])

  useEffect(() => {
    if (!account) return
    const remaining = Date.parse(account.expiresAt) - Date.now()
    const timer = window.setTimeout(() => {
      activeRequest.current?.abort()
      setAccount(null)
      setStatus('Your session expired. Sign in again to sync.')
      void refresh()
    }, Math.max(0, Math.min(remaining, 2_147_483_647)))
    return () => window.clearTimeout(timer)
  }, [account, refresh])

  useEffect(() => {
    if (!activeId) return
    return () => {
      activeRequest.current?.abort()
      activeRequest.current = null
      db.close({ disableAutoOpen: false })
    }
  }, [db, activeId])

  useEffect(() => {
    if (!account || !online) return
    const timer = window.setTimeout(async () => {
      if (activeRequest.current) {
        syncAgain.current = true
        return
      }
      const controller = new AbortController()
      activeRequest.current = controller
      setStatus('Syncing…')
      try {
        const moreToPull = await sync(db, account, controller.signal)
        if (moreToPull && !controller.signal.aborted) setRequested(value => value + 1)
        if (!controller.signal.aborted) setStatus('')
      } catch (error) {
        if (controller.signal.aborted) return
        if (error instanceof SessionExpired) {
          setAccount(null)
          store(cachedAccountKey, null)
          setStatus('Your session expired or changed. Sign in again to sync.')
          void refresh()
        } else setStatus('Sync failed. Your edits are saved on this device.')
      } finally {
        if (activeRequest.current === controller) activeRequest.current = null
        if (syncAgain.current && !controller.signal.aborted) {
          syncAgain.current = false
          setRequested(value => value + 1)
        }
      }
    }, 500)
    return () => window.clearTimeout(timer)
  }, [db, activeId, account, online, requested, tokens, refresh])

  useEffect(() => {
    const url = new URL(location.href)
    if (url.searchParams.get('signin') === 'failed') {
      setStatus('Google sign-in did not complete. You can try again.')
      url.searchParams.delete('signin')
      history.replaceState(history.state, '', url)
    }
  }, [])

  async function signin() {
    if (busy) return
    setBusy(true)
    setStatus('')
    try {
      if (locked.current || read(signOutKey)) await revoke()
      const response = await fetch('/api/auth/sign-in/social', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: 'google', callbackURL: location.origin + '/', errorCallbackURL: location.origin + '/?signin=failed' }),
      })
      if (!response.ok) throw new Error()
      const { url } = await response.json() as { url?: string }
      const destination = new URL(url ?? '')
      if (destination.origin !== 'https://accounts.google.com') throw new Error()
      location.assign(destination)
    } catch {
      setStatus('Could not start Google sign-in. Try again.')
    } finally {
      setBusy(false)
    }
  }

  async function signout() {
    locked.current = true
    store(signOutKey, '1')
    store(cachedAccountKey, null)
    activeRequest.current?.abort()
    verification.current?.abort()
    setAccount(null)
    setStatus('')
    if (navigator.onLine) {
      try { await revoke(); locked.current = false }
      catch { setStatus('Signed out on this device. Server sign-out is pending.') }
    }
  }

  return <AccountSettings.Provider value={{ account, enabled, status, pending, busy, signin, signout,
    syncNow: () => setRequested(value => value + 1) }}>
    <StudyStorage.Provider value={db}>
      {checking || (account && !ready)
        ? <main className="account-loading">
          <PlannerLoading label={checking ? 'Checking your account…' : status || 'Restoring your study data…'}
            actions={account && <div className="study-toolbar">
              <button className="button secondary" onClick={() => setRequested(value => value + 1)}><RefreshCw size={16} /> Sync now</button>
              <button className="text-button" onClick={() => void signout()}><LogOut size={16} /> Sign out</button>
            </div>} />
        </main>
        : <div key={db.name}>{children}</div>}
    </StudyStorage.Provider>
  </AccountSettings.Provider>
}

export function AccountControls() {
  const settings = useContext(AccountSettings)!
  const { account, status, pending } = settings
  const db = useStudyDb()
  const dialog = useRef<HTMLDialogElement>(null)
  const workspaces = useLiveQuery(async (): Promise<Workspace[]> => account ? guestDb.workspaces.toArray() : [], [account?.id], [])
  const [selected, setSelected] = useState<string[]>([])
  const [working, setWorking] = useState(false)
  const [feedback, setFeedback] = useState('')
  const conflicts = pending.filter(item => item.conflict)
  const blocked = pending.filter(item => item.blocked).length
  const summary = status || (account ? conflicts.length ? `${conflicts.length} conflicts to resolve` :
    blocked ? `${blocked} records need attention` : pending.length ? `${pending.length} pending changes` : 'Synced' : 'Guest mode')

  async function perform(action: () => Promise<void>, success: string) {
    if (working) return
    setWorking(true)
    setFeedback('')
    try { await action(); setFeedback(success) }
    catch { setFeedback('This action could not be completed. Try again.') }
    finally { setWorking(false) }
  }

  function download() {
    return perform(async () => {
      const data = await exportStudyData(db)
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
      const link = document.createElement('a')
      link.href = url
      link.download = 'studypilot-study-data.json'
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    }, 'Study data exported.')
  }

  return <div className="account-controls">
    <button className="button secondary account-trigger" onClick={() => { setFeedback(''); dialog.current?.showModal() }}>
      <Cloud size={17} /> <span>{account?.name || 'Account'}</span>
    </button>
    <p className="muted" role="status">{summary}</p>
    <dialog className="account-dialog" ref={dialog} aria-label="Account and sync">
      <div className="account-content">
        <div className="section-title"><h2>Account and sync</h2>
          <button className="icon-button" aria-label="Close account settings" onClick={() => dialog.current?.close()}><X size={18} /></button>
        </div>
        <p>{account ? account.name : 'You’re studying as a guest.'}</p>
        {account ? <>
          <p className="muted" role="status">{summary}</p>
          <button className="button secondary" onClick={settings.syncNow}><RefreshCw size={16} /> Sync now</button>
          {blocked > 0 && <p className="notice">Some records depend on an unsynced item or exceed the sync size limit. Check related records, shorten very large notes, then use Sync now.</p>}
          {conflicts.map(item => <details className="sync-conflict" key={item.key}>
            <summary>{item.kind} · {item.id}</summary>
            <ConflictDetails item={item} />
            <div className="study-toolbar">
              <button className="button secondary" disabled={working}
                onClick={() => void perform(() => resolveConflict(db, item.key, false), 'Device version queued.')}>Keep device version</button>
              <button className="button secondary" disabled={working}
                onClick={() => void perform(() => resolveConflict(db, item.key, true), 'Cloud version applied.')}>Use cloud version</button>
            </div>
          </details>)}
          {workspaces.length > 0 && <fieldset className="import-workspaces"><legend>Import from this device</legend>
            <p className="muted">Copies guest workspaces into your account. Original attachments stay on this device.</p>
            {workspaces.map(workspace => <label key={workspace.id}>
              <input type="checkbox" checked={selected.includes(workspace.id)} onChange={event => setSelected(previous =>
                event.target.checked ? [...previous, workspace.id] : previous.filter(id => id !== workspace.id),
              )} /> {workspace.name}
            </label>)}
            <button className="button secondary" disabled={working || !selected.length}
              onClick={() => void perform(async () => {
                await importGuestWorkspaces(db, workspaces.filter(workspace => selected.includes(workspace.id)))
                setSelected([])
              }, 'Workspaces copied. Changes will sync when online.')}>Import selected</button>
          </fieldset>}
        </> : <>
          {settings.enabled
            ? <button className="button primary" disabled={settings.busy} onClick={() => void settings.signin()}><LogIn size={16} /> Continue with Google</button>
            : <p className="muted">Google sign-in is unavailable on this deployment.</p>}
          {status && <p className="notice" role="status">{status}</p>}
        </>}
        <p className="muted">Exports include study records and extracted text. Original files can be downloaded from Study Materials.</p>
        <button className="button secondary" disabled={working} onClick={() => void download()}><Download size={16} /> Export study data</button>
        {account && <button className="text-button" disabled={working} onClick={() => {
          dialog.current?.close()
          void settings.signout()
        }}><LogOut size={16} /> Sign out</button>}
        {feedback && <p role="status">{feedback}</p>}
      </div>
    </dialog>
  </div>
}

function ConflictDetails({ item }: { item: PendingChange }) {
  const db = useStudyDb()
  const local = useLiveQuery(() => db.table(item.kind).get(item.id), [db, item.kind, item.id])
  const { file: _file, ...details } = local ?? {}
  return <div className="conflict-versions">
    <div><strong>On this device</strong><pre>{local ? JSON.stringify(details, null, 2) : 'Deleted'}</pre></div>
    <div><strong>In the cloud</strong><pre>{item.conflict?.value ? JSON.stringify(item.conflict.value, null, 2) : 'Deleted'}</pre></div>
  </div>
}
