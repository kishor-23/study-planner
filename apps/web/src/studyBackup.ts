import { z } from 'zod'
import { kinds, schemas, type RecordData } from '../shared/sync'
import { write, type StudyDb } from './data'
import { remapNoteLinks } from './noteFormat'

const noteSchema = z.object({
  id: z.string().min(1), workspaceId: z.string().min(1), subjectId: z.string(),
  title: z.string().max(120), body: z.string().max(200_000),
  tags: z.array(z.string().max(32)), pinned: z.boolean(),
  createdAt: z.iso.datetime(), updatedAt: z.iso.datetime(),
  materialIds: z.array(z.string()).optional(), taskIds: z.array(z.string()).optional(),
})
const backupSchema = z.object({
  format: z.literal('studypilot-study-data'), version: z.literal(1),
  exportedAt: z.iso.datetime(),
  data: z.object({
    workspaces: z.array(schemas.workspaces), subjects: z.array(schemas.subjects),
    materials: z.array(schemas.materials.extend({ text: z.string() })),
    tasks: z.array(schemas.tasks), todos: z.array(schemas.todos).default([]),
    todoCards: z.array(schemas.todoCards).default([]), events: z.array(schemas.events),
    quizzes: z.array(schemas.quizzes), decks: z.array(schemas.decks),
    flashcards: z.array(schemas.flashcards), attempts: z.array(schemas.attempts),
    notes: z.array(noteSchema).optional(),
  }),
})
type Backup = z.infer<typeof backupSchema>
type BackupData = Record<(typeof kinds)[number], RecordData[]> & { notes?: z.infer<typeof noteSchema>[] }

export async function readStudyBackup(file: File) {
  try {
    const backup = backupSchema.parse(JSON.parse(await file.text()))
    const data: BackupData = backup.data
    for (const group of [...kinds.map(kind => data[kind]), data.notes ?? []]) {
      if (new Set(group.map(row => row.id)).size !== group.length) throw new Error('Duplicate record IDs')
    }
    if (!data.workspaces.length) throw new Error('No workspaces')
    return { ...backup, data }
  } catch {
    throw new Error('Choose a valid StudyPilot JSON backup containing at least one workspace.')
  }
}

function selectWorkspaces(data: BackupData, ids: string[]) {
  const chosen = new Set(ids)
  const scoped = (rows: RecordData[]) => rows.filter(row => chosen.has(String(row.workspaceId)))
  const decks = scoped(data.decks)
  const quizzes = scoped(data.quizzes)
  const deckIds = new Set(decks.map(row => row.id))
  const quizIds = new Set(quizzes.map(row => row.id))
  return {
    workspaces: data.workspaces.filter(row => chosen.has(String(row.id))),
    subjects: scoped(data.subjects), tasks: scoped(data.tasks), todos: scoped(data.todos), todoCards: scoped(data.todoCards), events: scoped(data.events),
    materials: scoped(data.materials), quizzes, decks,
    flashcards: data.flashcards.filter(row => deckIds.has(row.deckId)),
    attempts: data.attempts.filter(row => quizIds.has(row.quizId)),
    notes: (data.notes ?? []).filter(note => chosen.has(note.workspaceId)),
  }
}

export async function backupStudyWorkspaces(db: StudyDb, ids: string[]) {
  return db.transaction('r', [...kinds.map(kind => db.table(kind)), db.notes], async () => {
    const groups = await Promise.all(kinds.map(async kind => [kind,
      (await db.table<RecordData, string>(kind).toArray()).map(({ file: _file, ...row }) => row),
    ] as const))
    const data = selectWorkspaces({ ...Object.fromEntries(groups), notes: await db.notes.toArray() } as BackupData, ids)
    if (!data.workspaces.length) throw new Error('Choose a workspace to back up.')
    return { format: 'studypilot-study-data', version: 1, exportedAt: new Date().toISOString(), data }
  })
}

type RestoreKind = keyof BackupData
export async function restoreStudyWorkspaces(db: StudyDb, backup: Omit<Backup, "data"> & { data: BackupData }, ids: string[]) {
  const data = selectWorkspaces(backup.data, ids)
  const lookup = new Map<RestoreKind, Map<string, string>>()
  for (const kind of [...kinds, 'notes'] as const) {
    lookup.set(kind, new Map(data[kind].map(row => [String(row.id), crypto.randomUUID()])))
  }
  const remap = (kind: RestoreKind, old: unknown) => lookup.get(kind)?.get(String(old)) ?? ''
  await write(db, [...kinds, 'notes'], async () => {
    for (const kind of kinds) {
      for (const row of data[kind]) {
        const copy = { ...row, id: remap(kind, row.id) } as RecordData
        if (kind === 'workspaces') {
          copy.name = String(row.name).slice(0, 89) + ' (restored)'
        }
        if ('workspaceId' in row) copy.workspaceId = remap('workspaces', row.workspaceId)
        if ('subjectId' in row) copy.subjectId = remap('subjects', row.subjectId)
        if ('materialId' in row) copy.materialId = remap('materials', row.materialId)
        if (kind === 'attempts') copy.quizId = remap('quizzes', row.quizId)
        if (kind === 'flashcards') {
          copy.deckId = remap('decks', row.deckId)
          const schedule = row.schedule as RecordData
          copy.schedule = { ...schedule, due: new Date(String(schedule.due)),
            ...(schedule.last_review ? { last_review: new Date(String(schedule.last_review)) } : {}) }
        }
        await db.table(kind).add(copy)
      }
    }
    await db.notes.bulkAdd(data.notes.map(note => ({
      ...note, id: remap('notes', note.id), workspaceId: remap('workspaces', note.workspaceId),
      subjectId: remap('subjects', note.subjectId),
      body: remapNoteLinks(note.body, lookup.get('notes')!),
      materialIds: note.materialIds?.map(id => remap('materials', id)).filter(Boolean),
      taskIds: note.taskIds?.map(id => remap('tasks', id)).filter(Boolean),
    })))
  })
  return data.workspaces.length
}
