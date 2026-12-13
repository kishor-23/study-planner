import { z } from 'zod'
import type { Note, StudyDb } from './data'
import { noteMarkdown } from './noteFormat'

export const driveClientId = import.meta.env.VITE_GOOGLE_DRIVE_CLIENT_ID as string | undefined

interface TokenClient {
  requestAccessToken(): void
}
interface GoogleWindow extends Window {
  google?: { accounts: { oauth2: { initTokenClient(options: {
    client_id: string
    scope: string
    callback: (response: { access_token?: string }) => void
    error_callback: () => void
  }): TokenClient } } }
}

const scriptUrl = 'https://accounts.google.com/gsi/client'
let identityScript: Promise<void> | undefined

function getTokenClient() {
  return (window as GoogleWindow).google?.accounts.oauth2
}

function loadIdentity() {
  if (getTokenClient()) return Promise.resolve()
  identityScript ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = scriptUrl
    script.async = true
    script.onload = () => resolve()
    script.onerror = () => {
      identityScript = undefined
      script.remove()
      reject(new Error('Google sign-in could not load. Try again when online.'))
    }
    document.head.append(script)
  })
  return identityScript
}

export async function connectNotesDrive() {
  if (!driveClientId) throw new Error('Google Drive is unavailable in this deployment.')
  await loadIdentity()
  const oauth = getTokenClient()
  if (!oauth) throw new Error('Google sign-in could not load.')
  return new Promise<string>((resolve, reject) => {
    const unavailable = () => reject(new Error('Google Drive connection was cancelled or blocked.'))
    oauth.initTokenClient({
      client_id: driveClientId,
      scope: 'https://www.googleapis.com/auth/drive.file',
      callback: response => response.access_token ? resolve(response.access_token) : unavailable(),
      error_callback: unavailable,
    }).requestAccessToken()
  })
}

const mimeType = 'text/markdown'
const noteKind = 'studypilot-note-v1'
const noteMetadata = z.object({
  format: z.literal('studypilot-note'), version: z.literal(1),
  id: z.string().min(1).max(100), workspaceId: z.string().min(1).max(100),
  subjectId: z.string().max(128), title: z.string().max(120),
  tags: z.array(z.string().max(32)).max(100), pinned: z.boolean(),
  createdAt: z.iso.datetime(), updatedAt: z.iso.datetime(),
  materialIds: z.array(z.string().max(128)).optional(),
  taskIds: z.array(z.string().max(128)).optional(),
})

function fromMarkdown(markdown: string): Note {
  const boundary = markdown.indexOf('\n---\n\n', 4)
  if (!markdown.startsWith('---\n') || boundary < 0 || markdown.length > 212_000) throw new Error('Invalid StudyPilot note')
  const entries = markdown.slice(4, boundary).split('\n').map(line => {
    const split = line.indexOf(': ')
    if (split < 1) throw new Error('Invalid StudyPilot note metadata')
    return [line.slice(0, split), JSON.parse(line.slice(split + 2))]
  })
  const { format, version, ...metadata } = noteMetadata.parse(Object.fromEntries(entries))
  return { ...metadata, body: markdown.slice(boundary + 6).replace(/\n$/, '') }
}

async function digest(text: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('')
}

interface DriveFile {
  id: string
  appProperties?: Record<string, string>
}

