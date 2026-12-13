import { kinds, mutationBatch, recordKey, type CloudRecord, type Kind, type Mutation, type PushResult, type RecordData } from '../shared/sync'
import { remapNoteLinks } from './noteFormat'
import { defaultWorkspace, guestDb, write, type PendingChange, type StudyDb, type Workspace } from './data'

export interface Account {
  id: string
  name: string
  expiresAt: string
}

export class SessionExpired extends Error {}

function serialize(value: RecordData | undefined): RecordData | null {
  if (!value) return null
  const { file: _localFile, ...record } = value
  return JSON.parse(JSON.stringify(record)) as RecordData
}

async function apply(db: StudyDb, record: CloudRecord) {
  const table = db.table(record.kind)
  if (!record.value) {
    await table.delete(record.id)
    return
  }
  const value = { ...record.value }
  if (record.kind === 'flashcards') {
    const schedule = value.schedule as Record<string, unknown>
    value.schedule = {
      ...schedule, due: new Date(schedule.due as string),
      ...(schedule.last_review ? { last_review: new Date(schedule.last_review as string) } : {}),
    }
  }
  if (record.kind === 'materials') {
    const file = (await db.materials.get(record.id))?.file
    if (file) value.file = file
  }
  await table.put(value)
}

async function request<T>(account: Account, path: string, signal: AbortSignal, body?: unknown) {
  const response = await fetch(path, {
    cache: 'no-store', signal, method: body ? 'POST' : 'GET',
    headers: { 'X-StudyPilot-Account': account.id, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (response.status === 401) throw new SessionExpired()
  if (!response.ok) throw new Error('Cloud sync is unavailable. Local edits are safe.')
  return await response.json() as T
}

async function pullChanges(db: StudyDb, account: Account, signal: AbortSignal) {
  for (let page = 0; page < 25; page++) {
    const cursor = Number((await db.syncMeta.get('cursor'))?.value ?? 0)
    const changes = await request<{ cursor: number; hasMore: boolean; records: CloudRecord[] }>(
      account, '/api/sync?cursor=' + cursor, signal,
    )
    await db.transaction('rw', [...kinds.map(kind => db.table(kind)), db.syncMeta, db.pending, db.revisions], async () => {
      if (Number((await db.syncMeta.get('cursor'))?.value ?? 0) !== cursor) return
      for (const record of changes.records) {
        const key = recordKey(record.kind, record.id)
        const current = await db.revisions.get(key)
        if (current && current.revision >= record.revision) continue
        const pending = await db.pending.get(key)
        if (pending) {
          const local = serialize(await db.table(record.kind).get(record.id))
          if (JSON.stringify(local) === JSON.stringify(record.value)) await db.pending.delete(key)
          else await db.pending.put({ ...pending, flight: undefined, conflict: record, blocked: false })
        } else {
          await apply(db, record)
        }
        await db.revisions.put({ key, revision: record.revision })
      }
      await db.syncMeta.put({ key: 'cursor', value: changes.cursor })
      if (!changes.hasMore) await db.syncMeta.put({ key: 'ready', value: true })
    })
    if (!changes.hasMore) return false
    signal.throwIfAborted()
  }
  return true
}

async function stage(db: StudyDb, attempted: Set<string>) {
  return db.transaction('rw', [...kinds.map(kind => db.table(kind)), db.pending, db.revisions], async () => {
    const pending = (await db.pending.toArray()).filter(item => !item.conflict && !attempted.has(item.key))
    const next: Mutation[] = []
    for (const item of pending) {
      const value = item.flight ? item.flight.value : serialize(await db.table(item.kind).get(item.id))
      next.push(item.flight ?? {
        mutationId: item.token, kind: item.kind, id: item.id, value,
        base: (await db.revisions.get(item.key))?.revision ?? 0,
      })
    }
    next.sort((a, b) => {
      const order = (mutation: Mutation) => mutation.value === null ? 2 * kinds.length - kinds.indexOf(mutation.kind) : kinds.indexOf(mutation.kind)
      return order(a) - order(b)
    })
    const batch: Mutation[] = []
    let bytes = 0
    for (const mutation of next) {
      const key = recordKey(mutation.kind, mutation.id)
      if (!mutationBatch.safeParse({ mutations: [mutation] }).success) {
        await db.pending.update(key, { blocked: true })
        attempted.add(key)
        continue
      }
      const size = new TextEncoder().encode(JSON.stringify(mutation)).length
      if (batch.length >= 20 || bytes + size > 900_000) break
      bytes += size
      await db.pending.update(key, { flight: mutation })
      batch.push(mutation)
    }
    return batch
  })
}

async function pushChanges(db: StudyDb, account: Account, signal: AbortSignal) {
  const attempted = new Set<string>()
  for (let page = 0; page < 12; page++) {
    const batch = await stage(db, attempted)
    if (!batch.length) return
    const { results } = await request<{ results: PushResult[] }>(account, '/api/sync', signal, { mutations: batch })
    await db.transaction('rw', [...kinds.map(kind => db.table(kind)), db.pending, db.revisions], async () => {
      for (const mutation of batch) {
        const key = recordKey(mutation.kind, mutation.id)
        const result = results.find(item => item.mutationId === mutation.mutationId)
        const pending = await db.pending.get(key)
        if (!result || pending?.flight?.mutationId !== mutation.mutationId) continue
        attempted.add(key)
        if (result.status === 'saved') {
          await db.revisions.put({ key, revision: result.revision })
          if (pending.token === mutation.mutationId) await db.pending.delete(key)
          else await db.pending.put({ ...pending, flight: undefined, blocked: false })
        } else if (result.status === 'conflict') {
          await db.revisions.put({ key, revision: result.record.revision })
          const local = serialize(await db.table(mutation.kind).get(mutation.id))
          if (JSON.stringify(local) === JSON.stringify(result.record.value)) await db.pending.delete(key)
          else await db.pending.put({ ...pending, flight: undefined, conflict: result.record, blocked: false })
        } else {
          // A parent may be queued later or need conflict resolution first.
          await db.pending.put({ ...pending, flight: undefined, blocked: true })
        }
      }
    })
    signal.throwIfAborted()
  }
}

export async function sync(db: StudyDb, account: Account, signal: AbortSignal) {
  async function run() {
    signal.throwIfAborted()
    const ready = await db.syncMeta.get('ready')
    if (!ready) await pullChanges(db, account, signal)
    if (!await db.syncMeta.get('ready')) return true
    if (!await db.workspaces.count()) {
      await write(db, ['workspaces'], async () => {
        if (!await db.workspaces.count()) await db.workspaces.add(defaultWorkspace)
      })
    }
    await pushChanges(db, account, signal)
    return pullChanges(db, account, signal)
  }
  return navigator.locks ? navigator.locks.request('studypilot-sync-' + account.id, { signal }, run) : run()
}

export async function resolveConflict(db: StudyDb, key: string, useCloud: boolean) {
  const change = await db.pending.get(key)
  if (!change?.conflict) return
  await db.transaction('rw', [db.table(change.kind), db.pending, db.revisions], async () => {
    const latest = await db.pending.get(key)
    if (!latest?.conflict) return
    await db.revisions.put({ key, revision: latest.conflict.revision })
    if (useCloud) {
      await apply(db, latest.conflict)
      await db.pending.delete(key)
    } else {
      await db.pending.put({ ...latest, token: crypto.randomUUID(), conflict: undefined, flight: undefined, blocked: false })
    }
  })
}

export async function exportStudyData(db: StudyDb) {
  return db.transaction('r', [...kinds.map(kind => db.table(kind)), db.notes], async () => ({
    format: 'studypilot-study-data',
    version: 1,
    exportedAt: new Date().toISOString(),
    data: {
      ...Object.fromEntries(await Promise.all(kinds.map(async kind => [kind, (await db.table(kind).toArray()).map(serialize)]))),
      notes: await db.notes.toArray(),
    },
  }))
}

async function importSourceId() {
  return guestDb.transaction('rw', guestDb.syncMeta, async () => {
    const source = await guestDb.syncMeta.get('import-source')
    if (source) return String(source.value)
    const id = crypto.randomUUID()
    await guestDb.syncMeta.add({ key: 'import-source', value: id })
    return id
  })
}

export async function importGuestWorkspaces(db: StudyDb, selected: Workspace[]) {
  const { snapshot, notes } = await guestDb.transaction('r', [...kinds.map(kind => guestDb.table(kind)), guestDb.notes], async () => ({
    snapshot: await Promise.all(kinds.map(async kind => ({ kind, rows: await guestDb.table<RecordData, string>(kind).toArray() }))),
    notes: await guestDb.notes.where('workspaceId').anyOf(selected.map(workspace => workspace.id)).toArray(),
  }))
  const source = await importSourceId()
  for (const workspace of selected) {
    const prefix = 'import:' + source + ':'
    const selectedIds = new Set([workspace.id])
    const groups = snapshot.map(({ kind, rows }) => ({
      kind,
      rows: rows.filter(row => {
        const inWorkspace = kind === 'workspaces' ? row.id === workspace.id
          : selectedIds.has(String(row.workspaceId ?? row.deckId ?? row.quizId))
        if (inWorkspace) selectedIds.add(String(row.id))
        return inWorkspace
      }),
    }))
    const workspaceNotes = notes.filter(note => note.workspaceId === workspace.id)
    const noteIds = new Set(workspaceNotes.map(note => note.id))
    await write(db, [...kinds, 'notes'], async () => {
      // The copied workspace and all its children commit together on this device.
      if (await db.workspaces.get(prefix + workspace.id)) return
      for (const { kind, rows } of groups) {
        for (const row of rows) {
          const copy = { ...row }
          for (const field of ['id', 'workspaceId', 'subjectId', 'deckId', 'quizId', 'materialId']) {
            if (copy[field]) copy[field] = prefix + copy[field]
          }
          await db.table(kind).add(copy)
        }
      }
      if (workspaceNotes.length) await db.notes.bulkAdd(workspaceNotes.map(note => ({
        ...note,
        id: prefix + note.id,
        workspaceId: prefix + workspace.id,
        subjectId: note.subjectId ? prefix + note.subjectId : '',
        body: remapNoteLinks(note.body, prefix, noteIds),
        materialIds: note.materialIds?.map(id => prefix + id),
        taskIds: note.taskIds?.map(id => prefix + id),
      })))
    })
  }
}