interface DriveBaseline { fileId: string; hash: string }
const conflictPrefix = 'drive-conflict:'
const rootQuery = "trashed = false and mimeType = 'application/vnd.google-apps.folder' and appProperties has { key='kind' and value='studypilot-notes-root' }"
const queryValue = (value: string) => value.replace(/[\\']/g, '\\$&')

export async function syncNotesDrive(db: StudyDb, workspaceId: string, token: string, signal: AbortSignal) {
  async function request(path: string, init?: RequestInit) {
    const response = await fetch('https://www.googleapis.com/' + path, {
      ...init, signal, headers: { Authorization: 'Bearer ' + token, ...init?.headers },
    })
    if (response.status === 401) throw new Error('Drive access expired. Connect again to continue.')
    if (response.status === 403 || response.status === 429) throw new Error('Google Drive denied access or reached a limit. Local notes are still available.')
    if (!response.ok) throw new Error('Drive sync could not finish. Try again when online.')
    return response
  }

  async function list(q: string) {
    const files: DriveFile[] = []
    let pageToken: string | undefined
    do {
      const parameters = new URLSearchParams({ q, pageSize: '100', fields: 'nextPageToken,files(id,appProperties)' })
      if (pageToken) parameters.set('pageToken', pageToken)
      const result = await (await request('drive/v3/files?' + parameters)).json() as { files: DriveFile[]; nextPageToken?: string }
      files.push(...result.files)
      pageToken = result.nextPageToken
    } while (pageToken)
    return files
  }

  const identity = await (await request('drive/v3/about?fields=user(permissionId)')).json() as { user?: { permissionId?: string } }
  const accountId = identity.user?.permissionId
  if (!accountId) throw new Error('Could not identify the connected Drive account.')
  await db.transaction('rw', db.syncMeta, async () => {
    const stored = await db.syncMeta.get('notes-drive-account')
    if (stored && stored.value !== accountId) throw new Error('Connect the Google Drive account already linked to these notes.')
    if (!stored) await db.syncMeta.add({ key: 'notes-drive-account', value: accountId })
  })

  const remoteFiles = await list("trashed = false and appProperties has { key='kind' and value='" + noteKind +
    "' } and appProperties has { key='workspace' and value='" + queryValue(workspaceId) + "' }")
  const versions = new Map<string, DriveFile[]>()
  for (const file of remoteFiles) {
    const id = file.appProperties?.note
    if (!id || id.startsWith(conflictPrefix)) continue
    const entries = versions.get(id) ?? []
    entries.push(file)
    versions.set(id, entries)
  }

  let folder: string | undefined
  async function upload(note: Note, markdown: string, hash: string, parent?: string) {
    if (!folder) {
      folder = (await list(rootQuery)).sort((a, b) => a.id.localeCompare(b.id))[0]?.id
      if (!folder) {
        const result = await request('drive/v3/files?fields=id', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: 'StudyPilot Notes', mimeType: 'application/vnd.google-apps.folder',
            appProperties: { kind: 'studypilot-notes-root' } }),
        })
        folder = (await result.json() as DriveFile).id
      }
    }
    const boundary = 'studypilot-' + crypto.randomUUID()
    const safeTitle = note.title.trim().replace(/[\/\\]/g, '-') || 'Untitled note'
    const metadata = { name: safeTitle + ' · ' + hash.slice(0, 8) + '.md', mimeType, parents: [folder],
      appProperties: { kind: noteKind, workspace: workspaceId, note: note.id, hash, ...(parent ? { parent } : {}) } }
    const body = [
      '--' + boundary, 'Content-Type: application/json; charset=UTF-8', '', JSON.stringify(metadata),
      '--' + boundary, 'Content-Type: text/markdown; charset=UTF-8', '', markdown,
      '--' + boundary + '--', '',
    ].join('\r\n')
    const response = await request('upload/drive/v3/files?uploadType=multipart&fields=id', {
      method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + boundary }, body,
    })
    return (await response.json() as DriveFile).id
  }

  async function readVersion(file: DriveFile, id: string) {
    const markdown = await (await request('drive/v3/files/' + encodeURIComponent(file.id) + '?alt=media')).text()
    const note = fromMarkdown(markdown)
    if (note.id !== id || note.workspaceId !== workspaceId || await digest(markdown) !== file.appProperties?.hash) {
      throw new Error('A Drive note was changed outside StudyPilot. Its file and your local notes are preserved.')
    }
    return note
  }

  const localNotes = await db.notes.where('workspaceId').equals(workspaceId).toArray()
  const localById = new Map(localNotes.filter(note => !note.id.startsWith(conflictPrefix)).map(note => [note.id, note]))
  const keys = new Set([...localById.keys(), ...versions.keys()])
  let conflicts = 0
  for (const id of keys) {
    signal.throwIfAborted()
    const key = 'notes-drive:' + id
    const state = await db.syncMeta.get(key)
    const base = state ? JSON.parse(String(state.value)) as DriveBaseline : undefined
    const note = localById.get(id)
    if (!note && base) continue // A local deletion leaves the user's Drive files available.
    const markdown = note ? noteMarkdown(note) : ''
    const hash = note ? await digest(markdown) : ''
    const files = versions.get(id) ?? []
    if (!files.length && base?.hash === hash) continue
    const ancestors = new Set(files.map(file => file.appProperties?.parent))
    const heads = [...new Map(files.filter(file => !ancestors.has(file.id))
      .map(file => [file.appProperties?.hash, file])).values()]
    const same = heads.find(file => file.appProperties?.hash === hash)
    const remote = same ?? heads[0]
    const divergent = Boolean(remote && (
      heads.length > 1 || (note && !same && base?.fileId !== remote.id && base?.hash !== hash)
    ))

    if (divergent) {
      for (const file of heads.filter(item => item.appProperties?.hash !== hash)) {
        const copy = await readVersion(file, id)
        const copyId = conflictPrefix + file.id
        await db.transaction('rw', db.workspaces, db.notes, async () => {
          if (await db.workspaces.get(workspaceId) && !await db.notes.get(copyId)) {
            await db.notes.add({ ...copy, id: copyId, title: (copy.title || 'Untitled note').slice(0, 100) + ' (Drive copy)' })
          }
        })
      }
      conflicts++
      if (note) continue
    }

    let fileId = remote?.id
    let nextHash = hash
    if (remote && !same && (!note || (base?.hash === hash && remote.id !== base?.fileId))) {
      const incoming = await readVersion(remote, id)
      const applied = await db.transaction('rw', db.workspaces, db.notes, async () => {
        const current = await db.notes.get(id)
        if (!await db.workspaces.get(workspaceId) || (current && !note) ||
          (note && (!current || noteMarkdown(current) !== markdown))) return false
        await db.notes.put(incoming)
        return true
      })
      if (!applied) continue
      nextHash = remote.appProperties!.hash
    } else if (note && !same) {
      fileId = await upload(note, markdown, hash, remote?.id)
    }
    if (fileId) await db.syncMeta.put({ key, value: JSON.stringify({ fileId, hash: nextHash }) })
  }
  return conflicts
}
